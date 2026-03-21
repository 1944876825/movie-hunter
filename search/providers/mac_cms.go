package providers

import (
    "fmt"
    "strings"
    "time"

    "github.com/go-resty/resty/v2"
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

// MacCMSProvider 苹果 CMS 采集站
type MacCMSProvider struct {
    name    string
    url     string
    client  *resty.Client
}

// NewMacCMSProvider 创建苹果 CMS provider
func NewMacCMSProvider(name, url string) *MacCMSProvider {
    return &MacCMSProvider{
        name:   name,
        url:    strings.TrimSuffix(url, "/"),
        client: resty.New().SetTimeout(15 * time.Second),
    }
}

func (p *MacCMSProvider) Name() string {
    return p.name
}

// VodResponse 苹果 CMS 响应
type VodResponse struct {
    Code  int    `json:"code"`
    Msg   string `json:"msg"`
    Total int    `json:"total"`
    List  []Vod  `json:"list"`
}

// Vod 影片数据
type Vod struct {
    ID          int    `json:"vod_id"`
    Name        string `json:"vod_name"`
    Year        string `json:"vod_year"`
    Area        string `json:"vod_area"`
    Remarks     string `json:"vod_remarks"`
    PlayURL     string `json:"vod_play_url"`
}

// Search 搜索
func (p *MacCMSProvider) Search(keyword string, provider string) ([]SearchResult, error) {
    u := p.url + "/api.php/provide/vod/"
    
    var result VodResponse
    _, err := p.client.R().
        SetQueryParams(map[string]string{
            "ac":  "detail",
            "wd": keyword,
        }).
        SetResult(&result).
        Get(u)
    
    if err != nil {
        return nil, fmt.Errorf("请求失败: %v", err)
    }
    
    if result.Code != 1 {
        return nil, fmt.Errorf("搜索失败: %s", result.Msg)
    }
    
    // 解析结果
    var results []SearchResult
    for _, vod := range result.List {
        // 解析播放链接: 平台$链接#提取码
        playInfos := parsePlayURL(vod.PlayURL)
        
        for _, info := range playInfos {
            // 如果指定了 provider，过滤
            if provider != "" && info.Provider != provider {
                continue
            }
            
            results = append(results, SearchResult{
                ID:          fmt.Sprintf("%s_%d", p.name, vod.ID),
                Title:       fmt.Sprintf("%s (%s) %s", vod.Name, vod.Year, vod.Remarks),
                Source:      p.name,
                Type:        info.Type,
                ShareURL:    info.URL,
                ExtractCode: info.Code,
                Quality:     vod.Remarks,
                Provider:    info.Provider,
            })
        }
    }
    
    return results, nil
}

// PlayInfo 播放信息
type PlayInfo struct {
    Type     string // quark_share | magnet | direct
    URL      string
    Code     string
    Provider string
}

// parsePlayURL 解析播放链接
func parsePlayURL(playURL string) []PlayInfo {
    var infos []PlayInfo
    
    // 格式: 夸克$https://pan.quark.cn/s/xxx#提取码
    // 或: 多个链接用 # 分隔
    lines := strings.Split(playURL, "#")
    
    for _, line := range lines {
        line = strings.TrimSpace(line)
        if line == "" {
            continue
        }
        
        // 解析 平台$链接
        parts := strings.SplitN(line, "$", 2)
        var provider, url string
        if len(parts) == 2 {
            provider = strings.TrimSpace(parts[0])
            url = strings.TrimSpace(parts[1])
        } else {
            url = line
        }
        
        // 识别类型
        var playType string
        switch {
        case strings.Contains(url, "quark.cn"):
            playType = "quark_share"
            provider = "quark"
        case strings.Contains(url, "aliyundrive.com"):
            playType = "ali_share"
            provider = "ali"
        case strings.Contains(url, "pan.baidu.com"):
            playType = "baidu_share"
            provider = "baidu"
        case strings.HasPrefix(url, "magnet:"):
            playType = "magnet"
            provider = "magnet"
        case strings.HasPrefix(url, "http"):
            playType = "direct"
        default:
            continue
        }
        
        infos = append(infos, PlayInfo{
            Type:     playType,
            URL:      url,
            Code:     "", // 提取码已经在 playURL 中被 # 分隔了
            Provider: provider,
        })
    }
    
    return infos
}
