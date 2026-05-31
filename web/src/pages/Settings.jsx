import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { useToast } from '../context/ToastContext';
import FileBrowser from '../components/FileBrowser';

export default function Settings() {
  const navigate = useNavigate();
  const toast = useToast();
  const [cookie, setCookie] = useState('');
  const [dirFid, setDirFid] = useState('');
  const [dirs, setDirs] = useState([]);
  const [dirName, setDirName] = useState('');
  const [dirPath, setDirPath] = useState('');
  const [validating, setValidating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showBrowser, setShowBrowser] = useState(null);
  const [loaded, setLoaded] = useState(false);

  const dirPathRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const config = await api('GET', '/api/config');
        if (config.quark_cookie) setCookie(config.quark_cookie);
        if (config.quark_save_dir_fid) setDirFid(config.quark_save_dir_fid);
        const d = config.download_dirs;
        setDirs(typeof d === 'string' ? JSON.parse(d || '[]') : (d || []));
      } catch (e) {}
      setLoaded(true);
    })();
  }, []);

  async function saveConfig() {
    setSaving(true);
    try {
      await api('PUT', '/api/config', {
        quark_cookie: cookie.trim(),
        quark_save_dir_fid: dirFid.trim(),
        download_dirs: JSON.stringify(dirs),
      });
      toast('配置已保存', 'success');
    } catch (e) { toast('保存失败: ' + e.message, 'error'); }
    finally { setSaving(false); }
  }

  async function validateCookie() {
    if (!cookie.trim()) { toast('请先填写 Cookie', 'error'); return; }
    setValidating(true);
    try {
      await api('POST', '/api/quark/validate', { cookie: cookie.trim() });
      toast('Cookie 验证成功', 'success');
    } catch (e) { toast('验证失败: ' + e.message, 'error'); }
    finally { setValidating(false); }
  }

  function addDir() {
    if (!dirName.trim() || !dirPath.trim()) { toast('名称和路径都不能为空', 'error'); return; }
    if (dirs.some(d => d.name === dirName.trim())) { toast('名称已存在', 'error'); return; }
    setDirs(prev => [...prev, { name: dirName.trim(), path: dirPath.trim() }]);
    setDirName('');
    setDirPath('');
  }

  function removeDir(idx) {
    setDirs(prev => prev.filter((_, i) => i !== idx));
  }

  function handleBrowseSelect(path) {
    if (showBrowser === 'dir-path') {
      setDirPath(path);
    }
    setShowBrowser(null);
  }

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-6">设置</h1>
      <div className="space-y-6">

        {/* Quick Links */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button onClick={() => navigate('/sources')} className="card p-5 text-left group cursor-pointer">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-500/20 flex items-center justify-center group-hover:bg-blue-500/30 transition-colors">
                <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg>
              </div>
              <div>
                <div className="text-sm font-medium text-white">搜索源管理</div>
                <div className="text-xs text-gray-500">管理爬虫和 CMS 搜索源</div>
              </div>
              <svg className="w-4 h-4 text-gray-600 ml-auto group-hover:text-gray-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/></svg>
            </div>
          </button>
          <button onClick={() => navigate('/deps')} className="card p-5 text-left group cursor-pointer">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-orange-500/20 flex items-center justify-center group-hover:bg-orange-500/30 transition-colors">
                <svg className="w-5 h-5 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4"/></svg>
              </div>
              <div>
                <div className="text-sm font-medium text-white">依赖管理</div>
                <div className="text-xs text-gray-500">管理爬虫运行时依赖</div>
              </div>
              <svg className="w-4 h-4 text-gray-600 ml-auto group-hover:text-gray-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/></svg>
            </div>
          </button>
        </div>

        {/* Quark Config */}
        <div className="card p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-8 h-8 rounded-lg bg-accent/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z"/></svg>
            </div>
            <h2 className="text-lg font-semibold text-white">夸克网盘配置</h2>
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">Cookie</label>
              <textarea className="input-dark w-full px-4 py-2.5 rounded-lg text-sm h-24 font-mono" placeholder="登录 pan.quark.cn 后获取 Cookie"
                value={cookie} onChange={e => setCookie(e.target.value)} />
              <div className="text-xs text-gray-600 mt-1">F12 &rarr; Network &rarr; 任意请求 &rarr; Request Headers &rarr; Cookie</div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">存储目录 FID</label>
              <input type="text" className="input-dark w-full px-4 py-2.5 rounded-lg text-sm" placeholder="夸克网盘中存储目录的 FID"
                value={dirFid} onChange={e => setDirFid(e.target.value)} />
              <div className="text-xs text-gray-600 mt-1">在网盘中打开存储目录，F12 查看 /file/sort 请求中的 pdir_fid 参数</div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">下载存储位置</label>
              <div className="space-y-2 mb-3">
                {dirs.length === 0 ? (
                  <div className="text-xs text-gray-500">暂无存储位置，请添加</div>
                ) : dirs.map((d, i) => (
                  <div key={i} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-dark-700/50">
                    <span className="text-sm text-white flex-1 truncate">{d.name}</span>
                    <span className="text-xs text-gray-500 truncate max-w-[200px]">{d.path}</span>
                    <button className="text-gray-500 hover:text-red-400 text-xs px-1" onClick={() => removeDir(i)}>✕</button>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <input type="text" className="input-dark w-full px-3 py-2 rounded-lg text-sm" placeholder="名称（如：电影）"
                  value={dirName} onChange={e => setDirName(e.target.value)} />
                <div className="flex flex-col sm:flex-row gap-2">
                  <input type="text" className="input-dark w-full sm:flex-1 sm:min-w-0 px-3 py-2 rounded-lg text-sm" placeholder="路径（如：/vol1/media/电影）"
                    value={dirPath} onChange={e => setDirPath(e.target.value)} ref={dirPathRef} />
                  <div className="flex gap-2 shrink-0">
                    <button className="btn-secondary px-2 py-2 rounded-lg text-xs text-gray-300" onClick={() => setShowBrowser('dir-path')}>📂</button>
                    <button className="btn-primary px-3 py-2 rounded-lg text-xs text-white whitespace-nowrap" onClick={addDir}>添加</button>
                  </div>
                </div>
              </div>
              <div className="text-xs text-gray-600 mt-1">从夸克下载文件到 NAS 的本地保存路径</div>
            </div>
            <div className="flex gap-3">
              <button className="btn-secondary px-4 py-2.5 rounded-lg text-sm text-gray-300" onClick={validateCookie} disabled={validating}>
                {validating ? '验证中...' : '验证 Cookie'}
              </button>
              <button className="btn-primary px-6 py-2.5 rounded-lg text-sm text-white font-medium" onClick={saveConfig} disabled={saving}>保存配置</button>
            </div>
          </div>
        </div>
      </div>

      {/* File Browser Modal */}
      {showBrowser && (
        <FileBrowser targetId={showBrowser} onClose={() => setShowBrowser(null)} onSelect={handleBrowseSelect} />
      )}
    </div>
  );
}
