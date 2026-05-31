package handler

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"movie-hunter/internal/quark"
	"movie-hunter/internal/task"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// DownloadRequest 下载请求
type DownloadRequest struct {
	Fids     []string `json:"fids"`
	Names    []string `json:"names"`
	LocalDir string   `json:"local_dir"`
	DirFid   string   `json:"dir_fid"`   // 下载整个目录
	DirName  string   `json:"dir_name"`  // 目录名（用于创建本地子目录）
}

// LinkInfo 下载链接信息
type LinkInfo struct {
	Name  string `json:"name"`
	URL   string `json:"url"`
	Error string `json:"error,omitempty"`
}

// cancelFuncs 存储正在运行的任务的取消函数
var cancelMu sync.RWMutex
var cancelFuncs = make(map[string]context.CancelFunc)

// ServerDownloadHandler 在服务端下载文件到 NAS
func ServerDownloadHandler(c *gin.Context) {
	var req DownloadRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	cookie := getConfig("quark_cookie")
	if cookie == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请先配置夸克 Cookie"})
		return
	}

	localDir := req.LocalDir
	if localDir == "" {
		c := getConfig("nas_download_dir")
		if c != "" {
			localDir = c
		} else {
			localDir = "/media/downloads"
		}
	}

	if err := os.MkdirAll(localDir, 0755); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("无法创建目录: %v", err)})
		return
	}

	// 如果是下载目录，先递归获取所有文件
	if req.DirFid != "" {
		client := quark.NewClient(cookie)
		files, err := listAllFiles(client, req.DirFid, req.DirName)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "获取目录文件失败: " + err.Error()})
			return
		}
		if len(files) == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "目录为空"})
			return
		}

		req.Fids = make([]string, len(files))
		req.Names = make([]string, len(files))
		for i, f := range files {
			req.Fids[i] = f.Fid
			req.Names[i] = f.FileName
		}
	}

	if len(req.Fids) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "没有选择文件"})
		return
	}

	params := map[string]interface{}{
		"fids":      req.Fids,
		"names":     req.Names,
		"local_dir": localDir,
	}
	t := task.NewTask("download", params)
	if err := task.Add(t); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	ctx, cancel := context.WithCancel(context.Background())
	cancelMu.Lock()
	cancelFuncs[t.ID] = cancel
	cancelMu.Unlock()

	go executeDownloadTask(ctx, t.ID)

	c.JSON(http.StatusOK, gin.H{
		"task_id": t.ID,
		"status":  "pending",
		"total":   len(req.Fids),
	})
}

// StopTaskHandler 停止正在运行的任务
func StopTaskHandler(c *gin.Context) {
	taskID := c.Param("id")
	cancelMu.Lock()
	cancel, ok := cancelFuncs[taskID]
	if ok {
		cancel()
		delete(cancelFuncs, taskID)
	}
	cancelMu.Unlock()

	if ok {
		task.Update(taskID, task.StatusFailed, "任务已停止")
		c.JSON(http.StatusOK, gin.H{"message": "任务已停止"})
	} else {
		c.JSON(http.StatusBadRequest, gin.H{"error": "任务不在运行中"})
	}
}

// listAllFiles 递归获取目录下所有文件
func listAllFiles(client *quark.Client, dirFid, prefix string) ([]quark.File, error) {
	var allFiles []quark.File

	result, err := client.ListFiles(dirFid, 1)
	if err != nil {
		return nil, err
	}

	for _, f := range result.List {
		if f.File {
			if prefix != "" {
				f.FileName = prefix + "/" + f.FileName
			}
			allFiles = append(allFiles, f)
		} else {
			// 递归子目录
			subPrefix := f.FileName
			if prefix != "" {
				subPrefix = prefix + "/" + f.FileName
			}
			subFiles, err := listAllFiles(client, f.Fid, subPrefix)
			if err != nil {
				log.Printf("[Download] 获取子目录 %s 失败: %v", f.FileName, err)
				continue
			}
			allFiles = append(allFiles, subFiles...)
		}
	}

	return allFiles, nil
}

// executeDownloadTask 执行服务端下载任务
func executeDownloadTask(ctx context.Context, taskID string) {
	defer func() {
		if r := recover(); r != nil {
			task.Update(taskID, task.StatusFailed, fmt.Sprintf("panic: %v", r))
		}
		cancelMu.Lock()
		delete(cancelFuncs, taskID)
		cancelMu.Unlock()
	}()

	t, err := task.Get(taskID)
	if err != nil {
		return
	}

	var params struct {
		Fids     []string `json:"fids"`
		Names    []string `json:"names"`
		LocalDir string   `json:"local_dir"`
	}
	if err := json.Unmarshal([]byte(t.Params), &params); err != nil {
		task.Update(taskID, task.StatusFailed, fmt.Sprintf("解析参数失败: %v", err))
		return
	}

	cookie := getConfig("quark_cookie")
	if cookie == "" {
		task.Update(taskID, task.StatusFailed, "请先配置夸克 Cookie")
		return
	}

	client := quark.NewClient(cookie)
	total := len(params.Fids)
	var successCount, failCount int
	var failMessages []string

	for i, fid := range params.Fids {
		// 检查是否被取消
		select {
		case <-ctx.Done():
			task.Update(taskID, task.StatusFailed, fmt.Sprintf("任务已停止 (完成%d/%d)", successCount+failCount, total))
			return
		default:
		}

		fileName := fid
		if i < len(params.Names) && params.Names[i] != "" {
			fileName = params.Names[i]
		}

		task.Update(taskID, task.StatusDownloading, fmt.Sprintf("正在下载 (%d/%d): %s", i+1, total, fileName))
		task.UpdateProgress(taskID, int(float64(i)/float64(total)*100))

		err := downloadFileToDisk(ctx, client, fid, params.LocalDir, fileName, cookie, t.ID, i, total)
		if err != nil {
			// 如果是取消导致的错误，直接退出
			select {
			case <-ctx.Done():
				task.Update(taskID, task.StatusFailed, fmt.Sprintf("任务已停止 (完成%d/%d)", successCount+failCount, total))
				return
			default:
			}

			log.Printf("[Download] 下载失败 %s: %v", fileName, err)
			failCount++
			failMessages = append(failMessages, fmt.Sprintf("%s: %v", fileName, err))
			continue
		}
		successCount++
	}

	task.UpdateProgress(taskID, 100)
	if failCount == 0 {
		task.Update(taskID, task.StatusDone, fmt.Sprintf("全部完成: %d 个文件", successCount))
	} else if successCount == 0 {
		task.Update(taskID, task.StatusFailed, fmt.Sprintf("全部失败: %s", strings.Join(failMessages, "; ")))
	} else {
		task.Update(taskID, task.StatusFailed, fmt.Sprintf("部分失败 (成功%d/失败%d): %s", successCount, failCount, strings.Join(failMessages, "; ")))
	}
}

// downloadFileToDisk 下载单个文件到磁盘
func downloadFileToDisk(ctx context.Context, client *quark.Client, fid, localDir, fileName, cookie string, taskID string, fileIndex, totalFiles int) error {
	result, err := client.GetDownloadLink([]string{fid})
	if err != nil {
		return fmt.Errorf("获取下载链接失败: %v", err)
	}
	if len(result.Data) == 0 || result.Data[0].DownloadURL == "" {
		return fmt.Errorf("下载链接为空，文件可能受夸克平台限制")
	}
	downloadURL := result.Data[0].DownloadURL

	httpClient := &http.Client{
		Timeout: 2 * time.Hour,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if cookie != "" {
				req.Header.Set("Cookie", cookie)
			}
			req.Header.Set("User-Agent", quark.UA)
			req.Header.Set("Referer", "https://pan.quark.cn/")
			return nil
		},
	}

	req, err := http.NewRequestWithContext(ctx, "GET", downloadURL, nil)
	if err != nil {
		return fmt.Errorf("创建请求失败: %v", err)
	}
	req.Header.Set("Cookie", cookie)
	req.Header.Set("User-Agent", quark.UA)
	req.Header.Set("Referer", "https://pan.quark.cn/")

	resp, err := httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("请求下载失败: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("下载返回状态码: %d", resp.StatusCode)
	}

	if fileName == "" || fileName == fid {
		cd := resp.Header.Get("Content-Disposition")
		if cd != "" {
			if idx := strings.Index(cd, "filename*="); idx != -1 {
				parts := strings.SplitN(cd[idx:], "'", 3)
				if len(parts) == 3 {
					fileName = parts[2]
				}
			} else if idx := strings.Index(cd, "filename="); idx != -1 {
				fileName = strings.Trim(strings.Split(cd[idx:], ";")[0][9:], `"`)
			}
		}
	}

	localPath := filepath.Join(localDir, fileName)
	if err := os.MkdirAll(filepath.Dir(localPath), 0755); err != nil {
		return fmt.Errorf("创建目录失败: %v", err)
	}

	totalSize := resp.ContentLength
	out, err := os.Create(localPath)
	if err != nil {
		return fmt.Errorf("创建文件失败: %v", err)
	}
	defer out.Close()

	pw := &progressWriter{
		total:      totalSize,
		taskID:     taskID,
		ctx:        ctx,
		lastUpdate: -1,
	}

	written, err := io.Copy(out, io.TeeReader(resp.Body, pw))
	if err != nil {
		os.Remove(localPath)
		return fmt.Errorf("写入文件失败: %v", err)
	}

	log.Printf("[Download] %s -> %s (%s)", fileName, localPath, formatBytes(written))
	return nil
}

// progressWriter 追踪写入进度
type progressWriter struct {
	total      int64
	written    int64
	lastUpdate int64
	taskID     string
	ctx        context.Context
}

func (pw *progressWriter) Write(p []byte) (int, error) {
	select {
	case <-pw.ctx.Done():
		return 0, pw.ctx.Err()
	default:
	}

	n := len(p)
	pw.written += int64(n)
	if pw.total > 0 && pw.taskID != "" {
		pct := int(float64(pw.written) / float64(pw.total) * 100)
		if pct > 99 {
			pct = 99
		}
		// 百分比变化时更新
		if int64(pct) != pw.lastUpdate {
			pw.lastUpdate = int64(pct)
			task.UpdateProgress(pw.taskID, pct)
		}
	}
	return n, nil
}

// RecoverTasks 启动时恢复中断的任务
func RecoverTasks() {
	tasks, err := task.List(1000, 0)
	if err != nil {
		return
	}
	count := 0
	for _, t := range tasks {
		if t.Status == task.StatusDownloading || t.Status == task.StatusPending || t.Status == task.StatusSaving {
			task.Update(t.ID, task.StatusFailed, "服务重启，任务中断")
			count++
		}
	}
	if count > 0 {
		log.Printf("[Task] 已标记 %d 个中断任务为失败", count)
	}
}

func formatBytes(b int64) string {
	if b <= 0 {
		return "未知"
	}
	const unit = 1024
	if b < unit {
		return fmt.Sprintf("%d B", b)
	}
	div, exp := int64(unit), 0
	for n := b / unit; n >= unit; n /= unit {
		div *= unit
		exp++
	}
	return fmt.Sprintf("%.1f %ciB", float64(b)/float64(div), "KMGTPE"[exp])
}
