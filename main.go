package main

import (
	"log"
	"movie-hunter/internal/config"
	"movie-hunter/internal/db"
	"movie-hunter/internal/handler"
	"movie-hunter/internal/router"
)

func main() {
	// 加载配置
	cfg := config.Load()
	
	// 初始化数据库
	if err := db.Init(cfg.DatabasePath); err != nil {
		log.Fatal("数据库初始化失败:", err)
	}
	defer db.Close()
	
	// 恢复中断的任务
	handler.RecoverTasks()
	
	// 启动服务
	r := router.Setup(cfg)
	log.Println("🎬 MovieHunter 启动在 :", cfg.Port)
	if err := r.Run(":" + cfg.Port); err != nil {
		log.Fatal("启动失败:", err)
	}
}
