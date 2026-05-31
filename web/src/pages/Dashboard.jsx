import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { StatusBadge, getTaskName, getTaskTypeLabel, formatSize } from '../utils';

function StatCard({ label, value, sub, color, icon, onClick }) {
  return (
    <div className="card p-3.5 cursor-pointer hover:border-gray-600 transition-colors active:scale-[0.98]" onClick={onClick}>
      <div className="flex items-center gap-3">
        <div className={`w-9 h-9 rounded-lg ${color} flex items-center justify-center shrink-0`}>
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs text-gray-500">{label}</div>
          <div className="text-lg font-bold leading-tight text-white">{value}</div>
          {sub && <div className="text-xs text-gray-500 mt-0.5">{sub}</div>}
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [config, setConfig] = useState({});
  const [tasks, setTasks] = useState([]);
  const [spaceInfo, setSpaceInfo] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [cfg, t, sp] = await Promise.all([
          api('GET', '/api/config').catch(() => ({})),
          api('GET', '/api/tasks').catch(() => ({})),
          api('GET', '/api/quark/space').catch(() => null),
        ]);
        setConfig(cfg);
        setSpaceInfo(sp);
        const list = t.tasks || t.data || t || [];
        setTasks(Array.isArray(list) ? list : []);
      } catch (e) {}
    })();
  }, []);

  const doneCount = tasks.filter(t => t.status === 'done').length;
  const failedCount = tasks.filter(t => t.status === 'failed').length;
  const runningCount = tasks.filter(t => ['pending', 'saving', 'downloading', 'organizing'].includes(t.status)).length;

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-xl font-bold text-white">MovieHunter</h1>
          <p className="text-xs text-gray-500 mt-0.5">影视资源搜索 · 下载</p>
        </div>
        <button onClick={() => navigate('/search')}
          className="w-9 h-9 rounded-xl bg-dark-600 border border-dark-500 flex items-center justify-center text-gray-400 hover:text-white hover:border-gray-500 transition-colors">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <StatCard label="运行中" value={runningCount} onClick={() => navigate('/tasks')} icon={
          <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
        } color="bg-blue-500/15" />
        <StatCard label="已完成" value={doneCount} onClick={() => navigate('/tasks')} icon={
          <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/></svg>
        } color="bg-green-500/15" />
        <StatCard label="失败" value={failedCount} onClick={() => navigate('/tasks')} icon={
          <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/></svg>
        } color="bg-red-500/15" />
        <StatCard label="总任务" value={tasks.length} onClick={() => navigate('/tasks')} icon={
          <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
        } color="bg-purple-500/15" />
      </div>

      {/* Storage Space */}
      {spaceInfo && !spaceInfo.error && (() => {
        const used = spaceInfo.use_capacity || spaceInfo.used || 0;
        const total = spaceInfo.total_capacity || spaceInfo.total || 0;
        const pct = total ? Math.min(100, Math.round((used / total) * 100)) : 0;
        const barColor = pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-yellow-500' : 'bg-green-500';
        return (
          <div className="card p-3.5 mb-5 cursor-pointer hover:border-gray-600 transition-colors active:scale-[0.99]" onClick={() => navigate('/settings')}>
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-md bg-cyan-500/15 flex items-center justify-center">
                  <svg className="w-3.5 h-3.5 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z"/></svg>
                </div>
                <span className="text-xs text-gray-400">夸克网盘</span>
              </div>
              <span className="text-xs text-gray-500">{pct}%</span>
            </div>
            <div className="flex items-end justify-between mb-2">
              <span className="text-lg font-bold text-white">{formatSize(used)}</span>
              <span className="text-xs text-gray-600">共 {formatSize(total)}</span>
            </div>
            <div className="progress-bar h-1.5 rounded-full">
              <div className={`progress-bar-fill h-full rounded-full ${barColor}`} style={{ width: pct + '%' }} />
            </div>
          </div>
        );
      })()}

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-3 mb-5">
        <button onClick={() => navigate('/save')} className="card p-3.5 flex items-center gap-3 hover:border-gray-600 transition-colors active:scale-[0.98]">
          <div className="w-9 h-9 rounded-lg bg-purple-500/15 flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg>
          </div>
          <div className="text-left">
            <div className="text-sm text-white font-medium">链接转存</div>
            <div className="text-xs text-gray-500">粘贴链接快速保存</div>
          </div>
        </button>
        <button onClick={() => navigate('/cloud')} className="card p-3.5 flex items-center gap-3 hover:border-gray-600 transition-colors active:scale-[0.98]">
          <div className="w-9 h-9 rounded-lg bg-cyan-500/15 flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z"/></svg>
          </div>
          <div className="text-left">
            <div className="text-sm text-white font-medium">云盘浏览</div>
            <div className="text-xs text-gray-500">查看网盘文件</div>
          </div>
        </button>
      </div>

      {/* Recent Tasks */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-300">最近任务</h2>
        <button onClick={() => navigate('/tasks')} className="text-xs text-gray-500 hover:text-accent transition-colors">查看全部 →</button>
      </div>
      {tasks.length === 0 ? (
        <div className="card p-8 text-center text-gray-500 text-sm">
          <div className="text-2xl mb-2">🎬</div>
          暂无任务，去搜索资源吧
        </div>
      ) : (
        <div className="space-y-2">
          {tasks.slice(0, 6).map(t => (
            <div key={t.id} className="card px-3.5 py-2.5 cursor-pointer hover:border-gray-600 transition-colors active:scale-[0.99]"
              onClick={() => navigate('/tasks')}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="text-sm text-white truncate">{getTaskName(t)}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-gray-600">{getTaskTypeLabel(t.type)}</span>
                  <StatusBadge status={t.status} />
                </div>
              </div>
              {t.progress !== undefined && t.status !== 'done' && t.status !== 'failed' && (
                <div className="flex items-center gap-2 mt-2">
                  <div className="progress-bar flex-1"><div className="progress-bar-fill" style={{ width: t.progress + '%' }} /></div>
                  <span className="text-xs text-gray-500 w-8 text-right">{t.progress}%</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
