package quark

import (
    "fmt"
    "net/url"
    "regexp"
    "strings"
    "time"

    "github.com/go-resty/resty/v2"
)

const (
    BaseURL = "https://drive.quark.cn"
    UA      = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) quark-cloud-drive/2.5.20 Chrome/100.0.4896.160 Electron/18.3.5.4-b478491100 Safari/537.36 Channel/pckk_other_ch"
)

// Client 夸克网盘客户端
type Client struct {
    httpClient *resty.Client
    cookie     string
}

// NewClient 创建新的夸克客户端
func NewClient(cookie string) *Client {
    return &Client{
        httpClient: resty.New().SetTimeout(30 * time.Second).SetHeader("User-Agent", UA),
        cookie:     cookie,
    }
}

// ShareToken 分享链接token响应
type ShareToken struct {
    Status  int    `json:"status"`
    Code    int    `json:"code"`
    Message string `json:"message"`
    Data    struct {
        Stoken string `json:"stoken"`
    } `json:"data"`
}

// ShareDetail 分享文件详情响应
type ShareDetail struct {
    Status  int    `json:"status"`
    Code    int    `json:"code"`
    Message string `json:"message"`
    Data    struct {
        List []File `json:"list"`
    } `json:"data"`
}

// File 夸克文件
type File struct {
    Fid       string `json:"fid"`
    FileName  string `json:"file_name"`
    Category  int    `json:"category"`
    Size      int64  `json:"size"`
    File      bool   `json:"file"`
    FidToken  string `json:"fid_token"`
}

// SaveResult 转存结果
type SaveResult struct {
    Status  int    `json:"status"`
    Code    int    `json:"code"`
    Message string `json:"message"`
    Data    struct {
        TaskID string `json:"task_id"`
    } `json:"data"`
}

// TaskResult 任务查询结果
type TaskResult struct {
    Status  int    `json:"status"`
    Code    int    `json:"code"`
    Message string `json:"message"`
    Data    struct {
        Status    int    `json:"status"`
        TaskTitle string `json:"task_title"`
        Progress  int    `json:"progress"`
    } `json:"data"`
}

// FileListResult 文件列表结果
type FileListResult struct {
    List  []File `json:"list"`
    Total int    `json:"total"`
}

// DownloadResult 下载链接结果
type DownloadResult struct {
    Status  int    `json:"status"`
    Code    int    `json:"code"`
    Message string `json:"message"`
    Data    []struct {
        DownloadURL string `json:"download_url"`
    } `json:"data"`
}

// GetShareToken 获取分享链接token
func (c *Client) GetShareToken(pwdID, passcode string) (*ShareToken, error) {
    u := BaseURL + "/1/clouddrive/share/sharepage/token"
    
    var result ShareToken
    _, err := c.httpClient.R().
        SetHeader("Cookie", c.cookie).
        SetHeader("Content-Type", "application/json").
        SetQueryParams(map[string]string{
            "pr": "ucpro",
            "fr": "pc",
        }).
        SetBody(map[string]interface{}{
            "pwd_id":    pwdID,
            "passcode": passcode,
        }).
        SetResult(&result).
        Post(u)
    
    if err != nil {
        return nil, fmt.Errorf("请求失败: %v", err)
    }
    
    if result.Code != 0 {
        return nil, fmt.Errorf("获取token失败: %s", result.Message)
    }
    
    return &result, nil
}

// GetShareDetail 获取分享文件列表
func (c *Client) GetShareDetail(pwdID, stoken, pdirFid string, page int) (*ShareDetail, error) {
    u := BaseURL + "/1/clouddrive/share/sharepage/detail"
    
    if page == 0 {
        page = 1
    }
    
    var result ShareDetail
    _, err := c.httpClient.R().
        SetHeader("Cookie", c.cookie).
        SetQueryParams(map[string]string{
            "pr":                "ucpro",
            "fr":                "pc",
            "pwd_id":           pwdID,
            "stoken":           stoken,
            "pdir_fid":         pdirFid,
            "_page":            fmt.Sprintf("%d", page),
            "_size":            "50",
            "_fetch_total":    "1",
            "_sort":            "file_type:asc,updated_at:desc",
        }).
        SetResult(&result).
        Get(u)
    
    if err != nil {
        return nil, fmt.Errorf("请求失败: %v", err)
    }
    
    if result.Code != 0 {
        return nil, fmt.Errorf("获取详情失败: %s", result.Message)
    }
    
    return &result, nil
}

// SaveShareFiles 转存分享文件
func (c *Client) SaveShareFiles(fidList, fidTokenList []string, toPdirFid, pwdID, stoken string) (*SaveResult, error) {
    u := BaseURL + "/1/clouddrive/share/sharepage/save"
    
    var result SaveResult
    _, err := c.httpClient.R().
        SetHeader("Cookie", c.cookie).
        SetHeader("Content-Type", "application/json").
        SetQueryParams(map[string]string{
            "pr":     "ucpro",
            "fr":     "pc",
            "app":    "clouddrive",
            "__t":    fmt.Sprintf("%d", time.Now().Unix()),
        }).
        SetBody(map[string]interface{}{
            "fid_list":       fidList,
            "fid_token_list": fidTokenList,
            "to_pdir_fid":    toPdirFid,
            "pwd_id":         pwdID,
            "stoken":         stoken,
            "pdir_fid":       "0",
            "scene":          "link",
        }).
        SetResult(&result).
        Post(u)
    
    if err != nil {
        return nil, fmt.Errorf("转存请求失败: %v", err)
    }
    
    if result.Code != 0 {
        return nil, fmt.Errorf("转存失败: %s", result.Message)
    }
    
    return &result, nil
}

// QueryTask 查询任务状态
func (c *Client) QueryTask(taskID string) (*TaskResult, error) {
    u := BaseURL + "/1/clouddrive/task"
    
    var result TaskResult
    _, err := c.httpClient.R().
        SetHeader("Cookie", c.cookie).
        SetQueryParams(map[string]string{
            "pr":          "ucpro",
            "fr":          "pc",
            "task_ids":    taskID,
            "retry_index": "0",
        }).
        SetResult(&result).
        Get(u)
    
    if err != nil {
        return nil, fmt.Errorf("查询任务失败: %v", err)
    }
    
    return &result, nil
}

// GetDownloadLink 获取下载链接
func (c *Client) GetDownloadLink(fids []string) (*DownloadResult, error) {
    u := BaseURL + "/1/clouddrive/file/download?pr=ucpro&fr=pc"
    
    var result struct {
        Status  int    `json:"status"`
        Code    int    `json:"code"`
        Message string `json:"message"`
        Data    []struct {
            DownloadURL string `json:"download_url"`
        } `json:"data"`
    }
    
    _, err := c.httpClient.R().
        SetHeader("Cookie", c.cookie).
        SetHeader("Content-Type", "application/json").
        SetHeader("User-Agent", UA).
        SetHeader("Referer", "https://pan.quark.cn/").
        SetBody(map[string]interface{}{
            "fids": fids,
        }).
        SetResult(&result).
        Post(u)
    
    if err != nil {
        return nil, fmt.Errorf("获取下载链接失败: %v", err)
    }
    
    if result.Code != 0 {
        return nil, fmt.Errorf("获取下载链接失败: %s", result.Message)
    }
    
    // 构造 DownloadResult
    out := &DownloadResult{Status: result.Status, Code: result.Code, Message: result.Message}
    for _, d := range result.Data {
        out.Data = append(out.Data, struct{ DownloadURL string `json:"download_url"` }{DownloadURL: d.DownloadURL})
    }
    
    return out, nil
}

// Mkdir 创建目录
func (c *Client) Mkdir(dirPath string) error {
    u := BaseURL + "/1/clouddrive/file?pr=ucpro&fr=pc&uc_param_str="
    
    var result struct {
        Status  int    `json:"status"`
        Code    int    `json:"code"`
        Message string `json:"message"`
        Data    struct {
            Fid string `json:"fid"`
        } `json:"data"`
    }
    
    _, err := c.httpClient.R().
        SetHeader("Cookie", c.cookie).
        SetHeader("Content-Type", "application/json").
        SetBody(map[string]interface{}{
            "pdir_fid":       "0",
            "file_name":      "",
            "dir_path":       dirPath,
            "dir_init_lock":  false,
        }).
        SetResult(&result).
        Post(u)
    
    if err != nil {
        return fmt.Errorf("创建目录失败: %v", err)
    }
    
    if result.Status != 200 || result.Code != 0 {
        return fmt.Errorf("创建目录失败 (status=%d, code=%d): %s", result.Status, result.Code, result.Message)
    }
    
    return nil
}

// ListFiles 获取目录下的文件列表
func (c *Client) ListFiles(pdirFid string, page int) (*FileListResult, error) {
    u := BaseURL + "/1/clouddrive/file/sort"
    
    var result struct {
        Status  int    `json:"status"`
        Code    int    `json:"code"`
        Message string `json:"message"`
        Data    struct {
            List []File `json:"list"`
        } `json:"data"`
        Metadata struct {
            Total int `json:"_total"`
        } `json:"metadata"`
    }
    
    _, err := c.httpClient.R().
        SetHeader("Cookie", c.cookie).
        SetHeader("Content-Type", "application/json").
        SetQueryParams(map[string]string{
            "pr":          "ucpro",
            "fr":          "pc",
            "uc_param_str": "",
            "pdir_fid":  pdirFid,
            "_page":       fmt.Sprintf("%d", page),
            "_size":       "50",
            "_sort":       "file_type:asc,updated_at:desc",
        }).
        SetResult(&result).
        Get(u)
    
    if err != nil {
        return nil, fmt.Errorf("获取文件列表失败: %v", err)
    }
    
    if result.Status != 200 || result.Code != 0 {
        return nil, fmt.Errorf("获取文件列表失败 (status=%d, code=%d): %s", result.Status, result.Code, result.Message)
    }
    
    total := result.Metadata.Total
    
    return &FileListResult{
        List:    result.Data.List,
        Total:   total,
    }, nil
}

// MkdirAndGetFid 创建目录并返回 fid
// MkdirWithParent 在指定父目录下创建子目录
func (c *Client) MkdirWithParent(pdirFid, dirName string) (string, error) {
	u := BaseURL + "/1/clouddrive/file?pr=ucpro&fr=pc&uc_param_str="
	
	var result struct {
		Status  int    `json:"status"`
		Code    int    `json:"code"`
		Message string `json:"message"`
		Data    struct {
			Fid string `json:"fid"`
		} `json:"data"`
	}
	
	_, err := c.httpClient.R().
		SetHeader("Cookie", c.cookie).
		SetHeader("Content-Type", "application/json").
		SetBody(map[string]interface{}{
			"pdir_fid":       pdirFid,
			"file_name":      dirName,
			"dir_path":       "",
			"dir_init_lock":  false,
		}).
		SetResult(&result).
		Post(u)
	
	if err != nil {
		return "", fmt.Errorf("创建目录失败: %v", err)
	}
	
	if result.Status != 200 || result.Code != 0 {
		return "", fmt.Errorf("创建目录失败 (status=%d, code=%d): %s", result.Status, result.Code, result.Message)
	}
	
	// 返回新创建目录的 fid
	if result.Data.Fid != "" {
		return result.Data.Fid, nil
	}
	
	// API 可能不返回 fid，需要通过路径查询
	return "", nil
}

// GetFidByPath 根据路径获取目录 fid
func (c *Client) GetFidByPath(dirPath string) (string, error) {
    // 从路径中提取各级目录名
    parts := splitPath(dirPath)
    if len(parts) == 0 {
        return "0", nil // 根目录
    }

    // 逐级查找
    pdirFid := "0"
    for _, dirName := range parts {
        fid, err := c.findDirInParent(pdirFid, dirName)
        if err != nil {
            return "", err
        }
        pdirFid = fid
    }
    return pdirFid, nil
}

// findDirInParent 在父目录下查找子目录的 fid
func (c *Client) findDirInParent(pdirFid, dirName string) (string, error) {
    result, err := c.ListFiles(pdirFid, 1)
    if err != nil {
        return "", err
    }
    for _, f := range result.List {
        if f.FileName == dirName && !f.File {
            return f.Fid, nil
        }
    }
    return "", fmt.Errorf("目录 %s 不存在于父目录 %s 下", dirName, pdirFid)
}

// splitPath 将路径拆分为各级目录
func splitPath(p string) []string {
    p = strings.Trim(p, "/")
    if p == "" {
        return nil
    }
    return strings.Split(p, "/")
}

// MkdirAndGetFid 创建目录并返回 fid（在根目录下创建）
func (c *Client) MkdirAndGetFid(dirPath string) (string, error) {
	// 尝试获取 fid（目录可能已存在）
	fid, err := c.GetFidByPath(dirPath)
	if err == nil {
		return fid, nil
	}
	
	// 目录不存在，创建
	if err := c.Mkdir(dirPath); err != nil {
		return "", err
	}
	
	// 重新获取 fid
	time.Sleep(500 * time.Millisecond)
	return c.GetFidByPath(dirPath)
}

// MkdirInParent 在指定父目录下创建子目录并返回 fid
func (c *Client) MkdirInParent(pdirFid, dirName string) (string, error) {
	// 先尝试直接创建
	fid, err := c.MkdirWithParent(pdirFid, dirName)
	if err != nil {
		return "", err
	}
	
	// 如果返回了 fid，直接使用
	if fid != "" {
		return fid, nil
	}
	
	// 否则等待后通过其他方式获取
	time.Sleep(500 * time.Millisecond)
	
	// 这里暂时返回空，实际使用时需要处理
	return "", fmt.Errorf("创建成功但无法获取 fid，请刷新查看")
}

// ParseShareURL 解析分享链接
func ParseShareURL(shareURL string) (pwdID string, err error) {
    // https://pan.quark.cn/s/ABCDEF
    u, err := url.Parse(shareURL)
    if err != nil {
        return "", fmt.Errorf("无效的URL: %v", err)
    }
    
    // 提取 pwd_id (路径 /s/ 后面的部分)
    re := regexp.MustCompile(`/s/([a-zA-Z0-9]+)`)
    matches := re.FindStringSubmatch(u.Path)
    if len(matches) > 1 {
        pwdID = matches[1]
    } else {
        return "", fmt.Errorf("无法从URL中提取分享ID")
    }
    
    return pwdID, nil
}

// ValidateCookie 验证Cookie有效性
func (c *Client) ValidateCookie() (bool, error) {
    u := BaseURL + "/1/clouddrive/file/sort"
    
    var result struct {
        Code    int    `json:"code"`
        Message string `json:"message"`
    }
    
    _, err := c.httpClient.R().
        SetHeader("Cookie", c.cookie).
        SetQueryParams(map[string]string{
            "pr":                "ucpro",
            "fr":                "pc",
            "pdir_fid":         "0",
            "_page":            "1",
            "_size":            "1",
        }).
        SetResult(&result).
        Get(u)
    
    if err != nil {
        return false, fmt.Errorf("验证失败: %v", err)
    }
    
    return result.Code == 0, nil
}

// TranscodingResult 视频转码链接结果
type TranscodingResult struct {
	Status  int    `json:"status"`
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    struct {
		VideoList []struct {
			Resolution string `json:"resolution"`
			VideoInfo  struct {
				URL  string `json:"url"`
				Size int64  `json:"size"`
			} `json:"video_info"`
		} `json:"video_list"`
	} `json:"data"`
}

// GetTranscodingLink 获取视频转码下载链接（绕过大文件限制）
func (c *Client) GetTranscodingLink(fid string) (string, error) {
	u := BaseURL + "/1/clouddrive/file/v2/play/project?pr=ucpro&fr=pc"

	var result TranscodingResult
	_, err := c.httpClient.R().
		SetHeader("Cookie", c.cookie).
		SetHeader("Content-Type", "application/json").
		SetHeader("User-Agent", UA).
		SetHeader("Referer", "https://pan.quark.cn/").
		SetBody(map[string]interface{}{
			"fid":         fid,
			"resolutions": "low,normal,high,super,2k,4k,src",
			"supports":    "fmp4_av",
		}).
		SetResult(&result).
		Post(u)

	if err != nil {
		return "", fmt.Errorf("请求转码链接失败: %v", err)
	}

	if result.Code != 0 {
		return "", fmt.Errorf("获取转码链接失败: %s", result.Message)
	}

	// 优先取 src（原画），否则取最高分辨率
	for _, v := range result.Data.VideoList {
		if v.VideoInfo.URL != "" {
			return v.VideoInfo.URL, nil
		}
	}

	return "", fmt.Errorf("无可用转码链接")
}

// GetMemberInfo 获取会员信息
func (c *Client) GetMemberInfo() (map[string]interface{}, error) {
    u := BaseURL + "/1/clouddrive/member"
    
    var result struct {
        Code    int                    `json:"code"`
        Message string                 `json:"message"`
        Data    map[string]interface{} `json:"data"`
    }
    
    _, err := c.httpClient.R().
        SetHeader("Cookie", c.cookie).
        SetQueryParams(map[string]string{
            "pr": "ucpro",
            "fr": "pc",
        }).
        SetResult(&result).
        Get(u)
    
    if err != nil {
        return nil, fmt.Errorf("获取会员信息失败: %v", err)
    }
    
    if result.Code != 0 {
        return nil, fmt.Errorf("获取会员信息失败: %s", result.Message)
    }
    
    return result.Data, nil
}
