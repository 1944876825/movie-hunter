#!/usr/bin/env node

import crypto from 'crypto';
import https from 'https';
import { URL } from 'url';
import * as cheerio from 'cheerio';

// 网盘类型映射
const DISK_TYPES = {
  ali: 1,      // 阿里云盘
  baidu: 2,    // 百度网盘
  xunlei: 3,   // 迅雷云盘
  quark: 4,    // 夸克网盘
  uc: 5,       // UC网盘
  all: null,   // 全部
};

const DISK_NAMES = {
  1: "阿里云盘",
  2: "百度网盘",
  3: "迅雷云盘",
  4: "夸克网盘",
  5: "UC网盘",
};

/**
 * 生成 AES 的 key 和 iv
 */
function getKeyIv(movieName, num1, num2) {
  const combined = `${num1}${movieName}${num2}`;
  const secretKey = combined + "code__licence_cn";

  // URL 编码
  const urlEncoded = encodeURIComponent(secretKey);

  // Base64 编码
  const base64Encoded = Buffer.from(urlEncoded).toString('base64');

  // SHA256 加密 (hex)
  const sha256Hash = crypto.createHash('sha256').update(base64Encoded).digest('hex');

  // 取前32字符
  const halfHash = sha256Hash.slice(0, 32);
  const key = Buffer.from(halfHash, 'hex');
  const iv = Buffer.from(halfHash, 'hex');

  return { key, iv };
}

/**
 * 加密生成 encryptedKeyboard 参数
 */
function encryptKeyboard(movieName, num1 = null, num2 = null) {
  if (num1 === null) num1 = Math.floor(Math.random() * 90) + 10;
  if (num2 === null) num2 = Math.floor(Math.random() * 90) + 10;

  const combined = `${num1}${movieName}${num2}`;

  // 获取 key 和 iv
  const { key, iv } = getKeyIv(movieName, num1, num2);

  // AES-CBC 加密
  const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
  cipher.setAutoPadding(true);
  const encrypted = Buffer.concat([cipher.update(combined, 'utf8'), cipher.final()]);
  const encryptedB64 = encrypted.toString('base64');

  // 拼接 |数字1|数字2
  const result = `${encryptedB64}|${num1}|${num2}`;

  // URL 编码
  return encodeURIComponent(result);
}

/**
 * 发送 HTTPS 请求
 */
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

    // 不自动跟随重定向
    const req = https.request(reqOptions, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: body,
        });
      });
    });

    req.on('error', reject);

    if (options.timeout) {
      req.setTimeout(options.timeout, () => {
        req.destroy();
        reject(new Error('Request timeout'));
      });
    }

    if (data) {
      req.write(data);
    }
    req.end();
  });
}

/**
 * 搜索结果类
 */
class SearchResult {
  constructor(title, url, size, sharer, date, diskType, isHot = false) {
    this.title = title;
    this.url = url;
    this.size = size;
    this.sharer = sharer;
    this.date = date;
    this.diskType = diskType;
    this.isHot = isHot;
  }

  get diskTypeName() {
    return DISK_NAMES[this.diskType] || "未知";
  }

  toJSON() {
    return {
      title: this.title,
      url: this.url,
      size: this.size,
      sharer: this.sharer,
      date: this.date,
      diskType: this.diskType,
      diskTypeName: this.diskTypeName,
      isHot: this.isHot,
    };
  }
}

/**
 * 电影搜索器
 */
class MovieSearcher {
  constructor(cookies = null) {
    this.baseUrl = "https://www.codelicence.cn";
    this.headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      "Referer": this.baseUrl + "/",
      "Origin": this.baseUrl,
    };
    if (cookies) {
      this.headers["Cookie"] = cookies;
    }
    this.searchId = null;
  }

  /**
   * 搜索电影
   */
  async search(movieName, diskType = "all") {
    const url = `${this.baseUrl}/search`;
    const encryptedKeyboard = encryptKeyboard(movieName);

    const formData = `keyboard=${encodeURIComponent(movieName)}&encryptedKeyboard=${encryptedKeyboard}`;

    const response = await httpRequest(url, {
      method: 'POST',
      headers: {
        ...this.headers,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(formData),
      },
      timeout: 10000,
    }, formData);

    if (response.status === 302 || response.headers.location) {
      const location = response.headers.location;
      // 提取搜索 ID
      this.searchId = location.replace(/\/$/, '').split('/').pop();

      // 添加网盘类型参数
      const t = DISK_TYPES[diskType];
      let finalUrl = location;
      if (t) {
        finalUrl = `${location}?t=${t}`;
      }

      // 请求最终页面
      return await this.getPage(1, diskType);
    } else if (response.body.includes('操作频繁验证')) {
      throw new Error('触发验证，请稍后再试');
    } else {
      throw new Error(`未预期的响应: ${response.body.slice(0, 200)}`);
    }
  }

  /**
   * 获取指定页的搜索结果
   */
  async getPage(page = 1, diskType = "all") {
    if (!this.searchId) {
      throw new Error('请先调用 search 方法');
    }

    const url = new URL(`${this.baseUrl}/${this.searchId}`);
    const t = DISK_TYPES[diskType];
    if (t) {
      url.searchParams.set('t', t);
    }
    if (page > 1) {
      url.searchParams.set('p', page);
    }

    const response = await httpRequest(url.toString(), {
      method: 'GET',
      headers: this.headers,
      timeout: 10000,
    });

    return response.body;
  }

  /**
   * 解析 HTML，提取搜索结果
   */
  parseResults(html) {
    if (!html) return [];

    const $ = cheerio.load(html);
    const listDiv = $('.list');

    if (!listDiv.length) {
      console.error('未找到结果列表');
      return [];
    }

    const results = [];
    listDiv.find('ul').each((_, ul) => {
      const li = $(ul).find('li.r');
      if (!li.length) return;

      const aTag = li.find('a.l');
      if (!aTag.length) return;

      const title = aTag.text().trim();
      let href = aTag.attr('href') || '';
      const resultUrl = href.startsWith('/') ? `${this.baseUrl}${href}` : href;

      // 获取 data_size 属性: " | 大小 | 分享者 | 日期"
      const dataSize = li.attr('data_size') || '';
      const parts = dataSize.split(' | ');
      const size = parts[0]?.trim() || '';
      const sharer = parts[1]?.trim() || '';
      const date = parts[2]?.trim() || '';

      // 获取网盘类型
      const diskType = parseInt(li.attr('data_type') || '0', 10);

      // 检查是否热门
      const isHot = li.find('span.badge-secondary').length > 0;

      results.push(new SearchResult(title, resultUrl, size, sharer, date, diskType, isHot));
    });

    return results;
  }

  /**
   * 搜索并解析结果（便捷方法）
   */
  async searchAndParse(movieName, diskType = "all", page = 1) {
    let html;
    if (page === 1) {
      html = await this.search(movieName, diskType);
    } else {
      html = await this.getPage(page, diskType);
    }
    return this.parseResults(html);
  }
}

/**
 * 格式化输出结果
 */
function formatResults(results) {
  if (results.length === 0) {
    return "未找到结果";
  }

  let output = `找到 ${results.length} 条结果:\n`;
  output += "-".repeat(80) + "\n";

  results.forEach((r, i) => {
    const hotMark = r.isHot ? " [热门]" : "";
    output += `${i + 1}. ${r.title}${hotMark}\n`;
    output += `   类型: ${r.diskTypeName} | 分享者: ${r.sharer} | 日期: ${r.date}\n`;
    output += `   链接: ${r.url}\n\n`;
  });

  return output;
}

// CLI 入口
async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === '-h' || args[0] === '--help') {
    console.log(`
用法: node movie_search.js <电影名> [网盘类型] [页码]

参数:
  电影名    - 要搜索的电影或资源名称
  网盘类型  - 可选: ali(阿里), baidu(百度), xunlei(迅雷), quark(夸克), uc(UC), all(全部，默认)
  页码      - 页码，默认 1

环境变量:
  MOVIE_SEARCH_COOKIES - 可选，设置 cookies 以避免验证

示例:
  node movie_search.js 逐玉
  node movie_search.js 逐玉 quark
  node movie_search.js 逐玉 quark 2
`);
    process.exit(0);
  }

  const movieName = args[0];
  const diskType = args[1] || 'all';
  const page = parseInt(args[2] || '1', 10);

  const cookies = process.env.MOVIE_SEARCH_COOKIES || '';
  const searcher = new MovieSearcher(cookies);

  try {
    console.log(`搜索: ${movieName}, 网盘: ${diskType}, 页码: ${page}`);
    const results = await searcher.searchAndParse(movieName, diskType, page);
    console.log(formatResults(results));

    // 同时输出 JSON 格式（便于程序解析）
    console.log('\n--- JSON ---');
    console.log(JSON.stringify(results.map(r => r.toJSON()), null, 2));
  } catch (error) {
    console.error('搜索失败:', error.message);
    process.exit(1);
  }
}

main();

// 导出供模块使用
export { MovieSearcher, SearchResult, encryptKeyboard, DISK_TYPES, DISK_NAMES };
