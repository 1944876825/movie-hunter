import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../api';
import { useToast } from '../context/ToastContext';
import { formatSize } from '../utils';
import Modal from '../components/Modal';
import { Loading } from '../utils';

const PROVIDER_MAP = { quark: '夸克', ali: '阿里云盘', baidu: '百度网盘', bt: 'BT', magnet: '磁力' };

export default function Search() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const initKeyword = searchParams.get('keyword') || '';

  const [keyword, setKeyword] = useState(initKeyword);
  const [loading, setLoading] = useState(false);
  const [providerMap, setProviderMap] = useState({ ...PROVIDER_MAP });
  const [selectedProviders, setSelectedProviders] = useState([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const [sourceResults, setSourceResults] = useState({});
  const [activeSource, setActiveSource] = useState(null);

  // 爬虫文件详情弹窗
  const [detailFiles, setDetailFiles] = useState([]);
  const [showDetail, setShowDetail] = useState(false);

  // CMS 播放弹窗
  const [showPlayer, setShowPlayer] = useState(false);
  const [playerData, setPlayerData] = useState(null);

  // 下载弹窗
  const [downloadItem, setDownloadItem] = useState(null);

  const sources = Object.entries(sourceResults);
  const currentSource = activeSource ? sourceResults[activeSource] : null;
  const displayItems = currentSource
    ? currentSource.items
    : sources.flatMap(([, g]) => g.items);

  useEffect(() => {
    (async () => {
      try {
        const cdata = await api('GET', '/api/crawlers');
        const crawlers = cdata.crawlers || cdata.data || cdata || [];
        const newMap = { ...PROVIDER_MAP };
        crawlers.forEach(c => {
          const ps = typeof c.providers === 'string' ? c.providers.split(',') : (c.providers || []);
          ps.forEach(p => { p = p.trim(); if (!newMap[p]) newMap[p] = p; });
        });
        setProviderMap(newMap);
      } catch (e) {}
    })();
  }, []);

  useEffect(() => { if (initKeyword) doSearch(initKeyword); }, []);

  useEffect(() => {
    function handleClick(e) { if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setDropdownOpen(false); }
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  const doSearch = useCallback(async (kw) => {
    const k = kw || keyword.trim();
    if (!k) return;
    setKeyword(k);
    setLoading(true);
    setActiveSource(null);
    setSourceResults({});

    const grouped = {};
    const promises = [];

    // 爬虫搜索
    const body = { keyword: k };
    if (selectedProviders.length > 0) body.provider = selectedProviders.join(',');
    promises.push(
      api('POST', '/api/skill/search', body)
        .then(data => {
          if (data.error) toast(data.error, 'error');
          (data.results || []).forEach(r => {
            const src = r.source || '爬虫';
            if (!grouped[src]) grouped[src] = { name: src, type: 'crawler', items: [] };
            grouped[src].items.push(r);
          });
        })
        .catch(e => {
          let msg = e.message || '搜索失败';
          try { const j = JSON.parse(msg); if (j.error) msg = j.error; } catch {}
          toast('爬虫搜索: ' + msg, 'error');
        })
    );

    // CMS 搜索
    promises.push(
      api('POST', '/api/mac_cms/search', { keyword: k })
        .then(data => {
          (data.results || []).forEach(g => {
            if (g.error) { toast('CMS ' + (g.site?.name || '') + ': ' + g.error, 'error'); return; }
            const src = g.site?.name || 'CMS';
            if (!grouped[src]) grouped[src] = { name: src, type: 'cms', siteId: g.site?.id, items: [] };
            (g.items || []).forEach(item => {
              grouped[src].items.push({
                ...item,
                title: item.vod_name,
                source: src,
                type: item.type_name || '',
                size: item.vod_remarks || '',
                quality: item.vod_year || '',
                _cms: true,
                _vod_id: item.vod_id,
                _site_id: g.site?.id,
                _vod_pic: item.vod_pic,
                _vod_actor: item.vod_actor,
                _vod_director: item.vod_director,
                _vod_area: item.vod_area,
                _vod_year: item.vod_year,
              });
            });
          });
        })
        .catch(() => {})
    );

    await Promise.allSettled(promises);
    setSourceResults(grouped);
    setLoading(false);
  }, [keyword, selectedProviders, toast]);

  async function viewDetail(r) {
    if (r._cms) {
      try {
        const data = await api('POST', '/api/mac_cms/play', { site_id: r._site_id, vod_id: r._vod_id });
        setPlayerData({
          title: r.title,
          pic: r._vod_pic,
          remarks: data.vod_remarks,
          typeName: data.type_name,
          year: data.vod_year,
          actor: data.vod_actor,
          playSources: data.play_sources || [],
          siteId: r._site_id,
        });
        setShowPlayer(true);
      } catch (e) {
        toast('获取播放信息失败: ' + e.message, 'error');
      }
      return;
    }
    try {
      const body = {};
      if (r.id) body.search_id = r.id;
      if (r.share_url) body.share_url = r.share_url;
      if (r.extract_code) body.extract_code = r.extract_code;
      if (!r.id && !r.share_url) { toast('缺少必要参数', 'error'); return; }
      const data = await api('POST', '/api/skill/detail', body);
      setDetailFiles(data.files || []);
      setShowDetail(true);
    } catch (e) {
      toast('获取详情失败: ' + e.message, 'error');
    }
  }

  function handleCmsDownload(ep) {
    setDownloadItem({
      type: 'm3u8',
      url: ep.url,
      name: ep.name,
      mediaName: playerData?.title || '',
    });
  }

  async function handleDownloadConfirm(localDir, subDir) {
    if (!downloadItem) return;
    try {
      const body = { url: downloadItem.url, local_dir: localDir, sub_dir: subDir, media_name: downloadItem.mediaName, episode_name: downloadItem.name };
      const data = await api('POST', '/api/m3u8/download', body);
      toast('下载任务已创建: ' + (data.task_id || ''), 'success');
      setDownloadItem(null);
      navigate('/tasks');
    } catch (e) {
      toast('创建下载失败: ' + e.message, 'error');
    }
  }

  async function quickSave(r) {
    if (r._cms) return;
    try {
      const body = {};
      if (r.id) body.search_id = r.id;
      if (r.share_url) body.share_url = r.share_url;
      if (r.extract_code) body.extract_code = r.extract_code;
      if (r.title) body.media_name = r.title;
      const data = await api('POST', '/api/skill/save', body);
      toast('任务已创建: ' + (data.task_id || ''), 'success');
      navigate('/tasks');
    } catch (e) {
      toast('转存失败: ' + e.message, 'error');
    }
  }

  function toggleProvider(v) {
    if (v === '') { setSelectedProviders([]); }
    else { setSelectedProviders(prev => { const i = prev.indexOf(v); return i >= 0 ? prev.filter(p => p !== v) : [...prev, v]; }); }
  }

  const providerLabel = selectedProviders.length === 0 ? '全部来源' : selectedProviders.map(p => providerMap[p] || p).join(', ');
  const totalResults = sources.reduce((s, [, g]) => s + g.items.length, 0);

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-6">搜索资源</h1>
      <div className="flex gap-3 mb-6">
        <div className="relative flex-1">
          <input type="text" className="input-dark w-full pl-10 pr-4 py-3 rounded-xl text-sm" placeholder="输入影片名称、关键词..."
            value={keyword} onChange={e => setKeyword(e.target.value)} onKeyDown={e => e.key === 'Enter' && doSearch()} />
          <svg className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
        </div>
        <div className="relative min-w-[120px]" ref={dropdownRef}>
          <button className="input-dark px-4 py-3 rounded-xl text-sm w-full text-left flex items-center justify-between gap-2"
            onClick={e => { e.stopPropagation(); setDropdownOpen(!dropdownOpen); }}>
            <span className="truncate">{providerLabel}</span>
            <svg className="w-4 h-4 text-gray-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/></svg>
          </button>
          {dropdownOpen && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-dark-600 border border-dark-500 rounded-xl shadow-xl z-50 py-1 max-h-60 overflow-auto">
              <div className={`px-3 py-1.5 text-xs cursor-pointer hover:bg-dark-500 rounded-lg mx-1 mt-1 ${selectedProviders.length === 0 ? 'text-accent' : 'text-gray-500'}`}
                onClick={() => toggleProvider('')}>全部来源</div>
              {Object.entries(providerMap).map(([k, v]) => (
                <div key={k} className={`px-3 py-1.5 text-xs cursor-pointer hover:bg-dark-500 rounded-lg mx-1 flex items-center gap-2 ${selectedProviders.includes(k) ? 'text-accent' : 'text-gray-300'}`}
                  onClick={() => toggleProvider(k)}>
                  <span>{selectedProviders.includes(k) ? '☑' : '☐'}</span><span>{v}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <button className="btn-primary px-6 py-3 rounded-xl text-sm text-white font-medium whitespace-nowrap" onClick={() => doSearch()}>搜索</button>
      </div>

      {sources.length > 0 && (
        <div className="flex gap-1 mb-4 bg-dark-700 p-1 rounded-xl w-fit">
          <button className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-all ${!activeSource ? 'bg-dark-500 text-white' : 'text-gray-500 hover:text-gray-300'}`}
            onClick={() => setActiveSource(null)}>全部 <span className="ml-1 opacity-60">{totalResults}</span></button>
          {sources.map(([key, g]) => (
            <button key={key} className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-all ${activeSource === key ? 'bg-dark-500 text-white' : 'text-gray-500 hover:text-gray-300'}`}
              onClick={() => setActiveSource(key)}>{g.name} <span className="ml-1 opacity-60">{g.items.length}</span></button>
          ))}
        </div>
      )}

      <div>
        {loading ? <Loading /> : displayItems.length > 0 ? displayItems.map((r, i) => (
          <div key={i} className="card p-5 mb-3">
            <div className="flex items-start gap-4">
              {r._vod_pic && (
                <img src={r._vod_pic} alt="" className="w-20 h-28 object-cover rounded-lg shrink-0 bg-dark-700" loading="lazy"
                  onError={e => { e.target.style.display = 'none'; }} />
              )}
              <div className="flex-1 min-w-0">
                <h3 className="text-white font-medium truncate">{r.title || '未知标题'}</h3>
                <div className="flex flex-wrap gap-2 mt-2">
                  {r.source && <span className={`badge ${r._cms ? 'bg-cyan-500/20 text-cyan-400' : 'bg-blue-500/20 text-blue-400'}`}>{r.source}</span>}
                  {r._cms && r.type_name && <span className="badge bg-purple-500/20 text-purple-400">{r.type_name}</span>}
                  {!r._cms && r.provider && <span className="badge bg-purple-500/20 text-purple-400">{r.provider}</span>}
                  {r._cms && r.vod_year && <span className="badge bg-orange-500/20 text-orange-400">{r.vod_year}</span>}
                  {!r._cms && r.quality && <span className="badge bg-orange-500/20 text-orange-400">{r.quality}</span>}
                  {r._cms && r.vod_remarks && <span className="badge bg-green-500/20 text-green-400">{r.vod_remarks}</span>}
                  {!r._cms && r.size && <span className="badge bg-green-500/20 text-green-400">{r.size}</span>}
                </div>
                {r._cms && r.vod_actor && <div className="text-xs text-gray-500 mt-2">演员: {r.vod_actor}</div>}
                {!r._cms && r.extract_code && <div className="text-xs text-gray-500 mt-2">提取码: <span className="text-yellow-400 font-mono">{r.extract_code}</span></div>}
              </div>
              <div className="flex gap-2 shrink-0">
                <button className="btn-secondary px-3 py-2 rounded-lg text-xs text-gray-300" onClick={() => viewDetail(r)}>
                  {r._cms ? '播放' : '详情'}
                </button>
                {!r._cms && (
                  <button className="btn-primary px-3 py-2 rounded-lg text-xs text-white" onClick={() => quickSave(r)}>转存</button>
                )}
              </div>
            </div>
          </div>
        )) : !loading ? (
          <div className="text-center py-20 text-gray-500">
            <svg className="w-16 h-16 mx-auto mb-4 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
            <p className="text-sm">输入关键词开始搜索影视资源</p>
          </div>
        ) : null}
      </div>

      {/* 爬虫文件详情弹窗 */}
      {showDetail && (
        <Modal title="文件详情" onClose={() => setShowDetail(false)}>
          {detailFiles.length > 0 ? (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {detailFiles.map((f, i) => (
                <div key={i} className="flex items-center justify-between py-2 px-3 rounded-lg bg-dark-800">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-white truncate">{f.file_name || f.name || '-'}</div>
                    <div className="text-xs text-gray-500">{f.category ? f.category + ' · ' : ''}{formatSize(f.size)}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center text-gray-500 py-8 text-sm">无文件信息</div>
          )}
        </Modal>
      )}

      {/* CMS 播放选集弹窗 */}
      {showPlayer && playerData && (
        <div className="fixed inset-0 z-50" onClick={() => setShowPlayer(false)}>
          <div className="absolute inset-0 bg-black/70" />
          <div className="relative flex items-center justify-center p-4 min-h-full pointer-events-none">
            <div className="bg-dark-600 rounded-2xl w-full max-w-3xl max-h-[85vh] overflow-hidden pointer-events-auto">
            {/* 头部：封面+信息 */}
            <div className="flex gap-4 p-5 border-b border-dark-500">
              {playerData.pic && (
                <img src={playerData.pic} alt="" className="w-28 h-40 object-cover rounded-lg shrink-0 bg-dark-700" />
              )}
              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-bold text-white mb-1">{playerData.title}</h2>
                <div className="flex flex-wrap gap-2 mb-2">
                  {playerData.typeName && <span className="badge bg-purple-500/20 text-purple-400">{playerData.typeName}</span>}
                  {playerData.year && <span className="badge bg-orange-500/20 text-orange-400">{playerData.year}</span>}
                  {playerData.remarks && <span className="badge bg-green-500/20 text-green-400">{playerData.remarks}</span>}
                </div>
                {playerData.actor && <div className="text-xs text-gray-400 line-clamp-2">演员: {playerData.actor}</div>}
              </div>
            </div>
            {/* 播放源+选集 */}
            <div className="p-5 overflow-y-auto" style={{ maxHeight: 'calc(85vh - 200px)' }}>
              {playerData.playSources.map((ps, idx) => (
                <div key={idx} className="mb-4">
                  <div className="text-sm font-medium text-gray-300 mb-2">
                    播放源: <span className="text-accent">{ps.source}</span>
                    <span className="text-xs text-gray-500 ml-2">{(ps.episodes || []).length} 集</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(ps.episodes || []).map((ep, ei) => (
                      <div key={ei} className="flex items-center gap-1">
                        <button
                          className="px-3 py-1.5 rounded-lg text-xs bg-dark-700 hover:bg-dark-500 text-gray-300 hover:text-white transition-colors"
                          onClick={() => window.open(ep.url, '_blank')}
                        >
                          {ep.name}
                        </button>
                        <button
                          className="p-1.5 rounded-lg text-xs bg-dark-700 hover:bg-blue-500/20 text-gray-500 hover:text-blue-400 transition-colors"
                          title="下载"
                          onClick={() => handleCmsDownload(ep)}
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        </div>
      )}

      {/* m3u8 下载弹窗 */}
      {downloadItem && <M3u8DownloadDialog item={downloadItem} onConfirm={handleDownloadConfirm} onClose={() => setDownloadItem(null)} />}
    </div>
  );
}

function M3u8DownloadDialog({ item, onConfirm, onClose }) {
  const [dirs, setDirs] = useState([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [subDir, setSubDir] = useState(item.mediaName || '');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('GET', '/api/config').then(cfg => {
      const raw = cfg.download_dirs || '[]';
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      setDirs(parsed);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  function handleOk() {
    if (dirs.length === 0) return;
    onConfirm(dirs[selectedIdx]?.path || '', subDir);
  }

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-dark-600 rounded-2xl p-6 w-96 max-w-[90vw] border border-dark-600" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-semibold text-white mb-1">下载: {item.episode_name}</h3>
        <p className="text-xs text-gray-500 mb-4 truncate">🔗 {item.url?.substring(0, 60)}...</p>
        {loading ? <Loading /> : dirs.length > 0 ? (
          <div className="space-y-2 mb-4">
            {dirs.map((d, i) => (
              <label key={i} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all hover:bg-dark-700 ${selectedIdx === i ? 'bg-dark-700 ring-1 ring-accent/50' : ''}`}
                onClick={() => setSelectedIdx(i)}>
                <input type="radio" name="m3u8-dir" checked={selectedIdx === i} readOnly className="accent-blue-500" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-white">{d.name}</div>
                  <div className="text-xs text-gray-500 truncate">{d.path}</div>
                </div>
              </label>
            ))}
          </div>
        ) : (
          <div className="text-center text-gray-500 py-4 text-sm mb-4">未配置存储位置</div>
        )}
        <div className="mb-4">
          <label className="block text-xs text-gray-500 mb-1.5">子目录名</label>
          <input type="text" className="input-dark w-full px-3 py-2 rounded-lg text-sm" value={subDir} onChange={e => setSubDir(e.target.value)} />
        </div>
        <div className="flex gap-2 justify-end">
          <button className="btn-secondary px-4 py-2 rounded-lg text-sm text-gray-300" onClick={onClose}>取消</button>
          <button className="btn-primary px-4 py-2 rounded-lg text-sm text-white" onClick={handleOk}>下载</button>
        </div>
      </div>
    </div>
  );
}
