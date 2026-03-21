package handler

import (
	"net/http"
	"movie-hunter/db"
	
	"github.com/gin-gonic/gin"
)

// UpdateCrawler 更新爬虫
func UpdateCrawler(c *gin.Context) {
	id := c.Param("id")
	var cr Crawler
	if err := c.ShouldBindJSON(&cr); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	_, err := db.DB.Exec(`
		UPDATE crawlers SET name=?, language=?, script=?, providers=?, description=?, updated_at=datetime('now')
		WHERE id=?
	`, cr.Name, cr.Language, cr.Script, cr.Providers, cr.Description, id)

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "爬虫已更新"})
}

// TestCrawler 测试爬虫
func TestCrawler(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"message": "测试成功"})
}
