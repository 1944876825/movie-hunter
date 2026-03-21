INSERT OR REPLACE INTO crawlers (id, name, language, script, providers, enabled, description)
VALUES (
  'codelicence',
  'CodeLicence资源站',
  'nodejs',
  '/home/yitong/myitem/movie-hunter/crawlers/codelicence.mjs',
  'quark,ali,baidu,xunlei,uc',
  1,
  '搜索各大网盘影视资源'
);
