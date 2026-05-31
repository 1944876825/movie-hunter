package providers

import (
	"encoding/json"
	"fmt"
	"movie-hunter/search"
	"os"
	"os/exec"
	"strings"
	"time"
)

// CrawlerProvider 用户自定义爬虫
type CrawlerProvider struct {
	id        string
	name      string
	language  string
	script    string
	providers []string
	enabled   bool
}

// NewCrawlerProvider 创建爬虫 provider
func NewCrawlerProvider(id, name, language, script string, providers []string) *CrawlerProvider {
	return &CrawlerProvider{
		id:        id,
		name:      name,
		language:  language,
		script:    script,
		providers: providers,
		enabled:   true,
	}
}

func (p *CrawlerProvider) Name() string {
	return p.name
}

// Search 执行爬虫脚本
func (p *CrawlerProvider) Search(keyword string, provider string) ([]search.SearchResult, error) {
	// 写入临时脚本文件
	tmpFile := fmt.Sprintf("/tmp/crawler_%s_%d", p.id, time.Now().Unix())
	if err := os.WriteFile(tmpFile, []byte(p.script), 0755); err != nil {
		return nil, fmt.Errorf("写入脚本失败: %v", err)
	}
	defer os.Remove(tmpFile)

	// 准备输入
	input := map[string]interface{}{
		"action":   "search",
		"keyword":  keyword,
		"provider": provider,
	}
	inputJSON, _ := json.Marshal(input)

	// 执行脚本（使用写入的临时文件）
	var cmd *exec.Cmd
	switch p.language {
	case "nodejs", "javascript":
		cmd = exec.Command("node", tmpFile)
	case "python":
		cmd = exec.Command("python3", tmpFile)
	default:
		return nil, fmt.Errorf("不支持的语言: %s", p.language)
	}

	// 通过环境变量传递参数，避免 stdin pipe 时序问题
	// 获取工作目录用于依赖路径
	wd, _ := os.Getwd()

	cmd.Env = append(os.Environ(),
		fmt.Sprintf("CRAWLER_INPUT=%s", string(inputJSON)),
		fmt.Sprintf("NODE_PATH=%s/deps/node_modules", wd),
		fmt.Sprintf("PYTHONPATH=%s/deps", wd),
	)

	var output strings.Builder
	cmd.Stdout = &output

	var stderr strings.Builder
	cmd.Stderr = &stderr

	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("启动脚本失败: %v", err)
	}

	done := make(chan error, 1)
	go func() {
		done <- cmd.Wait()
	}()

	select {
	case err := <-done:
		if err != nil {
			return nil, fmt.Errorf("脚本执行失败: %v, stderr: %q", err, stderr.String())
		}
	case <-time.After(30 * time.Second):
		cmd.Process.Kill()
		return nil, fmt.Errorf("脚本执行超时")
	}

	// 解析输出
	var result struct {
		Success bool                  `json:"success"`
		Results []search.SearchResult `json:"results"`
		Error   string                `json:"error"`
	}

	if err := json.Unmarshal([]byte(output.String()), &result); err != nil {
		return nil, fmt.Errorf("解析脚本输出失败: %v, stdout: %q, stderr: %q", err, output.String(), stderr.String())
	}

	if !result.Success {
		return nil, fmt.Errorf("脚本执行失败: %s", result.Error)
	}

	// 过滤 provider
	if provider != "" {
		var filtered []search.SearchResult
		for _, r := range result.Results {
			if r.Provider == provider {
				filtered = append(filtered, r)
			}
		}
		return filtered, nil
	}

	return result.Results, nil
}

// CrawlerMeta 爬虫元信息
type CrawlerMeta struct {
	Success     bool     `json:"success"`
	Name        string   `json:"name"`
	Providers   []string `json:"providers"`
	Description string   `json:"description"`
}
