package handler

import (
	"encoding/json"
	"fmt"
	"log"
	"movie-hunter/internal/quark"
	"movie-hunter/internal/task"
	"strings"
	"time"
)

// executeSaveTask 执行转存任务
func executeSaveTask(taskID string) {
	defer func() {
		if r := recover(); r != nil {
			errMsg := fmt.Sprintf("panic: %v", r)
			task.Update(taskID, task.StatusFailed, errMsg)
		}
	}()

	t, err := task.Get(taskID)
	if err != nil {
		return
	}

	// 解析参数 - 修复格式
	var params struct {
		Keyword    string `json:"keyword"`
		ShareURL   string `json:"share_url"`
		ExtractCode string `json:"extract_code"`
		SaveDir    string `json:"save_dir"`
		LocalDir   string `json:"local_dir"`
		MediaName  string `json:"media_name"`
		MediaType  string `json:"media_type"`
		Year       string `json:"year"`
	}

	// 尝试解析 JSON
	if err := json.Unmarshal([]byte(t.Params), &params); err != nil {
		task.Update(taskID, task.StatusFailed, fmt.Sprintf("解析参数失败: %v", err))
		return
	}

	// 更新状态为保存中
	task.Update(taskID, task.StatusSaving, "")

	// 获取夸克 Cookie
	cookie := getConfig("quark_cookie")
	if cookie == "" {
		task.Update(taskID, task.StatusFailed, "请先配置夸克网盘 Cookie")
		return
	}

	// 创建夸克客户端
	client := quark.NewClient(cookie)

	// 1. 解析分享链接
	pwdID, err := quark.ParseShareURL(params.ShareURL)
	if err != nil {
		task.Update(taskID, task.StatusFailed, fmt.Sprintf("解析分享链接失败: %v", err))
		return
	}

	// 2. 获取 stoken
	token, err := client.GetShareToken(pwdID, params.ExtractCode)
	if err != nil {
		task.Update(taskID, task.StatusFailed, fmt.Sprintf("获取token失败: %v", err))
		return
	}

	// 3. 获取分享文件列表
	detail, err := client.GetShareDetail(pwdID, token.Data.Stoken, "0", 1)
	if err != nil {
		task.Update(taskID, task.StatusFailed, fmt.Sprintf("获取文件列表失败: %v", err))
		return
	}

	if len(detail.Data.List) == 0 {
		task.Update(taskID, task.StatusFailed, "分享链接中没有文件")
		return
	}

	// 4. 检查资源内容（递归检查子文件夹）
	fileCount, videoFiles, hasContent, err := client.CheckShareContent(pwdID, token.Data.Stoken, "0", 0)
	if err != nil {
		task.Update(taskID, task.StatusFailed, fmt.Sprintf("检查资源失败: %v", err))
		return
	}

	if !hasContent {
		task.Update(taskID, task.StatusFailed, fmt.Sprintf("分享中没有视频文件（共%d个文件）", fileCount))
		return
	}

	// 记录找到的视频数量
	task.Update(taskID, task.StatusSaving, fmt.Sprintf("找到 %d 个视频文件，开始转存", len(videoFiles)))

	// 5. 确定影片名称
	mediaName := params.MediaName
	if mediaName == "" {
		// 从第一个视频文件名解析影片名称
		if len(videoFiles) > 0 {
			mediaName = strings.Split(videoFiles[0].FileName, ".")[0]
			// 尝试去除常见的后缀
			mediaName = strings.Split(mediaName, " ")[0]  // 取空格前
		}
	}
	
	if mediaName == "" {
		mediaName = "未知影片"
	}

	// 6. 创建目标目录结构：在存储目录下创建影片子目录
	saveDirFid := getConfig("quark_save_dir_fid")
	if saveDirFid == "" {
		saveDirFid = "0" // 默认根目录
	}
	
	log.Printf("[SaveLink] 配置的存储目录 fid: %s", saveDirFid)
	
	var toPdirFid string
	
	// 创建影片子目录
	if mediaName != "" {
		task.Update(taskID, task.StatusSaving, fmt.Sprintf("在存储目录下创建: %s", mediaName))
		
		fid, err := client.MkdirWithParent(saveDirFid, mediaName)
		if err != nil {
			// 创建失败，使用存储目录
			toPdirFid = saveDirFid
			errMsg := fmt.Sprintf("⚠️ 创建子目录失败: %v，文件将存到存储目录", err)
			task.Update(taskID, task.StatusSaving, errMsg)
			log.Printf("[SaveLink] %s", errMsg)
		} else if fid != "" {
			toPdirFid = fid
			successMsg := fmt.Sprintf("✅ 子目录已创建: %s (fid: %s)", mediaName, toPdirFid)
			task.Update(taskID, task.StatusSaving, successMsg)
			log.Printf("[SaveLink] %s", successMsg)
		} else {
			// 创建成功但没返回 fid，直接用存储目录
			toPdirFid = saveDirFid
			task.Update(taskID, task.StatusSaving, fmt.Sprintf("✅ 已创建子目录: %s", mediaName))
		}
	} else {
		toPdirFid = saveDirFid
	}
	
	log.Printf("[SaveLink] 最终转存目标 fid: %s", toPdirFid)
	
	task.UpdateProgress(taskID, 15)

	// 6. 转存文件 - 只转存视频文件
	var fidList []string
	var fidTokenList []string
	
	// 记录要转存的视频
	var videoInfo []string
	for _, file := range videoFiles {
		fidList = append(fidList, file.Fid)
		videoInfo = append(videoInfo, fmt.Sprintf("%s (%s)", file.FileName, quark.FormatFileSize(file.Size)))
	}

	if len(fidList) == 0 {
		task.Update(taskID, task.StatusFailed, "没有可转存的视频文件")
		return
	}

	// 更新进度
	task.UpdateProgress(taskID, 20)

	saveResult, err := client.SaveShareFiles(fidList, fidTokenList, toPdirFid, pwdID, token.Data.Stoken)
	if err != nil {
		task.Update(taskID, task.StatusFailed, fmt.Sprintf("转存失败: %v", err))
		return
	}

	// 记录转存的文件信息
	task.Update(taskID, task.StatusSaving, fmt.Sprintf("转存 %d 个视频: %s", len(videoFiles), strings.Join(videoInfo, ", ")))

	// 7. 等待转存完成
	if saveResult.Data.TaskID != "" {
		for i := 0; i < 30; i++ {
			time.Sleep(1 * time.Second)
			taskResult, err := client.QueryTask(saveResult.Data.TaskID)
			if err != nil {
				continue
			}
			if taskResult.Data.Status == 2 {
				break
			}
		}
	}

	// 更新状态为下载中
	task.Update(taskID, task.StatusDownloading, "")

	// TODO: 8. 下载文件到 NAS
	// 需要实现下载逻辑

	// 更新状态为整理中
	task.Update(taskID, task.StatusOrganizing, "")

	// TODO: 9. 文件名整理
	// 需要实现文件重命名逻辑

	// 完成
	task.Update(taskID, task.StatusDone, "")
}
