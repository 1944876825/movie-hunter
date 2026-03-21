#!/bin/bash
# MovieHunter API 测试脚本

BASE_URL="http://localhost:8088"

echo "🎬 MovieHunter API 测试"
echo "========================"

# 1. 获取配置
echo -e "\n1️⃣  获取配置"
curl -s $BASE_URL/api/config | jq . 2>/dev/null || echo "需要安装 jq"

# 2. 更新配置
echo -e "\n2️⃣  更新配置（夸克 Cookie）"
curl -s -X PUT $BASE_URL/api/config \
  -H "Content-Type: application/json" \
  -d '{"quark_cookie":"test_cookie_value"}' | jq .

# 3. 验证配置已保存
echo -e "\n3️⃣  验证配置已保存"
curl -s $BASE_URL/api/config | jq .

# 4. 搜索（需要实际的夸克 Cookie）
echo -e "\n4️⃣  搜索测试（需要配置真实 Cookie）"
curl -s -X POST $BASE_URL/api/skill/search \
  -H "Content-Type: application/json" \
  -d '{"keyword":"沙丘2"}' | jq .

# 5. 解析分享链接（需要配置真实 Cookie）
echo -e "\n5️⃣  解析分享链接测试"
curl -s -X POST $BASE_URL/api/skill/parse_link \
  -H "Content-Type: application/json" \
  -d '{"share_url":"https://pan.quark.cn/s/test123"}' | jq .

# 6. 查看任务列表
echo -e "\n6️⃣  查看任务列表"
curl -s $BASE_URL/api/tasks | jq .

echo -e "\n✅ 测试完成"
echo "==================================="
echo "提示："
echo "1. 在 Web UI (http://localhost:8088) 配置真实的夸克 Cookie"
echo "2. 使用 POST /api/skill/search 搜索影片"
echo "3. 使用 POST /api/skill/parse_link 解析分享链接"
echo "4. 使用 POST /api/skill/save_link 转存下载"
