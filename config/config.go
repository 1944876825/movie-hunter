package config

import (
	"os"
)

type Config struct {
	Port         string
	DatabasePath string
	DataDir      string
}

func Load() *Config {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8088"
	}
	
	dataDir := os.Getenv("DATA_DIR")
	if dataDir == "" {
		dataDir = "./data"
	}
	
	return &Config{
		Port:         port,
		DatabasePath: dataDir + "/movie-hunter.db",
		DataDir:      dataDir,
	}
}
