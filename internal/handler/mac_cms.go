package handler

import (
	"crypto/sha1"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os/exec"
	"strings"
	"time"
	"movie-hunter/internal/db"

	"github.com/gin-gonic/gin"
)

// MacCMSSite 苹果CMS采集站
// noProxyClient 不走代理的 HTTP 客户端（采集站通常在国内，不需要代理）
var noProxyClient = &http.Client{
	Timeout: 15 * time.Second,
	Transport: &http.Transport{
		Proxy: func(req *http.Request) (*url.URL, error) { return nil, nil },
	},
}

type MacCMSSite struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	URL       string `json:"url"`
	Enabled   int    `json:"enabled"`
	CreatedAt string `json:"created_at,omitempty"`
}

// MacCMSResult 苹果CMS搜索结果
type MacCMSResult struct {
	VodID     int    `json:"vod_id"`
	VodName   string `json:"vod_name"`
	VodSub    string `json:"vod_sub"`
	VodPic    string `json:"vod_pic"`
	VodYear   string `json:"vod_year"`
	VodArea   string `json:"vod_area"`
	VodLang   string `json:"vod_lang"`
	VodRemarks string `json:"vod_remarks"`
	VodClass  string `json:"vod_class"`
	VodActor  string `json:"vod_actor"`
	VodDirector string `json:"vod_director"`
	TypeName  string `json:"type_name"`
	VodPlayFrom string `json:"vod_play_from"`
	VodPlayURL  string `json:"vod_play_url"`
}

type macCMSListResponse struct {
	Code     int            `json:"code"`
	Msg      string         `json:"msg"`
	Page     json.Number    `json:"page"`
	Total    json.Number    `json:"total"`
	PageCount json.Number   `json:"pagecount"`
	List     []MacCMSResult `json:"list"`
}

// ListMacCMSSites 列出苹果CMS站点
func ListMacCMSSites(c *gin.Context) {
	rows, err := db.DB.Query("SELECT id, name, url, enabled, created_at FROM mac_cms_sites ORDER BY created_at DESC")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var sites []MacCMSSite
	for rows.Next() {
		var s MacCMSSite
		if err := rows.Scan(&s.ID, &s.Name, &s.URL, &s.Enabled, &s.CreatedAt); err != nil {
			continue
		}
		sites = append(sites, s)
	}
	if sites == nil {
		sites = []MacCMSSite{}
	}
	c.JSON(http.StatusOK, sites)
}

// AddMacCMSSite 添加苹果CMS站点
func AddMacCMSSite(c *gin.Context) {
	var body struct {
		Name string `json:"name" binding:"required"`
		URL  string `json:"url" binding:"required"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "需要 name 和 url"})
		return
	}

	// 规范化 URL
	url := strings.TrimRight(body.URL, "/")
	if !strings.Contains(url, "://") {
		url = "https://" + url
	}

	// 生成 ID
	id := fmt.Sprintf("%x", sha1.Sum([]byte(url)))[:12]

	_, err := db.DB.Exec(`
		INSERT OR REPLACE INTO mac_cms_sites (id, name, url, enabled, created_at)
		VALUES (?, ?, ?, 1, datetime('now'))
	`, id, body.Name, url)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "站点已添加", "id": id})
}

// UpdateMacCMSSite 更新苹果CMS站点
func UpdateMacCMSSite(c *gin.Context) {
	id := c.Param("id")
	var body struct {
		Name string `json:"name"`
		URL  string `json:"url"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if body.Name != "" {
		db.DB.Exec("UPDATE mac_cms_sites SET name=? WHERE id=?", body.Name, id)
	}
	if body.URL != "" {
		url := strings.TrimRight(body.URL, "/")
		if !strings.Contains(url, "://") {
			url = "https://" + url
		}
		db.DB.Exec("UPDATE mac_cms_sites SET url=? WHERE id=?", url, id)
	}

	c.JSON(http.StatusOK, gin.H{"message": "站点已更新"})
}

// DeleteMacCMSSite 删除苹果CMS站点
func DeleteMacCMSSite(c *gin.Context) {
	id := c.Param("id")
	_, err := db.DB.Exec("DELETE FROM mac_cms_sites WHERE id = ?", id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "站点已删除"})
}

// TestMacCMSSite 测试苹果CMS站点连通性
func TestMacCMSSite(c *gin.Context) {
	id := c.Param("id")

	var s MacCMSSite
	err := db.DB.QueryRow("SELECT id, name, url, enabled, created_at FROM mac_cms_sites WHERE id = ?", id).
		Scan(&s.ID, &s.Name, &s.URL, &s.Enabled, &s.CreatedAt)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "站点不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	start := time.Now()
	resp, err := noProxyClient.Get(s.URL + "?ac=list")
	if err != nil {
		c.JSON(200, gin.H{
			"success": false,
			"error":   "连接失败: " + err.Error(),
			"duration": time.Since(start).Milliseconds(),
		})
		return
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	var result macCMSListResponse
	if err := json.Unmarshal(body, &result); err != nil {
		c.JSON(200, gin.H{
			"success":  false,
			"error":    "响应解析失败: " + err.Error(),
			"duration": time.Since(start).Milliseconds(),
		})
		return
	}

	c.JSON(200, gin.H{
		"success":  result.Code == 1,
		"message":  result.Msg,
		"total":    result.Total,
		"duration": time.Since(start).Milliseconds(),
	})
}

// SearchMacCMS 搜索苹果CMS站点
func SearchMacCMS(c *gin.Context) {
	// 从所有启用的 CMS 站点搜索
	rows, err := db.DB.Query("SELECT id, name, url FROM mac_cms_sites WHERE enabled = 1")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var sites []MacCMSSite
	for rows.Next() {
		var s MacCMSSite
		if err := rows.Scan(&s.ID, &s.Name, &s.URL); err != nil {
			continue
		}
		sites = append(sites, s)
	}

	var input struct {
		Keyword  string `json:"keyword" binding:"required"`
		Page     int    `json:"page"`
		SiteID   string `json:"site_id"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "需要 keyword"})
		return
	}

	if input.Page <= 0 {
		input.Page = 1
	}

	type SearchResult struct {
		VodName    string `json:"vod_name"`
		VodSub     string `json:"vod_sub"`
		VodPic     string `json:"vod_pic"`
		VodYear    string `json:"vod_year"`
		VodArea    string `json:"vod_area"`
		VodLang    string `json:"vod_lang"`
		VodRemarks string `json:"vod_remarks"`
		VodClass   string `json:"vod_class"`
		VodActor   string `json:"vod_actor"`
		VodDirector string `json:"vod_director"`
		TypeName   string `json:"type_name"`
		Source     string `json:"source"`
		SourceID   string `json:"source_id"`
		VodID      int    `json:"vod_id"`
	}

	// 搜索目标站点
	targetSites := sites
	if input.SiteID != "" {
		found := false
		for _, s := range sites {
			if s.ID == input.SiteID {
				targetSites = []MacCMSSite{s}
				found = true
				break
			}
		}
		if !found {
			c.JSON(http.StatusNotFound, gin.H{"error": "站点不存在"})
			return
		}
	}

	results := make([]gin.H, 0, len(targetSites))

	for _, s := range targetSites {
		result := gin.H{"site": gin.H{"id": s.ID, "name": s.Name, "url": s.URL}}
		apiURL := fmt.Sprintf("%s?ac=detail&wd=%s&pg=%d", s.URL, url.QueryEscape(input.Keyword), input.Page)

		resp, err := noProxyClient.Get(apiURL)
		if err != nil {
			result["error"] = err.Error()
			results = append(results, result)
			continue
		}

		body, _ := io.ReadAll(resp.Body)
		resp.Body.Close()

		var listResp macCMSListResponse
		if err := json.Unmarshal(body, &listResp); err != nil {
			result["error"] = "解析失败: " + err.Error()
			results = append(results, result)
			continue
		}

		items := make([]SearchResult, 0)
		for _, v := range listResp.List {
			items = append(items, SearchResult{
				VodName:    v.VodName,
				VodSub:     v.VodSub,
				VodPic:     v.VodPic,
				VodYear:    v.VodYear,
				VodArea:    v.VodArea,
				VodLang:    v.VodLang,
				VodRemarks: v.VodRemarks,
				VodClass:   v.VodClass,
				VodActor:   v.VodActor,
				VodDirector: v.VodDirector,
				TypeName:   v.TypeName,
				Source:     s.Name,
				SourceID:   s.ID,
				VodID:      v.VodID,
			})
		}
		result["items"] = items
		results = append(results, result)
	}

	c.JSON(http.StatusOK, gin.H{
		"keyword": input.Keyword,
		"page":    input.Page,
		"results": results,
	})
}

// ParseMacCMSPlayURL 解析苹果CMS播放链接
func ParseMacCMSPlayURL(c *gin.Context) {
	var input struct {
		SiteID  string `json:"site_id" binding:"required"`
		VodID   int    `json:"vod_id" binding:"required"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "需要 site_id 和 vod_id"})
		return
	}

	var s MacCMSSite
	err := db.DB.QueryRow("SELECT id, name, url FROM mac_cms_sites WHERE id = ?", input.SiteID).
		Scan(&s.ID, &s.Name, &s.URL)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "站点不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	apiURL := fmt.Sprintf("%s?ac=detail&ids=%d", s.URL, input.VodID)

	resp, err := noProxyClient.Get(apiURL)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "请求失败: " + err.Error()})
		return
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	var listResp macCMSListResponse
	if err := json.Unmarshal(body, &listResp); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "解析失败"})
		return
	}

	if len(listResp.List) == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "未找到资源"})
		return
	}

	vod := listResp.List[0]

	// 解析播放链接
	type Episode struct {
		Name string `json:"name"`
		URL  string `json:"url"`
	}

	// vod_play_from 是播放源名称（逗号分隔），vod_play_url 是对应链接（$$分隔不同源，#分隔集数，$分隔集名和链接）
	fromParts := strings.Split(vod.VodPlayFrom, ",")
	urlParts := strings.Split(vod.VodPlayURL, "$$$$")
	// 有些用 $$$ 分隔
	if len(urlParts) <= 1 {
		urlParts = strings.Split(vod.VodPlayURL, "$$$")
	}

	playMap := make(map[string]string)
	for i, from := range fromParts {
		from = strings.TrimSpace(from)
		if i < len(urlParts) {
			playMap[from] = strings.TrimSpace(urlParts[i])
		}
	}

	playSources := []map[string]interface{}{}
	for from, urls := range playMap {
		var eps []Episode
		items := strings.Split(urls, "#")
		for _, item := range items {
			item = strings.TrimSpace(item)
			if item == "" {
				continue
			}
			parts := strings.SplitN(item, "$", 2)
			if len(parts) == 2 {
				eps = append(eps, Episode{Name: parts[0], URL: parts[1]})
			} else if len(parts) == 1 {
				eps = append(eps, Episode{Name: fmt.Sprintf("第%d集", len(eps)+1), URL: parts[0]})
			}
		}
		playSources = append(playSources, map[string]interface{}{
			"source":   from,
			"episodes": eps,
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"vod_id":   vod.VodID,
		"vod_name": vod.VodName,
		"vod_pic":  vod.VodPic,
		"vod_remarks": vod.VodRemarks,
		"type_name": vod.TypeName,
		"vod_year": vod.VodYear,
		"vod_class": vod.VodClass,
		"play_sources": playSources,
	})
}

// DownloadM3U8 下载 m3u8 视频流
func DownloadM3U8(c *gin.Context) {
	var input struct {
		URL        string `json:"url" binding:"required"`
		LocalDir   string `json:"local_dir" binding:"required"`
		SubDir     string `json:"sub_dir"`
		MediaName  string `json:"media_name"`
		EpisodeName string `json:"episode_name"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(400, gin.H{"error": "需要 url 和 local_dir"})
		return
	}

	// 检查 ffmpeg 是否可用
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		c.JSON(500, gin.H{"error": "未找到 ffmpeg，无法下载 m3u8 视频"})
		return
	}

	// 构建保存路径
	savePath := input.LocalDir
	if input.SubDir != "" {
		savePath = savePath + "/" + input.SubDir
	}

	// 确定文件名
	fileName := input.EpisodeName
	if fileName == "" {
		fileName = input.MediaName
	}
	if fileName == "" {
		fileName = "download"
	}
	// 清理文件名中的非法字符
	for _, ch := range []string{"/", "\\", ":", "*", "?", "\"", "<", ">", "|"} {
		fileName = strings.ReplaceAll(fileName, ch, "_")
	}
	fileName = fileName + ".mp4"

	fullPath := savePath + "/" + fileName

	// 创建任务
	taskID := fmt.Sprintf("m3u8_%d", time.Now().UnixNano())

	c.JSON(200, gin.H{
		"task_id":    taskID,
		"message":    "下载任务已创建",
		"save_path":  fullPath,
		"file_name":  fileName,
		"warning":    "m3u8 下载功能需要 ffmpeg，请确保已安装。实际下载逻辑待完善。",
	})
}
