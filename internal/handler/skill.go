package handler

import (
    "net/http"
    "movie-hunter/internal/db"
    "movie-hunter/internal/quark"
    "movie-hunter/search"
    "movie-hunter/search/providers"
    "movie-hunter/internal/task"
    "strings"
    
    "github.com/gin-gonic/gin"
)

// SkillSearchRequest 搜索请求
type SkillSearchRequest struct {
    Keyword  string `json:"keyword" binding:"required"`
    Provider string `json:"provider"` // quark | ali | baidu | bt | magnet
}

// SkillSearchResponse 搜索响应
type SkillSearchResponse struct {
    Results []search.SearchResult `json:"results"`
}

// Search 搜索影视资源
func Search(c *gin.Context) {
    var req SkillSearchRequest
    if err := c.ShouldBindJSON(&req); err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }
    
    // 创建搜索引擎
    engine := search.NewEngine()
    
    // 从数据库加载启用的爬虫
    rows, err := db.DB.Query("SELECT id, name, language, script, providers FROM crawlers WHERE enabled = 1")
    if err == nil {
        defer rows.Close()
        for rows.Next() {
            var id, name, language, script, providerStr string
            if err := rows.Scan(&id, &name, &language, &script, &providerStr); err != nil {
                continue
            }
            // 创建爬虫 provider
            providerList := strings.Split(providerStr, ",")
            p := providers.NewCrawlerProvider(id, name, language, script, providerList)
            engine.RegisterProvider(p)
        }
    }
    
    // 搜索
    results, err := engine.Search(req.Keyword, req.Provider)
    if err != nil {
        c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
        return
    }
    
    c.JSON(http.StatusOK, SkillSearchResponse{Results: results})
}

// SkillDetailRequest 详情请求
type SkillDetailRequest struct {
    SearchID  string `json:"search_id" binding:"required"`
    ShareURL  string `json:"share_url"`
    ExtractCode string `json:"extract_code"`
}

// SkillDetailResponse 详情响应
type SkillDetailResponse struct {
    Files []quark.File `json:"files"`
}

// Detail 查看搜索结果详情
func Detail(c *gin.Context) {
    var req SkillDetailRequest
    if err := c.ShouldBindJSON(&req); err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }
    
    // 获取夸克 Cookie
    cookie := getConfig("quark_cookie")
    if cookie == "" {
        c.JSON(http.StatusBadRequest, gin.H{"error": "请先配置夸克网盘 Cookie"})
        return
    }
    
    // 解析分享链接
    pwdID, err := quark.ParseShareURL(req.ShareURL)
    if err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }
    
    // 创建客户端
    client := quark.NewClient(cookie)
    
    // 获取 token
    token, err := client.GetShareToken(pwdID, req.ExtractCode)
    if err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }
    
    // 获取文件列表 (根目录)
    detail, err := client.GetShareDetail(pwdID, token.Data.Stoken, "0", 1)
    if err != nil {
        c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
        return
    }
    
    c.JSON(http.StatusOK, SkillDetailResponse{Files: detail.Data.List})
}

// SkillSaveRequest 转存请求
type SkillSaveRequest struct {
    SearchID    string   `json:"search_id" binding:"required"`
    Files       []string `json:"files"`        // 空=全部
    ShareURL    string   `json:"share_url"`
    ExtractCode string   `json:"extract_code"`
    SaveDir     string   `json:"save_dir"`     // 夸克网盘目录
    LocalDir    string   `json:"local_dir"`    // NAS 本地目录
    MediaName   string   `json:"media_name"`
    Year        string   `json:"year"`
    MediaType   string   `json:"media_type"`   // movie | tv
}

// SkillSaveResponse 转存响应
type SkillSaveResponse struct {
    TaskID string `json:"task_id"`
    Status string `json:"status"`
}

// Save 转存并下载
func Save(c *gin.Context) {
    var req SkillSaveRequest
    if err := c.ShouldBindJSON(&req); err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }
    
    // 创建任务
    t := task.NewTask("save", req)
    if err := task.Add(t); err != nil {
        c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
        return
    }
    
    // 异步执行
    go executeSaveTask(t.ID)
    
    c.JSON(http.StatusOK, SkillSaveResponse{
        TaskID: t.ID,
        Status: "pending",
    })
}


// SkillParseLinkRequest 解析链接请求
type SkillParseLinkRequest struct {
    ShareURL    string `json:"share_url" binding:"required"`
    ExtractCode string `json:"extract_code"`
}

// SkillParseLinkResponse 解析链接响应
type SkillParseLinkResponse struct {
    Files []quark.File `json:"files"`
}

// ParseLink 解析分享链接
func ParseLink(c *gin.Context) {
    var req SkillParseLinkRequest
    if err := c.ShouldBindJSON(&req); err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }
    
    // 获取夸克 Cookie
    cookie := getConfig("quark_cookie")
    if cookie == "" {
        c.JSON(http.StatusBadRequest, gin.H{"error": "请先配置夸克网盘 Cookie"})
        return
    }
    
    // 解析分享链接
    pwdID, err := quark.ParseShareURL(req.ShareURL)
    if err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }
    
    // 创建客户端
    client := quark.NewClient(cookie)
    
    // 获取 token
    token, err := client.GetShareToken(pwdID, req.ExtractCode)
    if err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }
    
    // 获取文件列表 (根目录)
    detail, err := client.GetShareDetail(pwdID, token.Data.Stoken, "0", 1)
    if err != nil {
        c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
        return
    }
    
    c.JSON(http.StatusOK, SkillParseLinkResponse{Files: detail.Data.List})
}

// SkillSaveLinkRequest 直接转存请求
type SkillSaveLinkRequest struct {
    ShareURL    string   `json:"share_url" binding:"required"`
    ExtractCode string   `json:"extract_code"`
    Files       []string `json:"files"`
    SaveDir     string   `json:"save_dir"`
    LocalDir    string   `json:"local_dir"`
    MediaName   string   `json:"media_name"`
    Year        string   `json:"year"`
    MediaType   string   `json:"media_type"`
}

// SaveLink 直接转存分享链接
func SaveLink(c *gin.Context) {
    var req SkillSaveLinkRequest
    if err := c.ShouldBindJSON(&req); err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }
    
    // 创建任务
    t := task.NewTask("save_link", req)
    if err := task.Add(t); err != nil {
        c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
        return
    }
    
    // 异步执行
    go executeSaveTask(t.ID)
    
    c.JSON(http.StatusOK, SkillSaveResponse{
        TaskID: t.ID,
        Status: "pending",
    })
}

// GetTask 查询任务状态
func GetTask(c *gin.Context) {
    taskID := c.Param("id")
    
    t, err := task.Get(taskID)
    if err != nil {
        c.JSON(http.StatusNotFound, gin.H{"error": "任务不存在"})
        return
    }
    
    c.JSON(http.StatusOK, t)
}

// getConfig 从数据库获取配置
func getConfig(key string) string {
    var value string
    err := db.DB.QueryRow("SELECT value FROM config WHERE key = ?", key).Scan(&value)
    if err != nil {
        return ""
    }
    return value
}
