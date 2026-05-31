import { useState } from 'react';

export default function DownloadDialog({ dirs, subDir, fileCount, onConfirm, onCancel, dirName }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [customSubdir, setCustomSubdir] = useState(subDir || '');

  const isDir = !!dirName;

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onCancel?.(); }}>
      <div className="bg-dark-800 rounded-2xl p-6 w-96 max-w-[90vw] border border-dark-600">
        <h3 className="text-lg font-semibold text-white mb-1">{isDir ? '下载目录' : '选择下载位置'}</h3>
        {isDir && <p className="text-xs text-gray-500 mb-4">📁 {dirName}</p>}
        {!isDir && <div className="mb-4" />}
        <div className="space-y-2 mb-4">
          {dirs.map((d, i) => (
            <label key={i} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all hover:bg-dark-700 ${selectedIdx === i ? 'bg-dark-700 ring-1 ring-accent/50' : ''}`}
              onClick={() => setSelectedIdx(i)}>
              <input type="radio" name="dl-dir" checked={selectedIdx === i} readOnly className="accent-blue-500" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-white">{d.name}</div>
                <div className="text-xs text-gray-500 truncate">{d.path}</div>
              </div>
            </label>
          ))}
        </div>
        {!isDir && (
          <div className="mb-4">
            <label className="block text-xs text-gray-500 mb-1.5">子目录名（可选）</label>
            <input type="text" className="input-dark w-full px-3 py-2 rounded-lg text-sm" placeholder="自动"
              value={customSubdir} onChange={e => setCustomSubdir(e.target.value)} />
          </div>
        )}
        <div className="flex gap-2 justify-end">
          <button className="btn-secondary px-4 py-2 rounded-lg text-sm text-gray-300" onClick={onCancel}>取消</button>
          <button className="btn-primary px-4 py-2 rounded-lg text-sm text-white"
            onClick={() => onConfirm?.({ idx: selectedIdx, subDir: customSubdir })}>
            {isDir ? '下载' : `下载 (${fileCount}个文件)`}
          </button>
        </div>
      </div>
    </div>
  );
}
