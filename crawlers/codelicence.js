#!/usr/bin/env node
/**
 * CodeLicence 网盘资源搜索
 * 支持：阿里云盘、百度网盘、迅雷云盘、夸克网盘、UC网盘
 */

const crypto = require('crypto');
const https = require('https');
const { URL } = require('url');

const DISK_TYPES = {
  ali: 1,
  baidu: 2,
  xunlei: 3,
  quark: 4,
  uc: 5,
  all: null,
};

const DISK_NAMES = {
  1: "阿里云盘",
  2: "百度网盘",
  3: "迅雷云盘",
  4: "夸克网盘",
  5: "UC网盘",
};

function getKeyIv(movieName, num1, num2) {
  const combined = `${num1}${movieName}${num2}`;
  const secretKey = combined + "code__licence_cn";
  const urlEncoded = encodeURIComponent(secretKey);
  const base64Encoded = Buffer.from(urlEncoded).toString('base64');
  const sha256Hash = crypto.createHash('sha256').update(base64Encoded).digest('hex');
  const halfHash = sha256Hash.slice(0, 32);
  return {
    key: Buffer.from(halfHash, 'hex'),
    iv: Buffer.from(halfHash, 'hex')
  };
}

function encryptKeyboard(movieName, num1 = null, num2 = null) {
  if (num1 === null) num1 = Math.floor(Math.random() * 90) + 10;
  if (num2 === null) num2 = Math.floor(Math.random() * 90) + 10;

  const combined = `${num1}${movieName}${num2}`;
  const { key, iv } = getKeyIv(movieName, num1, num2);

  const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
  cipher.setAutoPadding(true);
  const encrypted = Buffer.concat([cipher.update(combined, 'utf8'), cipher.final()]);
  const encryptedB64 = encrypted.toString('base64');

  return encodeURIComponent(`${encryptedB64}|${num1}|${num2}`);
}

function httpRequest(url, options = {}, data = null) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const reqOptions = {
      hostname: parsedUrl.hostname,
      port: 443,
      path: parsedUrl.pathname + parsedUrl.search,
      method: options.method || 'GET',
      headers: options.headers || {},
    };

    const req = https.request(reqOptions, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });

    req.on('error', reject);
    if (options.timeout) req.setTimeout(options.timeout, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    if (data) req.write(data);
    req.end();
  });
}

async function search(movieName, diskType = 'all', page = 1, cookies = '') {
  const baseUrl = "https://www.codelicence.cn";
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Referer": baseUrl + "/",
    "Origin": baseUrl,
  };
  if (cookies) headers["Cookie"] = cookies;

  // 搜索
  const encryptedKeyboard = encryptKeyboard(movieName);
  const formData = `keyboard=${encodeURIComponent(movieName)}&encryptedKeyboard=${encryptedKeyboard}`;

  const searchResp = await httpRequest(`${baseUrl}/search`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(formData) },
    timeout: 10000,
  }, formData);

  if (searchResp.status !== 302 || !searchResp.headers.location) {
    throw new Error('搜索失败或触发验证');
  }

  const searchId = searchResp.headers.location.replace(/\/$/, '').split('/').pop();

  // 获取结果页
  const resultUrl = new URL(`${baseUrl}/${searchId}`);
  const t = DISK_TYPES[diskType];
  if (t) resultUrl.searchParams.set('t', t);
  if (page > 1) resultUrl.searchParams.set('p', page);

  const resultResp = await httpRequest(resultUrl.toString(), { method: 'GET', headers, timeout: 10000 });

  // 解析结果（简化版，返回原始HTML让调用方解析）
  return resultResp.body;
}

function parseResults(html) {
  const results = [];
  // 使用正则解析（不依赖 cheerio）
  const pattern = /<li class="r"[^>]*data_size="([^"]*)"[^>]*data_type="(\d+)"[^>]*>[\s\S]*?<a class="l"[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g;

  let match;
  while ((match = pattern.exec(html)) !== null) {
    const [, dataSize, diskType, url, title] = match;
    const parts = dataSize.split(' | ');
    
    results.push({
      title: title.trim(),
      share_url: url.startsWith('/') ? `https://www.codelicence.cn${url}` : url,
      size: parts[0]?.trim() || '',
      sharer: parts[1]?.trim() || '',
      date: parts[2]?.trim() || '',
      provider: 'quark', // CodeLicence 主打夸克
      quality: '',
      extract_code: '',
    });
  }

  return results;
}

// MovieHunter SDK 接口
async function main() {
  const readline = require('readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  let inputData = '';
  rl.on('line', (line) => inputData += line);
  rl.on('close', async () => {
    const input = JSON.parse(inputData);
    let output;

    try {
      if (input.action === 'meta') {
        output = {
          success: true,
          name: "CodeLicence资源搜索",
          providers: ["quark", "ali", "baidu", "xunlei", "uc"],
          description: "搜索各大网盘影视资源"
        };
      } else if (input.action === 'search') {
        const html = await search(input.keyword, input.provider || 'all', input.page || 1);
        const results = parseResults(html);
        output = { success: true, results, error: '' };
      } else {
        output = { success: false, results: [], error: `Unknown action: ${input.action}` };
      }
    } catch (e) {
      output = { success: false, results: [], error: e.message };
    }

    console.log(JSON.stringify(output));
  });
}

if (require.main === module) main();
