package db

import (
	"database/sql"
	"fmt"
	"os"
	
	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func Init(dbPath string) error {
	// 确保数据目录存在
	if err := os.MkdirAll(dbPath[:len(dbPath)-len("/movie-hunter.db")], 0755); err != nil {
		return err
	}
	
	var err error
	DB, err = sql.Open("sqlite3", dbPath)
	if err != nil {
		return err
	}
	
	// 创建表
	if err := createTables(); err != nil {
		return err
	}
	
	return nil
}

func Close() {
	if DB != nil {
		DB.Close()
	}
}

func createTables() error {
	queries := []string{
		`CREATE TABLE IF NOT EXISTS config (
			key TEXT PRIMARY KEY,
			value TEXT
		)`,
		`CREATE TABLE IF NOT EXISTS crawlers (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			language TEXT NOT NULL,
			script TEXT NOT NULL,
			providers TEXT,
			enabled INTEGER DEFAULT 1,
			description TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS mac_cms_sites (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			url TEXT NOT NULL,
			enabled INTEGER DEFAULT 1,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS tasks (
			id TEXT PRIMARY KEY,
			type TEXT NOT NULL,
			status TEXT NOT NULL,
			params TEXT DEFAULT '{}',
			keyword TEXT,
			share_url TEXT,
			save_dir TEXT,
			local_dir TEXT,
			media_name TEXT,
			year TEXT,
			progress INTEGER DEFAULT 0,
			error TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
	}
	
	for _, query := range queries {
		if _, err := DB.Exec(query); err != nil {
			return fmt.Errorf("创建表失败: %v", err)
		}
	}
	
	return nil
}
