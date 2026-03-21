# MovieHunter 🎬

飞牛 NAS 影视资源搜刮下载服务

## 功能特性

- 🔍 多源聚合搜索（苹果 CMS + 自定义爬虫）
- ☁️ 夸克网盘自动转存
- 📥 自动下载到 NAS
- 🎯 智能文件名整理
- 🤖 OpenClaw Skill 集成

## 快速开始

### 1. 启动服务

```bash
./movie-hunter
# 或使用后台运行
nohup ./movie-hunter > movie-hunter.log 2>&1 &
```

访问 http://localhost:8088

### 2. 配置夸克网盘

1. 登录夸克网盘网页版
2. F12 打开开发者工具 → Network → 任意请求 → 复制 Cookie
3. 在 Web UI 中粘贴 Cookie 并保存

### 3. 使用方法

#### 方法 1：Web UI
访问 http://localhost:8088，在界面中操作

#### 方法 2：API 调用

**搜索影片**
```bash
curl -X POST http://localhost:8088/api/skill/search \
  -H "Content-Type: application/json" \
  -d '{"keyword":"沙丘2"}'
```

**解析分享链接**
```bash
curl -X POST http://localhost:8088/api/skill/parse_link \
  -H "Content-Type: application/json" \
  -d '{"share_url":"https://pan.quark.cn/s/xxx","extract_code":"1234"}'
```

**转存并下载**
```bash
curl -X POST http://localhost:8088/api/skill/save_link \
  -H "Content-Type: application/json" \
  -d '{
    "share_url":"https://pan.quark.cn/s/xxx",
    "extract_code":"1234",
    "save_dir":"/电影/沙丘2",
    "local_dir":"/media/movies",
    "media_name":"沙丘2",
    "year":"2024",
    "media_type":"movie"
  }'
```

## API 文档

### Skill API（给 OpenClaw 调用）

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/skill/search` | POST | 搜索影视资源 |
| `/api/skill/detail` | POST | 查看搜索结果详情 |
| `/api/skill/save` | POST | 转存并下载搜索结果 |
| `/api/skill/parse_link` | POST | 解析分享链接 |
| `/api/skill/save_link` | POST | 直接转存分享链接 |
| `/api/skill/task/:id` | GET | 查询任务状态 |

### 管理 API

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/config` | GET/PUT | 配置管理 |
| `/api/crawlers` | GET/POST | 爬虫管理 |
| `/api/mac_cms/sites` | GET/POST | 苹果 CMS 站点管理 |
| `/api/tasks` | GET | 任务列表 |

## 自定义爬虫

### Python 示例

```python
#!/usr/bin/env python3
import json
import sys

def meta():
    return {
        "success": True,
        "name": "我的爬虫",
        "providers": ["quark", "ali"],
        "description": "自定义搜索源"
    }

def search(keyword, provider=None, page=1):
    # 实现你的搜索逻辑
    results = []
    return results

def main():
    input_data = json.load(sys.stdin)
    action = input_data.get("action")
    
    if action == "meta":
        output = meta()
    elif action == "search":
        results = search(
            keyword=input_data["keyword"],
            provider=input_data.get("provider"),
            page=input_data.get("page", 1)
        )
        output = {"success": True, "results": results, "error": ""}
    
    print(json.dumps(output, ensure_ascii=False))

if __name__ == "__main__":
    main()
```

### 协议说明

**输入（stdin）**
```json
{
  "action": "search",  // meta | search
  "keyword": "沙丘2",
  "provider": "quark", // 可选，用于过滤
  "page": 1
}
```

**输出（stdout）**
```json
{
  "success": true,
  "results": [
    {
      "title": "沙丘2 (2024) 4K",
      "share_url": "https://pan.quark.cn/s/xxx",
      "extract_code": "1234",
      "quality": "4K",
      "size": "12.5GB",
      "provider": "quark"
    }
  ],
  "error": ""
}
```

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | 8088 | 服务端口 |
| `DATA_DIR` | ./data | 数据目录 |

## 目录结构

```
movie-hunter/
├── movie-hunter      # 可执行文件
├── data/             # 数据库和配置
├── crawlers/         # 爬虫脚本
│   └── example.py    # 示例爬虫
├── web/              # Web UI
├── quark/            # 夸克客户端
├── search/           # 搜索引擎
├── handler/          # API 处理
├── task/             # 任务管理
└── organizer/        # 文件整理
```

## 注意事项

1. **Cookie 有效期**：夸克 Cookie 会过期，需要定期更新
2. **请求频率**：不要频繁请求，避免触发风控
3. **文件权限**：确保 Docker 容器有 NAS 目录的写权限
4. **资源失效**：分享链接可能失效，转存时会报错

## 许可证

MIT

## 反馈

问题反馈：提交 Issue
功能建议：提交 PR
