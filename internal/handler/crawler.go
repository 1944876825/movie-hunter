package handler

import (
	"database/sql"
	"net/http"
	"movie-hunter/internal/db"
	
	"github.com/gin-gonic/gin"
)

type Crawler struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Language    string `json:"language"`
	Script      string `json:"script"`
	Providers   string `json:"providers"`
	Enabled     int    `json:"enabled"`
	Description string `json:"description"`
}

// ListCrawlers 列出爬虫
func ListCrawlers(c *gin.Context) {
	rows, err := db.DB.Query("SELECT id, name, language, script, providers, enabled, description FROM crawlers")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var crawlers []Crawler
	for rows.Next() {
		var cr Crawler
		if err := rows.Scan(&cr.ID, &cr.Name, &cr.Language, &cr.Script, &cr.Providers, &cr.Enabled, &cr.Description); err != nil {
			continue
		}
		crawlers = append(crawlers, cr)
	}

	if crawlers == nil {
		crawlers = []Crawler{}
	}
	c.JSON(http.StatusOK, crawlers)
}

// UploadCrawler 上传爬虫
func UploadCrawler(c *gin.Context) {
	var cr Crawler
	if err := c.ShouldBindJSON(&cr); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// 默认启用
	enabled := cr.Enabled
	if enabled == 0 {
		enabled = 1
	}

	_, err := db.DB.Exec(`
		INSERT OR REPLACE INTO crawlers (id, name, language, script, providers, enabled, description, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
	`, cr.ID, cr.Name, cr.Language, cr.Script, cr.Providers, enabled, cr.Description)

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "爬虫已上传", "id": cr.ID})
}

// GetCrawler 获取爬虫
func GetCrawler(c *gin.Context) {
	id := c.Param("id")
	
	var cr Crawler
	err := db.DB.QueryRow("SELECT id, name, language, script, providers, enabled, description FROM crawlers WHERE id = ?", id).
		Scan(&cr.ID, &cr.Name, &cr.Language, &cr.Script, &cr.Providers, &cr.Enabled, &cr.Description)
	
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "爬虫不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, cr)
}

// DeleteCrawler 删除爬虫
func DeleteCrawler(c *gin.Context) {
	id := c.Param("id")
	_, err := db.DB.Exec("DELETE FROM crawlers WHERE id = ?", id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "爬虫已删除"})
}

// EnableCrawler 启用爬虫
func EnableCrawler(c *gin.Context) {
	id := c.Param("id")
	_, err := db.DB.Exec("UPDATE crawlers SET enabled = 1, updated_at = datetime('now') WHERE id = ?", id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "爬虫已启用"})
}

// DisableCrawler 禁用爬虫
func DisableCrawler(c *gin.Context) {
	id := c.Param("id")
	_, err := db.DB.Exec("UPDATE crawlers SET enabled = 0, updated_at = datetime('now') WHERE id = ?", id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "爬虫已禁用"})
}
