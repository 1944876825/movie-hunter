import { useState, useEffect, useRef } from 'react';
import api from '../api';
import { useToast } from '../context/ToastContext';
import { Loading } from '../utils';

export default function DepsManager() {
  const toast = useToast();
  const [deps, setDeps] = useState({ node: [], python: [], runtimes: {} });
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState(null); // { type: 'install'|'uninstall', pkgType: 'node'|'python' }
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  async function loadDeps() {
    setLoading(true);
    try {
      const data = await api('GET', '/api/deps');
      const d = data.data || data;
      setDeps({
        node: d.node || [],
        python: d.python || [],
        runtimes: d.runtimes || {},
      });
    } catch (e) {
      toast('加载依赖失败: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadDeps(); }, []);

  async function handleAction() {
    const pkgs = input.split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
    if (pkgs.length === 0) { toast('请输入包名', 'error'); return; }

    setBusy(true);
    setOutput('执行中...');
    try {
      const res = await api('POST', `/api/deps/${action.type}`, {
        type: action.pkgType,
        packages: pkgs,
      });
      setOutput(res.output || '完成');
      toast(`${action.type === 'install' ? '安装' : '卸载'}成功`, 'success');
      setInput('');
      loadDeps();
    } catch (e) {
      setOutput(e.message || '失败');
      toast('操作失败: ' + e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-white">依赖管理</h1>
        <button className="btn-secondary px-4 py-2 rounded-lg text-sm text-gray-300" onClick={loadDeps}>刷新</button>
      </div>

      {/* Runtime Info */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        <div className="card p-3.5">
          <div className="text-xs text-gray-500 mb-1">Node.js</div>
          <div className="text-sm font-medium text-white">{deps.runtimes.node || '未安装'}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-gray-500 mb-1">Python</div>
          <div className="text-sm font-medium text-white">{deps.runtimes.python || '未安装'}</div>
        </div>
      </div>

      {loading ? <Loading /> : (
        <div className="space-y-6">
          {/* Node.js deps */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-gray-300">Node.js 依赖 ({deps.node.length})</h2>
              <div className="flex gap-2">
                <button className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-green-400" onClick={() => { setAction({ type: 'install', pkgType: 'node' }); setInput(''); setOutput(''); }}>安装</button>
                <button className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-red-400" onClick={() => { setAction({ type: 'uninstall', pkgType: 'node' }); setInput(''); setOutput(''); }}>卸载</button>
              </div>
            </div>
            {deps.node.length === 0 ? (
              <div className="card p-6 text-center text-gray-600 text-sm">暂无 Node.js 依赖</div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {deps.node.map(p => (
                  <span key={p.name} className="card px-3 py-1.5 text-xs text-gray-300">{p.name}</span>
                ))}
              </div>
            )}
          </div>

          {/* Python deps */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-gray-300">Python 依赖 ({deps.python.length})</h2>
              <div className="flex gap-2">
                <button className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-green-400" onClick={() => { setAction({ type: 'install', pkgType: 'python' }); setInput(''); setOutput(''); }}>安装</button>
                <button className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-red-400" onClick={() => { setAction({ type: 'uninstall', pkgType: 'python' }); setInput(''); setOutput(''); }}>卸载</button>
              </div>
            </div>
            {deps.python.length === 0 ? (
              <div className="card p-6 text-center text-gray-600 text-sm">暂无 Python 依赖</div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {deps.python.map(p => (
                  <span key={p.name} className="card px-3 py-1.5 text-xs text-gray-300">{p.name}</span>
                ))}
              </div>
            )}
          </div>

          {/* Action Panel */}
          {action && (
            <div className="card p-4">
              <div className="text-sm text-white mb-3">
                {action.type === 'install' ? '安装' : '卸载'} {action.pkgType === 'node' ? 'Node.js' : 'Python'} 包
              </div>
              <div className="flex gap-2 mb-3 flex-col sm:flex-row">
                <input
                  ref={inputRef}
                  type="text"
                  className="input-dark flex-1 px-3 py-2 rounded-lg text-sm min-w-0"
                  placeholder="包名，多个用空格或逗号分隔"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleAction(); }}
                  autoFocus
                />
                <button className={`btn-primary px-4 py-2 rounded-lg text-sm text-white ${busy ? 'opacity-50' : ''}`} onClick={handleAction} disabled={busy}>
                  {busy ? '执行中...' : '确定'}
                </button>
                <button className="btn-secondary px-3 py-2 rounded-lg text-sm text-gray-400" onClick={() => { setAction(null); setOutput(''); }}>取消</button>
              </div>
              {output && (
                <pre className="text-xs text-gray-400 bg-dark-800 rounded-lg p-3 max-h-40 overflow-auto whitespace-pre-wrap">{output}</pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
