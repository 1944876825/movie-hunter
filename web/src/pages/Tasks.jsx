import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../api';
import { useToast } from '../context/ToastContext';
import { StatusBadge, getTaskName, getTaskTypeLabel } from '../utils';
import { Loading } from '../utils';

export default function Tasks() {
  const toast = useToast();
  const [tab, setTab] = useState('download');
  const [tasks, setTasks] = useState([]);
  const [allTasks, setAllTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const pollRef = useRef(null);

  const loadTasks = useCallback(async () => {
    try {
      const data = await api('GET', '/api/tasks');
      const list = Array.isArray(data.tasks || data.data || data) ? (data.tasks || data.data || data) : [];
      setAllTasks(list);
      setTasks(list.filter(t => t.type === tab));

      const running = list.some(t => ['pending', 'saving', 'downloading', 'organizing'].includes(t.status));
      if (running && !pollRef.current) {
        pollRef.current = setInterval(loadTasks, 3000);
      } else if (!running && pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    } catch (e) {
      toast('加载失败: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [tab, toast]);

  useEffect(() => {
    loadTasks();
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [loadTasks]);

  useEffect(() => {
    setTasks(allTasks.filter(t => t.type === tab));
  }, [tab, allTasks]);

  async function deleteTask(id) {
    try {
      await api('DELETE', `/api/tasks/${id}`);
      toast('任务已删除', 'success');
      setDetail(null);
      loadTasks();
    } catch (e) { toast('删除失败: ' + e.message, 'error'); }
  }

  async function retryTask(id) {
    try {
      await api('POST', `/api/tasks/${id}/retry`);
      toast('任务已重新提交', 'success');
      setDetail(null);
      loadTasks();
    } catch (e) { toast('重试失败: ' + e.message, 'error'); }
  }

  async function stopTask(id) {
    try {
      await api('POST', `/api/tasks/${id}/stop`);
      toast('任务已停止', 'success');
      setDetail(null);
      loadTasks();
    } catch (e) { toast('停止失败: ' + e.message, 'error'); }
  }

  async function showTaskDetail(id) {
    try {
      const data = await api('GET', `/api/tasks/${id}`);
      setDetail(data.data || data);
    } catch (e) { toast('获取详情失败', 'error'); }
  }

  let paramsInfo = null;
  if (detail) {
    try {
      const p = JSON.parse(detail.params || '{}');
      const entries = Object.entries(p).filter(([k, v]) => v && k !== 'fids');
      if (entries.length > 0) {
        paramsInfo = entries.map(([k, v]) => (
          <div key={k} className="flex justify-between py-1.5 border-b border-dark-600">
            <span className="text-gray-500 text-xs">{k}</span>
            <span className="text-gray-300 text-xs text-right max-w-[60%] truncate">{String(v)}</span>
          </div>
        ));
      }
    } catch (e) {}
  }

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-white">任务列表</h1>
        <button className="btn-secondary px-4 py-2 rounded-lg text-sm text-gray-300" onClick={loadTasks}>刷新</button>
      </div>
      <div className="flex gap-2 mb-6 flex-wrap">
        {[['download', '下载'], ['save', '转存'], ['save_link', '转存链接']].map(([t, label]) => (
          <button key={t} className={`task-tab px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t ? 'bg-accent text-white' : 'btn-secondary text-gray-400'}`}
            onClick={() => setTab(t)}>{label}</button>
        ))}
      </div>

      {loading ? <Loading /> : tasks.length === 0 ? (
        <div className="card p-12 text-center text-gray-500 text-sm">该分类下暂无任务</div>
      ) : (
        <div>
          {tasks.map(t => (
            <div key={t.id} className="card px-4 py-3 mb-2 cursor-pointer hover:border-gray-600 transition-colors" onClick={() => showTaskDetail(t.id)}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm text-white truncate">{getTaskName(t)}</span>
                  <StatusBadge status={t.status} />
                </div>
                <button className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-dark-600 text-gray-500 hover:text-white transition-colors shrink-0">
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><circle cx="10" cy="4" r="1.5"/><circle cx="10" cy="10" r="1.5"/><circle cx="10" cy="16" r="1.5"/></svg>
                </button>
              </div>
              {t.progress !== undefined && t.status !== 'done' && t.status !== 'failed' && (
                <div className="flex items-center gap-3 mt-3">
                  <div className="progress-bar flex-1"><div className="progress-bar-fill" style={{ width: t.progress + '%' }} /></div>
                  <span className="text-xs text-gray-500">{t.progress}%</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Task Detail Sheet */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDetail(null)} />
          <div className="relative w-full max-w-lg bg-dark-700 rounded-t-2xl p-6 pb-8" style={{ animation: 'slideUp .25s ease-out' }}>
            <button onClick={() => setDetail(null)} className="absolute top-4 right-4 w-7 h-7 flex items-center justify-center rounded-lg hover:bg-dark-500 text-gray-500 hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
            <h3 className="text-white font-semibold truncate mb-1 pr-8">{getTaskName(detail)}</h3>
            <div className="flex items-center gap-2 mb-4">
              <StatusBadge status={detail.status} />
              <span className="text-xs text-gray-500">{getTaskTypeLabel(detail.type)}</span>
            </div>
            {detail.error && (
              <div className={`card p-3 mb-4 ${detail.status === 'done' ? 'border-green-500/20' : 'border-red-500/20'}`}>
                <p className={`text-xs ${detail.status === 'done' ? 'text-green-400' : 'text-red-400'}`}>{detail.error}</p>
              </div>
            )}
            {paramsInfo && <div className="mb-4">{paramsInfo}</div>}
            {detail.progress !== undefined && detail.status !== 'done' && detail.status !== 'failed' && (
              <div className="mb-4">
                <div className="progress-bar"><div className="progress-bar-fill" style={{ width: detail.progress + '%' }} /></div>
                <div className="text-xs text-gray-500 text-center mt-1">{detail.progress}%</div>
              </div>
            )}
            <div className="flex gap-3 mt-5">
              {(detail.status === 'downloading' || detail.status === 'pending') && (
                <button className="flex-1 btn-secondary py-2.5 rounded-xl text-sm text-yellow-400" onClick={() => stopTask(detail.id)}>停止任务</button>
              )}
              {detail.status === 'failed' && (
                <button className="flex-1 btn-secondary py-2.5 rounded-xl text-sm text-gray-300" onClick={() => retryTask(detail.id)}>重试任务</button>
              )}
              <button className="flex-1 py-2.5 rounded-xl text-sm text-red-400 bg-red-500/10 hover:bg-red-500/20 transition-colors" onClick={() => deleteTask(detail.id)}>删除任务</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
