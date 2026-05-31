import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { useToast } from '../context/ToastContext';
import { formatSize } from '../utils';
import { Loading } from '../utils';

export default function SaveLink() {
  const navigate = useNavigate();
  const toast = useToast();

  const [shareUrl, setShareUrl] = useState('');
  const [extractCode, setExtractCode] = useState('');
  const [files, setFiles] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [parsed, setParsed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mediaName, setMediaName] = useState('');
  const [year, setYear] = useState('');
  const [mediaType, setMediaType] = useState('movie');
  const [localDir, setLocalDir] = useState('');

  async function parseLink() {
    const url = shareUrl.trim();
    if (!url) { toast('请输入分享链接', 'error'); return; }
    setLoading(true);
    try {
      const data = await api('POST', '/api/skill/parse_link', { share_url: url, extract_code: extractCode.trim() });
      const f = data.files || [];
      setFiles(f);
      setSelectedFiles(f.map(fi => fi.fid || fi.file_name || ''));
      setParsed(true);
    } catch (e) {
      toast('解析失败: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function toggleFile(val) {
    setSelectedFiles(prev => {
      const idx = prev.indexOf(val);
      return idx >= 0 ? prev.filter(v => v !== val) : [...prev, val];
    });
  }

  async function doSave() {
    const url = shareUrl.trim();
    const body = { share_url: url, extract_code: extractCode.trim(), files: selectedFiles };
    if (mediaName.trim()) body.media_name = mediaName.trim();
    if (year.trim()) body.year = year.trim();
    if (mediaType) body.media_type = mediaType;
    if (localDir.trim()) body.local_dir = localDir.trim();

    setSaving(true);
    try {
      const data = await api('POST', '/api/skill/save_link', body);
      toast('转存任务已创建: ' + (data.task_id || ''), 'success');
      navigate('/tasks');
    } catch (e) {
      toast('转存失败: ' + e.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-6">转存链接</h1>
      <div className="card p-6 mb-6">
        <h2 className="text-sm font-semibold text-gray-300 mb-4">分享链接信息</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-xs text-gray-500 mb-1.5">分享链接</label>
            <input type="text" className="input-dark w-full px-4 py-2.5 rounded-lg text-sm" placeholder="粘贴夸克/阿里分享链接..."
              value={shareUrl} onChange={e => setShareUrl(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1.5">提取码</label>
            <input type="text" className="input-dark w-full px-4 py-2.5 rounded-lg text-sm" placeholder="提取码（可选）"
              value={extractCode} onChange={e => setExtractCode(e.target.value)} />
          </div>
        </div>
        <button className="btn-primary px-5 py-2.5 rounded-lg text-sm text-white font-medium" onClick={parseLink} disabled={loading}>解析链接</button>
      </div>

      {loading && <Loading />}

      {!loading && files.length > 0 && (
        <div className="card p-6 mb-6">
          <h2 className="text-sm font-semibold text-gray-300 mb-4">文件列表 ({files.length})</h2>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {files.map((f, i) => {
              const val = f.fid || f.file_name || '';
              return (
                <label key={i} className="flex items-center gap-3 py-2 px-3 rounded-lg hover:bg-dark-600 cursor-pointer">
                  <input type="checkbox" className="accent-accent" checked={selectedFiles.includes(val)} onChange={() => toggleFile(val)} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-white truncate">{f.file_name || f.name || '-'}</div>
                    <div className="text-xs text-gray-500">{f.category ? f.category + ' · ' : ''}{formatSize(f.size)}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {!loading && parsed && (
        <div className="card p-6 mb-6">
          <h2 className="text-sm font-semibold text-gray-300 mb-4">转存设置</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">影片名称</label>
              <input type="text" className="input-dark w-full px-4 py-2.5 rounded-lg text-sm" placeholder="自动从文件名解析"
                value={mediaName} onChange={e => setMediaName(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">年份</label>
              <input type="text" className="input-dark w-full px-4 py-2.5 rounded-lg text-sm" placeholder="如 2024"
                value={year} onChange={e => setYear(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">类型</label>
              <select className="input-dark w-full px-4 py-2.5 rounded-lg text-sm" value={mediaType} onChange={e => setMediaType(e.target.value)}>
                <option value="movie">电影</option>
                <option value="tv">电视剧</option>
                <option value="anime">动漫</option>
                <option value="variety">综艺</option>
                <option value="documentary">纪录片</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">本地保存目录</label>
              <input type="text" className="input-dark w-full px-4 py-2.5 rounded-lg text-sm" placeholder="如 /media/movies"
                value={localDir} onChange={e => setLocalDir(e.target.value)} />
            </div>
          </div>
          <button className="btn-primary w-full mt-6 py-3 rounded-xl text-sm text-white font-medium" onClick={doSave} disabled={saving}>确认转存</button>
        </div>
      )}
    </div>
  );
}
