package search

import (
    "fmt"
    "sync"
)

// SearchResult 搜索结果
type SearchResult struct {
    ID          string `json:"id"`
    Title       string `json:"title"`
    Source      string `json:"source"`
    Type        string `json:"type"`        // quark_share | magnet | bt | direct
    ShareURL    string `json:"share_url"`
    ExtractCode string `json:"extract_code"`
    Quality     string `json:"quality"`
    Size        string `json:"size"`
    Provider    string `json:"provider"`
}

// Provider 搜索源接口
type Provider interface {
    Name() string
    Search(keyword string, provider string) ([]SearchResult, error)
}

// Engine 搜索引擎
type Engine struct {
    providers []Provider
}

// NewEngine 创建搜索引擎
func NewEngine() *Engine {
    return &Engine{
        providers: make([]Provider, 0),
    }
}

// RegisterProvider 注册搜索源
func (e *Engine) RegisterProvider(p Provider) {
    e.providers = append(e.providers, p)
}

// Search 搜索所有源
func (e *Engine) Search(keyword string, provider string) ([]SearchResult, error) {
    var (
        results []SearchResult
        mutex   sync.Mutex
        wg      sync.WaitGroup
        errors  []error
    )
    
    for _, p := range e.providers {
        wg.Add(1)
        go func(p Provider) {
            defer wg.Done()
            
            r, err := p.Search(keyword, provider)
            if err != nil {
                mutex.Lock()
                errors = append(errors, fmt.Errorf("%s 搜索失败: %v", p.Name(), err))
                mutex.Unlock()
                return
            }
            
            mutex.Lock()
            results = append(results, r...)
            mutex.Unlock()
        }(p)
    }
    
    wg.Wait()

    if len(results) == 0 && len(errors) > 0 {
        return nil, fmt.Errorf("%v", errors[0])
    }

    return results, nil
}
