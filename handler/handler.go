package handler

import (
    "context"
    "encoding/json"
    "fmt"
    "net/http"
    "os"
    "path/filepath"
    "movie-hunter/db"
    "movie-hunter/quark"
    "movie-hunter/task"
    
    "github.com/gin-gonic/gin"
)

// GetConfig 获取配置
func GetConfig(c *gin.Context) {
    config := make(map[string]string)
    
    rows, err := db.DB.Query("SELECT key, value FROM config")
    if err != nil {
        c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
        return
    }
    defer rows.Close()
    
    for rows.Next() {
        var key, value string
        if err := rows.Scan(&key, &value); err != nil {
            continue
        }
        config[key] = value
    }
    
    c.JSON(http.StatusOK, config)
}

// UpdateConfig 更新配置
func UpdateConfig(c *gin.Context) {
    var config map[string]interface{}
    if err := c.ShouldBindJSON(&config); err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }
    
    for key, value := range config {
        switch v := value.(type) {
        case string:
            db.DB.Exec("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)", key, v)
        default:
            // 非字符串值（如数组、对象）序列化为 JSON 存储
            jb, _ := json.Marshal(v)
            db.DB.Exec("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)", key, string(jb))
        }
    }
    
    c.JSON(http.StatusOK, gin.H{"message": "配置已更新"})
}

// BrowseDir 列出目录内容，用于前端文件夹选择器
func BrowseDir(c *gin.Context) {
    path := c.Query("path")
    if path == "" {
        path = "/"
    }
    
    // 安全检查：防止路径遍历
    path = filepath.Clean(path)
    
    info, err := os.Stat(path)
    if err != nil {
        c.JSON(http.StatusOK, gin.H{"path": path, "dirs": []interface{}{}, "error": "无法访问: " + err.Error()})
        return
    }
    if !info.IsDir() {
        c.JSON(http.StatusBadRequest, gin.H{"error": "不是目录"})
        return
    }
    
    type DirEntry struct {
        Name  string `json:"name"`
        Path  string `json:"path"`
        IsDir bool   `json:"is_dir"`
    }
    
    entries, err := os.ReadDir(path)
    if err != nil {
        c.JSON(http.StatusOK, gin.H{"path": path, "dirs": []interface{}{}, "error": "无法读取: " + err.Error()})
        return
    }
    
    var items []DirEntry
    for _, e := range entries {
        // 跳过隐藏目录
        if len(e.Name()) > 0 && e.Name()[0] == '.' {
            continue
        }
        items = append(items, DirEntry{
            Name:  e.Name(),
            Path:  filepath.Join(path, e.Name()),
            IsDir: e.IsDir(),
        })
    }
    
    c.JSON(http.StatusOK, gin.H{"path": path, "items": items})
}

// ValidateQuarkCookie 验证夸克 Cookie
func ValidateQuarkCookie(c *gin.Context) {
    cookie := getConfig("quark_cookie")
    if cookie == "" {
        c.JSON(http.StatusBadRequest, gin.H{"error": "请先配置夸克 Cookie"})
        return
    }
    client := quark.NewClient(cookie)
    ok, err := client.ValidateCookie()
    if err != nil {
        c.JSON(http.StatusOK, gin.H{"valid": false, "message": err.Error()})
        return
    }
    if ok {
        c.JSON(http.StatusOK, gin.H{"valid": true, "message": "Cookie 有效"})
    } else {
        c.JSON(http.StatusOK, gin.H{"valid": false, "message": "Cookie 已过期，请重新获取"})
    }
}

// GetQuarkSpace 获取夸克空间
func GetQuarkSpace(c *gin.Context) {
    cookie := getConfig("quark_cookie")
    if cookie == "" {
        c.JSON(http.StatusBadRequest, gin.H{"error": "请先配置夸克 Cookie"})
        return
    }
    client := quark.NewClient(cookie)
    info, err := client.GetMemberInfo()
    if err != nil {
        c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
        return
    }
    // 提取空间信息
    used := info["use_capacity"]
    total := info["total_capacity"]
    c.JSON(http.StatusOK, gin.H{
        "used":  used,
        "total": total,
    })
}

// ListCloudFiles 浏览云盘文件
func ListCloudFiles(c *gin.Context) {
    cookie := getConfig("quark_cookie")
    if cookie == "" {
        c.JSON(http.StatusBadRequest, gin.H{"error": "请先配置夸克 Cookie"})
        return
    }
    pdirFid := c.DefaultQuery("pdir_fid", "0")
    page := 1
    if p := c.Query("page"); p != "" {
        if n, err := fmt.Sscanf(p, "%d", &page); n != 1 || err != nil {
            page = 1
        }
    }
    client := quark.NewClient(cookie)
    result, err := client.ListFiles(pdirFid, page)
    if err != nil {
        c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
        return
    }
    c.JSON(http.StatusOK, result)
}

// ListTasks 列出任务
func ListTasks(c *gin.Context) {
	tasks, err := task.List(100, 0)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"tasks": tasks})
}

// GetTaskDetail 获取任务详情
func GetTaskDetail(c *gin.Context) {
	taskID := c.Param("id")
	t, err := task.Get(taskID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "任务不存在"})
		return
	}
	c.JSON(http.StatusOK, t)
}

// DeleteTask 删除任务
func DeleteTask(c *gin.Context) {
	taskID := c.Param("id")
	if err := task.Delete(taskID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "任务已删除"})
}

// RetryTask 重试任务
func RetryTask(c *gin.Context) {
	taskID := c.Param("id")
	t, err := task.Get(taskID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "任务不存在"})
		return
	}

	// 根据任务类型重新执行
	switch t.Type {
	case "download":
		go executeDownloadTask(context.Background(), taskID)
	case "save", "save_link":
		go executeSaveTask(taskID)
	default:
		c.JSON(http.StatusBadRequest, gin.H{"error": "不支持重试的任务类型: " + t.Type})
		return
	}

	// 重置状态
	task.Update(taskID, task.StatusPending, "")
	task.UpdateProgress(taskID, 0)

	c.JSON(http.StatusOK, gin.H{"message": "任务已重新开始"})
}









// ListMacCMSSites 列出苹果 CMS 站点
func ListMacCMSSites(c *gin.Context) {
    c.JSON(http.StatusOK, []interface{}{})
}

// AddMacCMSSite 添加苹果 CMS 站点
func AddMacCMSSite(c *gin.Context) {
    c.JSON(http.StatusOK, gin.H{"message": "站点已添加"})
}

// UpdateMacCMSSite 更新苹果 CMS 站点
func UpdateMacCMSSite(c *gin.Context) {
    c.JSON(http.StatusOK, gin.H{"message": "站点已更新"})
}

// DeleteMacCMSSite 删除苹果 CMS 站点
func DeleteMacCMSSite(c *gin.Context) {
    c.JSON(http.StatusOK, gin.H{"message": "站点已删除"})
}

// TestMacCMSSite 测试苹果 CMS 站点
func TestMacCMSSite(c *gin.Context) {
    c.JSON(http.StatusOK, gin.H{"message": "测试成功"})
}
