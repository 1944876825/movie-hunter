import { useState, useEffect } from 'react';
import api from '../api';

export default function FileBrowser({ targetId, onClose, onSelect }) {
  const [currentPath, setCurrentPath] = useState('/vol1/');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => { browse(currentPath); }, []);

  async function browse(path) {
    path = path || '/';
    setCurrentPath(path);
    setLoading(true);
    setError('');
    try {
      const res = await api('GET', '/api/fs/browse?path=' + encodeURIComponent(path));
      if (res.error) { setError(res.error); setItems([]); return; }
      setItems(res.items || []);
    } catch (e) {
      setError(e.message);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  function goUp() {
    const parent = currentPath.split('/').slice(0, -1).join('/') || '/';
    browse(parent);
  }

  function goPath(p) { browse(p); }

  function handleKey(e) {
    if (e.key === 'Enter') browse(e.target.value.trim() || '/');
  }

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="bg-dark-800 rounded-2xl p-6 w-[420px] max-w-[90vw] max-h-[70vh] flex flex-col border border-dark-600">
        <h3 className="text-lg font-semibold text-white mb-3">选择目录</h3>
        <div className="flex gap-2 mb-3">
          {['/vol1/', '/vol2/', '/'].map(p => (
            <button key={p} className="px-3 py-1.5 rounded-lg text-xs bg-dark-700 text-gray-300 hover:bg-dark-600 hover:text-white transition"
              onClick={() => goPath(p)}>
              {p === '/' ? '根目录' : p}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-lg bg-dark-700">
          <button className="text-gray-400 hover:text-white text-xs" onClick={goUp}>⬆</button>
          <input type="text" className="bg-transparent text-sm text-white flex-1 outline-none" placeholder="输入路径..."
            defaultValue={currentPath} onKeyDown={handleKey} />
          <button className="text-gray-400 hover:text-white text-xs px-2 py-1 rounded bg-dark-600"
            onClick={() => browse(currentPath)}>前往</button>
        </div>
        <div className="flex-1 overflow-y-auto space-y-1 min-h-[200px]">
          {loading ? (
            <div className="text-sm text-gray-500 p-4 text-center">加载中...</div>
          ) : error ? (
            <div className="text-sm text-red-400 p-4 text-center">{error}</div>
          ) : items.length === 0 ? (
            <div className="text-sm text-gray-500 p-4 text-center">空目录</div>
          ) : (
            items.map(item => (
              item.is_dir ? (
                <div key={item.path} className="flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer hover:bg-dark-700 text-sm text-gray-300"
                  onClick={() => browse(item.path)}>
                  <span>📁</span><span className="truncate">{item.name}</span>
                </div>
              ) : (
                <div key={item.path} className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-600 opacity-60">
                  <span>📄</span><span className="truncate">{item.name}</span>
                </div>
              )
            ))
          )}
        </div>
        <div className="flex gap-2 justify-end mt-4">
          <button className="btn-secondary px-4 py-2 rounded-lg text-sm text-gray-300" onClick={onClose}>取消</button>
          <button className="btn-primary px-4 py-2 rounded-lg text-sm text-white" onClick={() => onSelect?.(currentPath)}>选择此目录</button>
        </div>
      </div>
    </div>
  );
}
