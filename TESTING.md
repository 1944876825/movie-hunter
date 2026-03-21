# 测试 MovieHunter

## 当前状态
✅ 服务运行中：http://localhost:8088

## 1. 测试搜索功能

### 方法 1：通过 API
```bash
curl -X POST http://localhost:8088/api/skill/search \
  -H "Content-Type: application/json" \
  -d '{"keyword":"沙丘2","provider":"quark"}'
```

### 方法 2：通过爬虫脚本
```bash
cd ~/myitem/movie-hunter/crawlers

# 测试 CodeLicence 爬虫
echo '{"action":"meta"}' | node codelicence.js

# 搜索电影
echo '{"action":"search","keyword":"沙丘2","provider":"quark"}' | node codelicence.js
```

## 2. 测试夸克分享链接解析

### 2.1 配置 Cookie
```bash
# 通过 API 配置
curl -X PUT http://localhost:8088/api/config \
  -H "Content-Type: application/json" \
  -d '{"quark_cookie":"你的夸克Cookie"}'
```

### 2.2 解析分享链接
```bash
curl -X POST http://localhost:8088/api/skill/parse_link \
  -H "Content-Type: application/json" \
  -d '{"share_url":"https://pan.quark.cn/s/xxx","extract_code":"1234"}'
```

## 3. 获取夸克 Cookie

1. 登录 https://pan.quark.cn
2. F12 打开开发者工具
3. Network 标签，刷新页面
4. 找任意请求，查看 Request Headers 中的 Cookie
5. 复制完整 Cookie 字符串

## 4. 完整测试流程

```bash
# 1. 检查服务状态
curl http://localhost:8088/api/config

# 2. 搜索电影
curl -X POST http://localhost:8088/api/skill/search \
  -H "Content-Type: application/json" \
  -d '{"keyword":"沙丘2"}'

# 3. 解析分享链接
curl -X POST http://localhost:8088/api/skill/parse_link \
  -H "Content-Type: application/json" \
  -d '{"share_url":"夸克分享链接"}'

# 4. 查看任务
curl http://localhost:8088/api/tasks
```

## 5. Web UI 测试

访问 http://localhost:8088

1. 配置夸克 Cookie
2. 点击搜索测试
3. 查看任务列表

## 6. 集成测试

### CodeLicence 爬虫
```bash
cd ~/myitem/movie-hunter/crawlers

# 元信息
echo '{"action":"meta"}' | node codelicence.js

# 搜索
echo '{"action":"search","keyword":"沙丘2"}' | node codelicence.js
```

### Python 示例爬虫
```bash
cd ~/myitem/movie-hunter/crawlers

# 元信息
echo '{"action":"meta"}' | python3 example.py

# 搜索
echo '{"action":"search","keyword":"沙丘2"}' | python3 example.py
```

## 7. 调试

```bash
# 查看服务日志
tail -f /tmp/movie-hunter.log

# 查看数据库
sqlite3 data/movie-hunter.db
sqlite> SELECT * FROM config;
sqlite> SELECT * FROM tasks;
sqlite> .quit
```

## 预期结果

✅ 搜索返回结果列表
✅ 解析返回文件列表
✅ 任务创建成功
✅ Web UI 正常显示
