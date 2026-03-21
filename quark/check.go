package quark

import (
	"fmt"
	"strings"
)

// CheckShareContent 检查分享内容（递归检查子文件夹）
// 返回：文件数量、视频文件列表、是否有有效内容
func (c *Client) CheckShareContent(pwdID, stoken, pdirFid string, depth int) (fileCount int, videoFiles []File, hasContent bool, err error) {
	if depth > 3 { // 限制递归深度
		return 0, nil, false, nil
	}
	
	detail, err := c.GetShareDetail(pwdID, stoken, pdirFid, 1)
	if err != nil {
		return 0, nil, false, err
	}

	videoExts := map[string]bool{
		".mp4": true, ".mkv": true, ".avi": true, ".mov": true,
		".wmv": true, ".flv": true, ".webm": true, ".m2ts": true,
	}

	for _, file := range detail.Data.List {
		if file.File {
			fileCount++
			// 检查是否是视频文件
			fileName := strings.ToLower(file.FileName)
			for ext := range videoExts {
				if strings.HasSuffix(fileName, ext) {
					videoFiles = append(videoFiles, file)
					break
				}
			}
		} else {
			// 是文件夹，递归检查
			subCount, subVideos, subHas, subErr := c.CheckShareContent(pwdID, stoken, file.Fid, depth+1)
			if subErr == nil {
				fileCount += subCount
				videoFiles = append(videoFiles, subVideos...)
				if subHas {
					hasContent = true
				}
			}
		}
	}

	if len(videoFiles) > 0 {
		hasContent = true
	}
	return fileCount, videoFiles, hasContent, nil
}

// FormatFileSize 格式化文件大小
func FormatFileSize(size int64) string {
	const (
		KB = 1024
		MB = KB * 1024
		GB = MB * 1024
	)
	
	switch {
	case size >= GB:
		return fmt.Sprintf("%.2f GB", float64(size)/float64(GB))
	case size >= MB:
		return fmt.Sprintf("%.2f MB", float64(size)/float64(MB))
	case size >= KB:
		return fmt.Sprintf("%.2f KB", float64(size)/float64(KB))
	default:
		return fmt.Sprintf("%d B", size)
	}
}
