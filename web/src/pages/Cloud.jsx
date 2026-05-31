import { useState, useEffect, useCallback } from 'react';
import api from '../api';
import { useToast } from '../context/ToastContext';
import { formatSize } from '../utils';
import DownloadDialog from '../components/DownloadDialog';
import { Loading } from '../utils';

export default function Cloud() {
  const toast = useToast();
  const [files, setFiles] = useState([]);
  const [path, setPath] = useState([]);
  const [rootName, setRootName] = useState('网盘');
  const [loading, setLoading] = useState(true);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [downloadDialog, setDownloadDialog] = useState(null); // { dirs, subDir, files, names }
  const [dirDownloadDialog, setDirDownloadDialog] = useState(null); // { dirs, dirInfo }

  useEffect(() => {
    (async () => {
      try {
        const cfg = await api('GET', '/api/config').catch(() => ({}));
        if (cfg.quark_save_dir_name) setRootName(cfg.quark_save_dir_name);
        await loadCloudFiles(cfg.quark_save_dir_fid || '0', true);
      } catch (e) {
        toast('加载失败: ' + e.message, 'error');
        setLoading(false);
      }
    })();
  }, []);

  const loadCloudFiles = useCallback(async (fid, isRoot = false) => {
    setLoading(true);
    setSelectedFiles([]);
    try {
      let actualFid = fid;
      if (isRoot) {
        const config = await api('GET', '/api/config').catch(() => ({}));
        actualFid = config.quark_save_dir_fid || '0';
        if (!actualFid) {
          setFiles([]);
          setLoading(false);
          return;
        }
      }
      const data = await api('GET', '/api/quark/files?pdir_fid=' + encodeURIComponent(actualFid));
      if (data.error) { toast(data.error, 'error'); setFiles([]); setLoading(false); return; }
      setFiles(data.list || []);
    } catch (e) {
      toast('加载失败: ' + e.message, 'error');
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  function openDir(index) {
    const f = files[index];
    if (!f || f.file) return;
    setPath(prev => [...prev, { fid: f.fid, name: f.file_name }]);
    loadCloudFiles(f.fid);
  }

  function cloudNav(index) {
    if (index === -1) {
      setPath([]);
      (async () => {
        const cfg = await api('GET', '/api/config').catch(() => ({}));
        loadCloudFiles(cfg.quark_save_dir_fid || '0', true);
      })();
    } else {
      setPath(prev => prev.slice(0, index + 1));
      const p = path.slice(0, index + 1);
      const fid = p[p.length - 1].fid;
      loadCloudFiles(fid);
    }
  }

  function toggleFileSelect(index) {
    setSelectedFiles(prev => {
      const idx = prev.indexOf(index);
      return idx >= 0 ? prev.filter(i => i !== index) : [...prev, index];
    });
  }

  async function downloadSingle(index) {
    const f = files[index];
    if (!f) return;
    await doCloudDownload([f], [f.file_name]);
  }

  async function downloadSelected() {
    const fs = selectedFiles.map(i => files[i]).filter(Boolean);
    if (fs.length === 0) { toast('请先选择文件', 'error'); return; }
    await doCloudDownload(fs, fs.map(f => f.file_name));
  }

  async function downloadDir(index) {
    const f = files[index];
    if (!f || f.file) return;
    let config;
    try { config = await api('GET', '/api/config'); } catch { config = {}; }
    const dirs = typeof config.download_dirs === 'string' ? JSON.parse(config.download_dirs || '[]') : (config.download_dirs || []);
    if (!dirs.length) { toast('请先在设置中添加存储位置', 'error'); return; }
    setDirDownloadDialog({ dirs, dirInfo: f });
  }

  async function doCloudDownload(dlFiles, names) {
    let config;
    try { config = await api('GET', '/api/config'); } catch { config = {}; }
    let dirs = config.download_dirs || [];
    if (typeof dirs === 'string') dirs = JSON.parse(dirs || '[]');
    if (!dirs.length) { toast('请先在设置中添加存储位置', 'error'); return; }
    let subDir = '';
    if (names.length === 1) {
      subDir = names[0].replace(/\.[^.]+$/, '');
    } else if (path.length > 0) {
      subDir = path[path.length - 1].name;
    }
    setDownloadDialog({ dirs, subDir, files: dlFiles, names });
  }

  async function handleDownloadConfirm({ idx, subDir }) {
    const dirs = downloadDialog.dirs;
    const dir = dirs[idx];
    const localDir = subDir ? dir.path + '/' + subDir : dir.path;
    setDownloadDialog(null);
    toast('开始下载 ' + downloadDialog.files.length + ' 个文件到 ' + dir.name + (subDir ? '/' + subDir : ''), 'info');
    try {
      const result = await api('POST', '/api/quark/download', {
        fids: downloadDialog.files.map(f => f.fid),
        names: downloadDialog.names,
        local_dir: localDir,
      });
      if (result.task_id) {
        toast('下载任务已创建，可在任务页面查看进度', 'success');
      } else if (result.error) {
        toast('下载失败: ' + result.error, 'error');
      }
    } catch (e) {
      toast('下载失败: ' + e.message, 'error');
    }
  }

  async function handleDirDownloadConfirm({ idx }) {
    const dirs = dirDownloadDialog.dirs;
    const dir = dirs[idx];
    const dirInfo = dirDownloadDialog.dirInfo;
    const localDir = dir.path + '/' + dirInfo.file_name;
    setDirDownloadDialog(null);
    toast('正在扫描目录 ' + dirInfo.file_name + '...', 'info');
    try {
      const result = await api('POST', '/api/quark/download', {
        dir_fid: dirInfo.fid,
        dir_name: dirInfo.file_name,
        local_dir: localDir,
      });
      if (result.task_id) {
        toast('下载任务已创建（' + (result.total || '?') + ' 个文件），可在任务页面查看进度', 'success');
      } else if (result.error) {
        toast(result.error, 'error');
      }
    } catch (e) {
      toast('下载失败: ' + e.message, 'error');
    }
  }

  async function loadQuarkSpace() {
    try {
      const data = await api('GET', '/api/quark/space');
      if (data.error) { toast(data.error, 'error'); return; }
      const used = formatSize(data.used || 0);
      const total = formatSize(data.total || 0);
      toast('已用: ' + used + ' / 总计: ' + total, 'info', 5000);
    } catch (e) { toast('获取空间信息失败: ' + e.message, 'error'); }
  }

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-white">云盘浏览</h1>
        <button className="btn-secondary px-4 py-2 rounded-lg text-sm text-gray-300" onClick={loadQuarkSpace}>空间信息</button>
      </div>

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 mb-4 text-sm flex-wrap">
        <a href="#" className="text-gray-400 hover:text-accent" onClick={e => { e.preventDefault(); cloudNav(-1); }}>{rootName}</a>
        {path.map((p, i) => (
          <span key={i}>
            <span className="text-gray-600">/</span>
            <a href="#" className="text-gray-400 hover:text-accent" onClick={e => { e.preventDefault(); cloudNav(i); }}>{p.name}</a>
          </span>
        ))}
      </div>

      {/* Selected files bar */}
      {selectedFiles.length > 0 && (
        <div className="flex items-center gap-2 mb-3 px-1">
          <span className="text-sm text-gray-400">已选 {selectedFiles.length} 个文件</span>
          <button className="btn-primary px-4 py-1.5 rounded-lg text-xs text-white" onClick={downloadSelected}>下载选中</button>
          <button className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-gray-400" onClick={() => setSelectedFiles([])}>取消</button>
        </div>
      )}

      {loading ? <Loading /> : files.length === 0 ? (
        <div className="card p-8 text-center text-gray-500 text-sm">此目录为空</div>
      ) : (
        <div className="space-y-1">
          {files.map((f, i) => {
            const isDir = !f.file;
            const isSelected = selectedFiles.includes(i);
            return (
              <div key={i} className={`flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors ${isSelected ? 'bg-accent/10 border border-accent/30' : 'hover:bg-dark-600'}`}
                onClick={() => isDir ? openDir(i) : toggleFileSelect(i)}>
                {!isDir && (
                  <svg className={`w-4 h-4 shrink-0 ${isSelected ? 'text-accent' : 'text-gray-600'}`} fill={isSelected ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/></svg>
                )}
                {isDir ? (
                  <svg className="w-5 h-5 text-yellow-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/></svg>
                ) : (
                  <svg className="w-5 h-5 text-blue-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
                )}
                <span className={`flex-1 text-sm ${isDir ? 'text-gray-200' : 'text-gray-400'} truncate`}>{f.file_name}</span>
                {!isDir && <span className="text-xs text-gray-600">{formatSize(f.size)}</span>}
                {isDir ? (
                  <button className="btn-secondary px-2 py-1 rounded text-xs text-yellow-500 hover:text-yellow-400 shrink-0" title="下载整个目录"
                    onClick={e => { e.stopPropagation(); downloadDir(i); }}>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                  </button>
                ) : (
                  <button className="btn-secondary px-2 py-1 rounded text-xs text-gray-400 hover:text-white shrink-0"
                    onClick={e => { e.stopPropagation(); downloadSingle(i); }}>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {downloadDialog && (
        <DownloadDialog dirs={downloadDialog.dirs} subDir={downloadDialog.subDir} fileCount={downloadDialog.files.length}
          onConfirm={handleDownloadConfirm} onCancel={() => setDownloadDialog(null)} />
      )}
      {dirDownloadDialog && (
        <DownloadDialog dirs={dirDownloadDialog.dirs} dirName={dirDownloadDialog.dirInfo.file_name} fileCount={0}
          onConfirm={handleDirDownloadConfirm} onCancel={() => setDirDownloadDialog(null)} />
      )}
    </div>
  );
}
