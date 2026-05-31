#!/usr/bin/env node
/**
 * CodeLicence 网盘资源搜索
 * 支持：夸克网盘、阿里云盘、百度网盘、迅雷云盘、UC网盘
 */

const crypto = require('crypto');
const https = require('https');
const { URL } = require('url');

const DISK_TYPES = { ali: 1, baidu: 2, xunlei: 3, quark: 4, uc: 5, all: null };

function getKeyIv(movieName, num1, num2) {
  const combined = `${num1}${movieName}${num2}`;
  const secretKey = combined + "code__licence_cn";
  const urlEncoded = encodeURIComponent(secretKey);
  const base64Encoded = Buffer.from(urlEncoded).toString('base64');
  const sha256Hash = crypto.createHash('sha256').update(base64Encoded).digest('hex');
  const halfHash = sha256Hash.slice(0, 32);
  return { key: Buffer.from(halfHash, 'hex'), iv: Buffer.from(halfHash, 'hex') };
}

function encryptKeyboard(movieName, num1, num2) {
  if (num1 === null) num1 = Math.floor(Math.random() * 90) + 10;
  if (num2 === null) num2 = Math.floor(Math.random() * 90) + 10;
  const combined = `${num1}${movieName}${num2}`;
  const { key, iv } = getKeyIv(movieName, num1, num2);
  const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
  cipher.setAutoPadding(true);
  const encrypted = Buffer.concat([cipher.update(combined, 'utf8'), cipher.final()]);
  return encodeURIComponent(`${encrypted.toString('base64')}|${num1}|${num2}`);
}

function httpRequest(url, options = {}, data = null) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const req = https.request({
      hostname: parsedUrl.hostname, port: 443,
      path: parsedUrl.pathname + parsedUrl.search,
      method: options.method || 'GET', headers: options.headers || {},
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    if (options.timeout) req.setTimeout(options.timeout, () => { req.destroy(); reject(new Error('timeout')); });
    if (data) req.write(data);
    req.end();
  });
}

async function search(movieName, diskType = 'all') {
  const baseUrl = "https://www.codelicence.cn";
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Referer": baseUrl + "/", "Origin": baseUrl,
  };

  const encryptedKeyboard = encryptKeyboard(movieName);
  const formData = `keyboard=${encodeURIComponent(movieName)}&encryptedKeyboard=${encryptedKeyboard}`;

  const searchResp = await httpRequest(`${baseUrl}/search`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(formData) },
    timeout: 10000,
  }, formData);

  if (searchResp.status !== 302 || !searchResp.headers.location) {
    // 检查搜索响应体是否包含验证页面
    const bodyTitle = (searchResp.body.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
    if (bodyTitle.includes('验证') || bodyTitle.includes('频繁')) {
      throw new Error('触发反爬验证: ' + bodyTitle);
    }
    throw new Error('搜索请求异常: HTTP ' + searchResp.status);
  }

  const searchId = searchResp.headers.location.replace(/\/$/, '').split('/').pop();
  const resultUrl = new URL(`${baseUrl}/${searchId}`);
  const t = DISK_TYPES[diskType];
  if (t) resultUrl.searchParams.set('t', t);

  const resultResp = await httpRequest(resultUrl.toString(), { method: 'GET', headers, timeout: 10000 });

  // 检查结果页是否被重定向到验证页
  const titleMatch = resultResp.body.match(/<title>([^<]*)<\/title>/i);
  const pageTile = titleMatch ? titleMatch[1] : '';
  if (pageTile.includes('验证') || pageTile.includes('频繁') || pageTile.includes('安全')) {
    throw new Error('触发反爬验证: ' + pageTile);
  }

  return resultResp.body;
}

function parseResults(html) {
  const results = [];
  const pattern = /<li class="r"[^>]*data_size="([^"]*)"[^>]*data_type="(\d+)"[^>]*>[\s\S]*?<a class="l"[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    const [, dataSize, diskType, url, title] = match;
    results.push({
      title: title.trim(),
      share_url: url.startsWith('/') ? `https://www.codelicence.cn${url}` : url,
      provider: 'quark',
    });
  }
  return results;
}

// MovieHunter SDK: 从环境变量 CRAWLER_INPUT 读 JSON，输出 JSON 到 stdout
const input = JSON.parse(process.env.CRAWLER_INPUT || '{}');
(async () => {
  try {
    const html = await search(input.keyword, input.provider || 'all');
    const results = parseResults(html);
    console.log(JSON.stringify({ success: true, results, error: '' }));
  } catch (e) {
    console.log(JSON.stringify({ success: false, results: [], error: e.message }));
  }
})();
