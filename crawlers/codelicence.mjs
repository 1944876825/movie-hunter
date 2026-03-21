#!/usr/bin/env node
/**
 * MovieHunter 爬虫包装器
 * 包装 CodeLicence 搜索源
 */

import crypto from 'crypto';
import https from 'https';
import { URL } from 'url';
import * as cheerio from 'cheerio';

const DISK_TYPES = {
  ali: 1, baidu: 2, xunlei: 3, quark: 4, uc: 5, all: null,
};

const DISK_NAMES = {
  1: "阿里云盘", 2: "百度网盘", 3: "迅雷云盘", 4: "夸克网盘", 5: "UC网盘",
};

function getKeyIv(movieName, num1, num2) {
  const combined = `${num1}${movieName}${num2}`;
  const secretKey = combined + "code__licence_cn";
  const urlEncoded = encodeURIComponent(secretKey);
  const base64Encoded = Buffer.from(urlEncoded).toString('base64');
  const sha256Hash = crypto.createHash('sha256').update(base64Encoded).digest('hex');
  const halfHash = sha256Hash.slice(0, 32);
  return { key: Buffer.from(halfHash, 'hex'), iv: Buffer.from(halfHash, 'hex') };
}

function encryptKeyboard(movieName, num1 = null, num2 = null) {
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
    const reqOptions = {
      hostname: parsedUrl.hostname, port: 443,
      path: parsedUrl.pathname + parsedUrl.search,
      method: options.method || 'GET', headers: options.headers || {},
    };
    const req = https.request(reqOptions, (res) => {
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
    "Accept-Language": "zh-CN,zh;q=0.9", "Referer": baseUrl + "/", "Origin": baseUrl,
  };

  const encryptedKeyboard = encryptKeyboard(movieName);
  const formData = `keyboard=${encodeURIComponent(movieName)}&encryptedKeyboard=${encryptedKeyboard}`;
  
  const searchResp = await httpRequest(`${baseUrl}/search`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(formData) },
    timeout: 15000,
  }, formData);

  if (searchResp.status !== 302 || !searchResp.headers.location) {
    throw new Error('搜索失败或触发验证');
  }

  const searchId = searchResp.headers.location.replace(/\/$/, '').split('/').pop();
  const resultUrl = new URL(`${baseUrl}/${searchId}`);
  const t = DISK_TYPES[diskType];
  if (t) resultUrl.searchParams.set('t', t);

  const resultResp = await httpRequest(resultUrl.toString(), { method: 'GET', headers, timeout: 15000 });
  return resultResp.body;
}

function parseResults(html) {
  const results = [];
  const $ = cheerio.load(html);
  
  $('.list ul').each((_, ul) => {
    const li = $(ul).find('li.r');
    if (!li.length) return;
    
    const aTag = li.find('a.l');
    if (!aTag.length) return;
    
    const title = aTag.text().trim();
    const href = aTag.attr('href') || '';
    const resultUrl = href.startsWith('/') ? `https://www.codelicence.cn${href}` : href;
    
    const dataSize = li.attr('data_size') || '';
    const parts = dataSize.split(' | ');
    const diskType = parseInt(li.attr('data_type') || '0', 10);
    
    results.push({
      title,
      share_url: resultUrl,
      size: parts[0]?.trim() || '',
      sharer: parts[1]?.trim() || '',
      date: parts[2]?.trim() || '',
      provider: 'quark',
      quality: '',
      extract_code: '',
    });
  });
  
  return results;
}

// MovieHunter SDK 入口
async function main() {
  const { createInterface } = await import('readline');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  
  let inputData = '';
  rl.on('line', (line) => inputData += line);
  rl.on('close', async () => {
    const input = JSON.parse(inputData);
    let output;
    
    try {
      if (input.action === 'meta') {
        output = {
          success: true,
          name: "CodeLicence资源站",
          providers: ["quark", "ali", "baidu", "xunlei", "uc"],
          description: "搜索各大网盘影视资源（阿里/百度/迅雷/夸克/UC）"
        };
      } else if (input.action === 'search') {
        const html = await search(input.keyword, input.provider || 'all');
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

main();
