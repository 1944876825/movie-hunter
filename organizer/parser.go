package organizer

import (
	"fmt"
	"regexp"
	"strings"
)

type MediaInfo struct {
	Name    string
	Year    string
	Season  string
	Episode string
	Quality string
	Ext     string
}

func ParseFilename(filename string) *MediaInfo {
	info := &MediaInfo{}
	
	parts := strings.Split(filename, ".")
	if len(parts) > 1 {
		info.Ext = parts[len(parts)-1]
	}
	
	yearRe := regexp.MustCompile(`\((\d{4})\)`)
	if matches := yearRe.FindStringSubmatch(filename); len(matches) > 0 {
		info.Year = matches[1]
	}
	
	seRe := regexp.MustCompile(`(?i)[sS](\d{1,2})[eE](\d{1,3})`)
	if matches := seRe.FindStringSubmatch(filename); len(matches) > 0 {
		info.Season = fmt.Sprintf("%02s", matches[1])
		info.Episode = fmt.Sprintf("%02s", matches[2])
	}
	
	qualityRe := regexp.MustCompile(`(?i)(4k|2160p|1080p|720p)`)
	if matches := qualityRe.FindStringSubmatch(filename); len(matches) > 0 {
		info.Quality = strings.ToUpper(matches[1])
	}
	
	nameRe := regexp.MustCompile(`^([^(\[【]+)`)
	if matches := nameRe.FindStringSubmatch(filename); len(matches) > 0 {
		info.Name = strings.TrimSpace(matches[1])
	}
	
	return info
}

func GenerateMoviePath(info *MediaInfo) string {
	if info.Year != "" {
		return fmt.Sprintf("%s (%s)/%s (%s).%s", info.Name, info.Year, info.Name, info.Year, info.Ext)
	}
	return fmt.Sprintf("%s/%s.%s", info.Name, info.Name, info.Ext)
}

func GenerateTVPath(info *MediaInfo) string {
	seasonNum := "01"
	if info.Season != "" {
		seasonNum = info.Season
	}
	
	episode := "01"
	if info.Episode != "" {
		episode = info.Episode
	}
	
	if info.Year != "" {
		return fmt.Sprintf("%s (%s)/Season %s/%s S%sE%s.%s", 
			info.Name, info.Year, seasonNum, info.Name, seasonNum, episode, info.Ext)
	}
	return fmt.Sprintf("%s/Season %s/%s S%sE%s.%s", 
		info.Name, seasonNum, info.Name, seasonNum, episode, info.Ext)
}
