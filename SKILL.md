---
name: movie-hunter
description: MovieHunter 影视资源搜刮下载服务。用于搜索影视资源、解析夸克网盘分享链接、转存到网盘、下载到 NAS。当用户需要搜索影片、获取网盘资源、下载影视文件到 NAS 时使用此技能。
---

# MovieHunter Skill

MovieHunter 是一个影视资源搜刮下载服务，部署在飞牛 NAS 上，端口 8088。

## 何时使用

- 用户想搜索某部电影/电视剧
- 用户给了夸克网盘分享链接，想解析或转存
- 用户想把网盘文件下载到 NAS
- 用户想查看下载任务状态
- 用户想浏览夸克网盘文件

## API 基础

- **Base URL**: `http://<NAS_IP>:8088/api`
- **所有请求均为 JSON**

## API 接口

### 搜索影视资源

```
POST /api/skill/search
```

**请求体:**
```json
{
  "keyword": "影片名称",
  "provider": "quark"  // 可选: quark, ali, baidu, bt, magnet
}
```

**响应:**
```json
{
  "results": [
    {
      "title": "影片名",
      "url": "分享链接",
      "source": "来源",
      "type": "电影/电视剧"
    }
  ]
}
```

### 解析分享链接（查看文件列表）

```
POST /api/skill/parse_link
```

**请求体:**
```json
{
  "share_url": "https://pan.quark.cn/s/xxxxx",
  "extract_code": "提取码"  // 可选
}
```

**响应:**
```json
{
  "files": [
    {
      "fid": "文件ID",
      "file_name": "xxx.mp4",
      "size": 1234567890,
      "file": true
    }
  ]
}
```

### 转存分享链接到网盘并下载

```
POST /api/skill/save_link
```

**请求体:**
```json
{
  "share_url": "https://pan.quark.cn/s/xxxxx",
  "extract_code": "提取码",
  "files": ["fid1", "fid2"],
  "save_dir": "网盘存储目录名",
  "local_dir": "/vol1/media/电影/影片名",
  "media_name": "影片名",
  "media_type": "movie",
  "year": "2024"
}
```

**响应:**
```json
{
  "task_id": "任务ID",
  "status": "pending"
}
```

### 查询任务状态

```
GET /api/skill/task/:id
```

**响应:** 完整任务对象，包含 `status`、`progress`、`params` 等。

### 搜索结果详情

```
POST /api/skill/detail
```

**请求体:**
```json
{
  "search_id": "搜索结果ID",
  "share_url": "分享链接",
  "extract_code": "提取码"
}
```

### 转存搜索结果

```
POST /api/skill/save
```

**请求体:**
```json
{
  "search_id": "搜索结果ID",
  "share_url": "分享链接",
  "extract_code": "提取码",
  "files": ["fid1"],
  "local_dir": "/vol1/media/电影/影片名",
  "media_name": "影片名",
  "media_type": "movie",
  "year": "2024"
}
```

### 浏览夸克网盘文件

```
GET /api/quark/files?pdir_fid=<目录FID>
```

FID 为 `0` 时使用配置的存储目录。

### 下载网盘文件到 NAS

```
POST /api/quark/download
```

**请求体（单文件/批量）:**
```json
{
  "fids": ["fid1", "fid2"],
  "names": ["file1.mp4", "file2.mp4"],
  "local_dir": "/vol1/media/电影/影片名"
}
```

**请求体（整个目录）:**
```json
{
  "dir_fid": "目录FID",
  "dir_name": "目录名",
  "local_dir": "/vol1/media/电影/影片名"
}
```

### 任务管理

```
GET  /api/tasks              # 列出所有任务
GET  /api/tasks/:id          # 任务详情
POST /api/tasks/:id/stop     # 停止任务
POST /api/tasks/:id/retry    # 重试任务
DELETE /api/tasks/:id        # 删除任务
```

### NAS 文件浏览

```
GET /api/fs/browse?path=/vol1/media
```

### 夸克网盘空间信息

```
GET /api/quark/space
```

## 配置管理

```
GET /api/config
PUT /api/config
```

**主要配置项:**
- `quark_cookie`: 夸克网盘 Cookie
- `quark_save_dir_fid`: 网盘存储目录 FID
- `quark_save_dir_name`: 网盘存储目录显示名
- `download_dirs`: JSON 数组 `[{"name":"电影","path":"/vol1/media/电影"}]`

## 使用示例

### 场景1：用户说"帮我搜一下《沙丘2》"

1. 调用 `POST /api/skill/search` 搜索
2. 返回结果给用户选择
3. 用户选择后，调用 `POST /api/skill/parse_link` 查看文件
4. 调用 `POST /api/skill/save_link` 转存下载

### 场景2：用户给了分享链接

1. 调用 `POST /api/skill/parse_link` 解析
2. 展示文件列表
3. 确认后调用 `POST /api/skill/save_link` 转存下载

### 场景3：用户想从网盘下载已有文件

1. 调用 `GET /api/quark/files` 浏览网盘
2. 用户选择文件后，调用 `POST /api/quark/download` 下载
3. 下载前需让用户选择存储位置（通过 `GET /api/config` 获取 `download_dirs`）

## 爬虫管理

### 上传爬虫脚本

```
POST /api/crawlers
```

**请求体:**
```json
{
  "id": "codelicence",
  "name": "CodeLicence网盘搜索",
  "language": "javascript",
  "providers": "quark,ali,baidu",
  "description": "CodeLicence网盘资源搜索引擎",
  "script": "#!/usr/bin/env node\n// 完整脚本内容..."
}
```

**字段说明:**
- `id`: 唯一标识（必填）
- `name`: 显示名称（必填）
- `language`: 脚本语言，`javascript` 或 `python`（必填）
- `providers`: 支持的网盘来源，逗号分隔，如 `quark,ali,baidu`（必填）
- `description`: 描述（可选）
- `script`: 完整脚本内容（必填）
- `enabled`: 默认为 1（启用）

### 其他爬虫操作

```
GET    /api/crawlers              # 列出所有爬虫
GET    /api/crawlers/:id          # 获取单个爬虫
PUT    /api/crawlers/:id          # 更新爬虫
DELETE /api/crawlers/:id          # 删除爬虫
POST   /api/crawlers/:id/test     # 测试爬虫
POST   /api/crawlers/:id/enable   # 启用爬虫
POST   /api/crawlers/:id/disable  # 禁用爬虫
```

## 苹果 CMS 站点管理（stub，暂未实现）

```
GET    /api/mac_cms/sites         # 列出所有站点
POST   /api/mac_cms/sites         # 添加站点
PUT    /api/mac_cms/sites/:id     # 更新站点
DELETE /api/mac_cms/sites/:id     # 删除站点
POST   /api/mac_cms/sites/:id/test # 测试站点
```

## 注意事项

- 调用 `/api/skill/parse_link` 和 `/api/skill/save_link` 前需确保已配置夸克 Cookie
- 下载前需确认存储位置，从 `download_dirs` 配置中选择
- 下载大文件是异步任务，需通过轮询 `/api/skill/task/:id` 查看进度
- 电视剧会自动按剧名创建子目录
- 爬虫脚本上传后默认启用，立即可用于搜索
- 爬虫的 providers 字段决定了它在哪些搜索来源下被调用
