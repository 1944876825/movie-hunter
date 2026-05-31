package router

import (
	"movie-hunter/internal/config"
	"movie-hunter/internal/handler"
	"strings"

	"github.com/gin-gonic/gin"
)

func Setup(cfg *config.Config) *gin.Engine {
	r := gin.Default()
	
	// SPA 静态文件 (Vite build output)
	r.Static("/assets", "./web/dist/assets")
	r.StaticFile("/", "./web/dist/index.html")
	r.NoRoute(func(c *gin.Context) {
		// 非 /api 路径返回 index.html，支持 SPA hash 路由刷新
		if !strings.HasPrefix(c.Request.URL.Path, "/api") {
			c.File("./web/dist/index.html")
		} else {
			c.JSON(404, gin.H{"error": "not found"})
		}
	})
	
	// API 路由
	api := r.Group("/api")
	{
		// Skill API (给 OpenClaw 调用)
		skill := api.Group("/skill")
		{
			skill.POST("/search", handler.Search)
			skill.POST("/detail", handler.Detail)
			skill.POST("/save", handler.Save)
			skill.POST("/parse_link", handler.ParseLink)
			skill.POST("/save_link", handler.SaveLink)
			skill.GET("/task/:id", handler.GetTask)
		}
		
		// 配置管理
		api.GET("/config", handler.GetConfig)
		api.PUT("/config", handler.UpdateConfig)
		
		// 文件浏览
		api.GET("/fs/browse", handler.BrowseDir)
		
		// 夸克网盘
		api.POST("/quark/validate", handler.ValidateQuarkCookie)
		api.GET("/quark/space", handler.GetQuarkSpace)
		api.GET("/quark/files", handler.ListCloudFiles)
		api.POST("/quark/download", handler.ServerDownloadHandler)
		
		// 任务管理
		api.GET("/tasks", handler.ListTasks)
		api.GET("/tasks/:id", handler.GetTaskDetail)
		api.DELETE("/tasks/:id", handler.DeleteTask)
		api.POST("/tasks/:id/retry", handler.RetryTask)
		api.POST("/tasks/:id/stop", handler.StopTaskHandler)
		
		// 爬虫管理
		api.GET("/crawlers", handler.ListCrawlers)
		api.POST("/crawlers", handler.UploadCrawler)
		api.GET("/crawlers/:id", handler.GetCrawler)
		api.PUT("/crawlers/:id", handler.UpdateCrawler)
		api.DELETE("/crawlers/:id", handler.DeleteCrawler)
		api.POST("/crawlers/:id/test", handler.TestCrawler)
		api.POST("/crawlers/:id/enable", handler.EnableCrawler)
		api.POST("/crawlers/:id/disable", handler.DisableCrawler)
		
		// 苹果 CMS 站点管理
		api.GET("/mac_cms/sites", handler.ListMacCMSSites)
		api.POST("/mac_cms/sites", handler.AddMacCMSSite)
		api.PUT("/mac_cms/sites/:id", handler.UpdateMacCMSSite)
		api.DELETE("/mac_cms/sites/:id", handler.DeleteMacCMSSite)
		api.POST("/mac_cms/sites/:id/test", handler.TestMacCMSSite)
		api.POST("/mac_cms/search", handler.SearchMacCMS)
		api.POST("/mac_cms/play", handler.ParseMacCMSPlayURL)
		api.POST("/m3u8/download", handler.DownloadM3U8)

		// 依赖管理
		api.GET("/deps", handler.ListDeps)
		api.POST("/deps/install", handler.InstallDeps)
		api.POST("/deps/uninstall", handler.UninstallDeps)
	}
	
	return r
}
