package task

import (
	"database/sql"
	"encoding/json"
	"movie-hunter/internal/db"
	"time"

	"github.com/google/uuid"
)

// Status 任务状态
type Status string

const (
	StatusPending     Status = "pending"
	StatusSaving      Status = "saving"
	StatusDownloading Status = "downloading"
	StatusOrganizing  Status = "organizing"
	StatusDone        Status = "done"
	StatusFailed      Status = "failed"
)

// Task 任务
type Task struct {
	ID        string    `json:"id"`
	Type      string    `json:"type"`
	Status    Status    `json:"status"`
	Params    string    `json:"params"`
	Progress  int       `json:"progress"`
	Error     string    `json:"error"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// NewTask 创建新任务
func NewTask(taskType string, params interface{}) *Task {
	paramsJSON, _ := json.Marshal(params)

	return &Task{
		ID:        uuid.New().String(),
		Type:      taskType,
		Status:    StatusPending,
		Params:    string(paramsJSON),
		Progress:  0,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

// Add 添加任务
func Add(t *Task) error {
	query := `INSERT INTO tasks (id, type, status, params, keyword, share_url, save_dir, local_dir, media_name, year, progress, created_at, updated_at) 
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

	// 解析 params 用于索引字段
	var params struct {
		Keyword   string `json:"keyword"`
		ShareURL  string `json:"share_url"`
		SaveDir   string `json:"save_dir"`
		LocalDir  string `json:"local_dir"`
		MediaName string `json:"media_name"`
		Year      string `json:"year"`
	}
	json.Unmarshal([]byte(t.Params), &params)

	_, err := db.DB.Exec(query,
		t.ID,
		t.Type,
		t.Status,
		t.Params,
		params.Keyword,
		params.ShareURL,
		params.SaveDir,
		params.LocalDir,
		params.MediaName,
		params.Year,
		t.Progress,
		t.CreatedAt,
		t.UpdatedAt,
	)

	return err
}

// Get 获取任务
func Get(id string) (*Task, error) {
	query := `SELECT id, type, status, COALESCE(params, '{}'), 
                     COALESCE(keyword, ''), COALESCE(share_url, ''), COALESCE(save_dir, ''), 
                     COALESCE(local_dir, ''), COALESCE(media_name, ''), COALESCE(year, ''), 
                     progress, COALESCE(error, ''), created_at, updated_at 
              FROM tasks WHERE id = ?`

	t := &Task{}
	var params sql.NullString
	var keyword, shareURL, saveDir, localDir, mediaName, year, errorMsg sql.NullString

	errScan := db.DB.QueryRow(query, id).Scan(
		&t.ID,
		&t.Type,
		&t.Status,
		&params,
		&keyword,
		&shareURL,
		&saveDir,
		&localDir,
		&mediaName,
		&year,
		&t.Progress,
		&errorMsg,
		&t.CreatedAt,
		&t.UpdatedAt,
	)

	if errScan != nil {
		return nil, errScan
	}

	t.Error = errorMsg.String
	t.Params = params.String

	return t, nil
}

// Update 更新任务状态
func Update(id string, status Status, errMsg string) error {
	query := `UPDATE tasks SET status = ?, error = ?, updated_at = ? WHERE id = ?`

	_, err := db.DB.Exec(query, status, errMsg, time.Now(), id)
	return err
}

// UpdateProgress 更新进度
func UpdateProgress(id string, progress int) error {
	query := `UPDATE tasks SET progress = ?, updated_at = ? WHERE id = ?`
	_, err := db.DB.Exec(query, progress, time.Now(), id)
	return err
}

// List 列出任务
func List(limit, offset int) ([]Task, error) {
	query := `SELECT id, type, status, COALESCE(params, '{}'), 
                     COALESCE(keyword, ''), COALESCE(share_url, ''), COALESCE(save_dir, ''), 
                     COALESCE(local_dir, ''), COALESCE(media_name, ''), COALESCE(year, ''), 
                     progress, COALESCE(error, ''), created_at, updated_at 
              FROM tasks ORDER BY created_at DESC LIMIT ? OFFSET ?`

	rows, err := db.DB.Query(query, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var tasks []Task
	for rows.Next() {
		t := Task{}
		var params sql.NullString
		var keyword, shareURL, saveDir, localDir, mediaName, year, errorMsg sql.NullString

		errScan := rows.Scan(
			&t.ID,
			&t.Type,
			&t.Status,
			&params,
			&keyword,
			&shareURL,
			&saveDir,
			&localDir,
			&mediaName,
			&year,
			&t.Progress,
			&errorMsg,
			&t.CreatedAt,
			&t.UpdatedAt,
		)

		if errScan != nil {
			return nil, errScan
		}

		t.Params = params.String
		t.Error = errorMsg.String

		tasks = append(tasks, t)
	}

	return tasks, nil
}

// Delete 删除任务
func Delete(id string) error {
	query := `DELETE FROM tasks WHERE id = ?`

	_, err := db.DB.Exec(query, id)
	return err
}
