package handler

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"movie-hunter/internal/db"
	"os"
	"os/exec"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// UpdateCrawler 更新爬虫
func UpdateCrawler(c *gin.Context) {
	id := c.Param("id")
	var cr Crawler
	if err := c.ShouldBindJSON(&cr); err != nil {
		c.JSON(400, gin.H{"error": err.Error()})
		return
	}

	_, err := db.DB.Exec(`
		UPDATE crawlers SET name=?, language=?, script=?, providers=?, description=?, updated_at=datetime('now')
		WHERE id=?
	`, cr.Name, cr.Language, cr.Script, cr.Providers, cr.Description, id)

	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"message": "爬虫已更新"})
}

// TestCrawler 测试爬虫 - 真正执行脚本并返回输出
func TestCrawler(c *gin.Context) {
	id := c.Param("id")

	// 获取爬虫信息
	var cr Crawler
	err := db.DB.QueryRow("SELECT id, name, language, script, providers, enabled, description FROM crawlers WHERE id = ?", id).
		Scan(&cr.ID, &cr.Name, &cr.Language, &cr.Script, &cr.Providers, &cr.Enabled, &cr.Description)

	if err == sql.ErrNoRows {
		c.JSON(404, gin.H{"error": "爬虫不存在"})
		return
	}
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	// 解析请求体中的测试输入（可选）
	var testInput map[string]interface{}
	if c.Request.Body != nil {
		_ = json.NewDecoder(c.Request.Body).Decode(&testInput)
	}
	if testInput == nil {
		testInput = map[string]interface{}{
			"action":   "search",
			"keyword":  "test",
			"provider": "",
		}
	}
	if _, ok := testInput["action"]; !ok {
		testInput["action"] = "search"
	}

	inputJSON, _ := json.Marshal(testInput)

	// 写入临时脚本文件
	tmpFile := fmt.Sprintf("/tmp/crawler_test_%s_%d", cr.ID, time.Now().Unix())
	if err := os.WriteFile(tmpFile, []byte(cr.Script), 0755); err != nil {
		c.JSON(500, gin.H{"error": "写入脚本失败: " + err.Error()})
		return
	}
	defer os.Remove(tmpFile)

	// 根据语言选择执行命令
	var cmd *exec.Cmd
	switch cr.Language {
	case "nodejs", "javascript":
		cmd = exec.Command("node", tmpFile)
	case "python":
		cmd = exec.Command("python3", tmpFile)
	default:
		c.JSON(400, gin.H{"error": "不支持的语言: " + cr.Language})
		return
	}

	// 通过环境变量传递参数
	cmd.Env = append(os.Environ(),
		fmt.Sprintf("CRAWLER_INPUT=%s", string(inputJSON)),
	)

	var stdout, stderr strings.Builder
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	start := time.Now()
	if err := cmd.Start(); err != nil {
		c.JSON(500, gin.H{
			"error":    "启动脚本失败: " + err.Error(),
			"stderr":   stderr.String(),
			"duration": time.Since(start).Milliseconds(),
		})
		return
	}

	done := make(chan error, 1)
	go func() {
		done <- cmd.Wait()
	}()

	select {
	case err := <-done:
		duration := time.Since(start).Milliseconds()
		resp := gin.H{
			"crawler_id": cr.ID,
			"crawler_name": cr.Name,
			"language":  cr.Language,
			"command":   cmd.String(),
			"input":     string(inputJSON),
			"output":    stdout.String(),
			"stderr":    stderr.String(),
			"duration":  duration,
			"success":   err == nil,
		}
		if err != nil {
			resp["error"] = fmt.Sprintf("脚本执行失败: %v", err)
		}
		c.JSON(200, resp)
	case <-time.After(60 * time.Second):
		cmd.Process.Kill()
		c.JSON(200, gin.H{
			"crawler_id":   cr.ID,
			"crawler_name": cr.Name,
			"language":     cr.Language,
			"command":      cmd.String(),
			"input":        string(inputJSON),
			"output":       stdout.String(),
			"stderr":       stderr.String(),
			"error":        "脚本执行超时（60秒）",
			"duration":     time.Since(start).Milliseconds(),
			"success":      false,
		})
	}
}
