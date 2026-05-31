import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import { Loading } from '../utils';

export default function Sources() {
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState('crawlers');
  const [crawlers, setCrawlers] = useState([]);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddSite, setShowAddSite] = useState(false);
  const [editSite, setEditSite] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const loadCrawlers = useCallback(async () => {
    try {
      const data = await api('GET', '/api/crawlers');
      setCrawlers(Array.isArray(data.crawlers || data.data || data) ? (data.crawlers || data.data || data) : []);
    } catch (e) { toast('加载失败: ' + e.message, 'error'); }
    finally { setLoading(false); }
  }, [toast]);

  const loadSites = useCallback(async () => {
    try {
      const data = await api('GET', '/api/mac_cms/sites');
      setSites(Array.isArray(data.sites || data.data || data) ? (data.sites || data.data || data) : []);
    } catch (e) { toast('加载失败: ' + e.message, 'error'); }
    finally { setLoading(false); }
  }, [toast]);

  useEffect(() => {
    setLoading(true);
    if (tab === 'crawlers') loadCrawlers();
    else loadSites();
  }, [tab, loadCrawlers, loadSites]);

  async function saveCrawler(form) {
    try {
      if (form.id) {
        await api('PUT', `/api/crawlers/${form.id}`, form);
        toast('爬虫已更新', 'success');
        loadCrawlers();
      } else {
        await api('POST', '/api/crawlers', { ...form, enabled: true });
        toast('爬虫已添加', 'success');
        loadCrawlers();
      }
    } catch (e) { toast((form.id ? '更新' : '添加') + '失败: ' + e.message, 'error'); }
  }

  async function toggleCrawler(id, enabled) {
    try {
      await api('POST', `/api/crawlers/${id}/${enabled ? 'disable' : 'enable'}`);
      toast(enabled ? '爬虫已禁用' : '爬虫已启用', 'success');
      loadCrawlers();
    } catch (e) { toast('操作失败: ' + e.message, 'error'); }
  }

  async function testCrawler(id) {
    try {
      const data = await api('POST', `/api/crawlers/${id}/test`);
      toast('测试完成: ' + JSON.stringify(data), 'info', 5000);
    } catch (e) { toast('测试失败: ' + e.message, 'error'); }
  }

  async function deleteCrawler(id) {
    setConfirmDelete({ type: 'crawler', id, msg: '确定要删除此爬虫吗？' });
  }

  async function confirmDeleteAction() {
    if (!confirmDelete) return;
    try {
      if (confirmDelete.type === 'crawler') {
        await api('DELETE', `/api/crawlers/${confirmDelete.id}`);
        toast('爬虫已删除', 'success');
        loadCrawlers();
      } else {
        await api('DELETE', `/api/mac_cms/sites/${confirmDelete.id}`);
        toast('站点已删除', 'success');
        loadSites();
      }
    } catch (e) { toast('删除失败: ' + e.message, 'error'); }
    setConfirmDelete(null);
  }

  async function testSite(id) {
    try {
      const data = await api('POST', `/api/mac_cms/sites/${id}/test`);
      toast('测试完成: ' + JSON.stringify(data), 'info', 5000);
    } catch (e) { toast('测试失败: ' + e.message, 'error'); }
  }

  async function addSite(form) {
    try {
      await api('POST', '/api/mac_cms/sites', form);
      toast('站点已添加', 'success');
      setShowAddSite(false);
      loadSites();
    } catch (e) { toast('添加失败: ' + e.message, 'error'); }
  }

  async function updateSite(id, form) {
    try {
      await api('PUT', `/api/mac_cms/sites/${id}`, form);
      toast('站点已更新', 'success');
      setEditSite(null);
      loadSites();
    } catch (e) { toast('更新失败: ' + e.message, 'error'); }
  }

  async function toggleSite(id, enabled) {
    try {
      await api('PUT', `/api/mac_cms/sites/${id}`, { enabled: !enabled });
      toast(enabled ? '站点已禁用' : '站点已启用', 'success');
      loadSites();
    } catch (e) { toast('操作失败: ' + e.message, 'error'); }
  }

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-white">搜索源管理</h1>
      </div>
      <div className="flex gap-1 mb-6 bg-dark-700 p-1 rounded-xl w-fit">
        <button className={`sources-tab px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === 'crawlers' ? 'bg-dark-500 text-white' : 'text-gray-500 hover:text-gray-300'}`}
          onClick={() => setTab('crawlers')}>爬虫管理</button>
        <button className={`sources-tab px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === 'cms' ? 'bg-dark-500 text-white' : 'text-gray-500 hover:text-gray-300'}`}
          onClick={() => setTab('cms')}>CMS 站点</button>
      </div>

      {loading ? <Loading /> : tab === 'crawlers' ? (
        <div>
          <div className="flex justify-end mb-4">
            <button className="btn-primary px-4 py-2 rounded-lg text-sm text-white" onClick={() => navigate('/sources/crawlers/new')}>添加爬虫</button>
          </div>
          {crawlers.length > 0 ? crawlers.map(c => (
            <div key={c.id} className="card p-4 md:p-5 mb-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-white font-medium">{c.name || c.id}</h3>
                  <span className={`badge ${c.enabled ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-400'}`}>{c.enabled ? '已启用' : '已禁用'}</span>
                  {c.language && <span className="badge bg-blue-500/20 text-blue-400">{c.language}</span>}
                </div>
                {c.description && <div className="text-xs text-gray-500 mt-1">{c.description}</div>}
                {c.providers && (
                  <div className="flex gap-1 mt-2 flex-wrap">
                    {(typeof c.providers === 'string' ? c.providers.split(',') : c.providers).map((p, i) => (
                      <span key={i} className="badge bg-purple-500/20 text-purple-400">{p}</span>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex gap-2 mt-3 md:mt-0 md:justify-end shrink-0 overflow-x-auto">
                <button className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-gray-300 whitespace-nowrap" onClick={() => toggleCrawler(c.id, c.enabled)}>{c.enabled ? '禁用' : '启用'}</button>
                <button className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-gray-300 whitespace-nowrap" onClick={() => navigate(`/sources/crawlers/${c.id}`)}>编辑</button>
                <button className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-red-400 hover:bg-red-500/10 whitespace-nowrap" onClick={() => deleteCrawler(c.id)}>删除</button>
              </div>
            </div>
          )) : <div className="card p-12 text-center text-gray-500 text-sm">暂无爬虫</div>}
        </div>
      ) : (
        <div>
          <div className="flex justify-end mb-4">
            <button className="btn-primary px-4 py-2 rounded-lg text-sm text-white" onClick={() => setShowAddSite(true)}>添加站点</button>
          </div>
          {sites.length > 0 ? sites.map(s => (
            <div key={s.id} className="card p-4 md:p-5 mb-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-white font-medium">{s.name || s.id}</h3>
                  <span className={`badge ${s.enabled ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-400'}`}>{s.enabled ? '已启用' : '已禁用'}</span>
                </div>
                {s.url && <div className="text-xs text-gray-500 mt-1 truncate">{s.url}</div>}
              </div>
              <div className="flex gap-2 mt-3 md:mt-0 md:justify-end shrink-0 flex-wrap">
                <button className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-gray-300" onClick={() => toggleSite(s.id, s.enabled)}>{s.enabled ? '禁用' : '启用'}</button>
                <button className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-gray-300" onClick={() => setEditSite(s)}>编辑</button>
                <button className="btn-secondary px-3 py-1.5 rounded-lg text-xs text-red-400 hover:bg-red-500/10" onClick={() => setConfirmDelete({ type: 'site', id: s.id, msg: '确定要删除此 CMS 站点吗？' })}>删除</button>
              </div>
            </div>
          )) : <div className="card p-12 text-center text-gray-500 text-sm">暂无站点</div>}
        </div>
      )}

      {/* Add Site Modal */}
      {showAddSite && (
        <SiteFormModal onSave={addSite} onClose={() => setShowAddSite(false)} />
      )}

      {/* Edit Site Modal */}
      {editSite && (
        <SiteFormModal site={editSite} onSave={form => updateSite(editSite.id, form)} onClose={() => setEditSite(null)} />
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <ConfirmModal title="删除确认" message={confirmDelete.msg} onConfirm={confirmDeleteAction} onCancel={() => setConfirmDelete(null)} />
      )}
    </div>
  );
}

function SiteFormModal({ site, onSave, onClose }) {
  const [name, setName] = useState(site?.name || '');
  const [url, setUrl] = useState(site?.url || '');

  function handleSubmit() {
    if (!name || !url) return;
    onSave({ name, url });
  }

  return (
    <Modal title={site ? '编辑 CMS 站点' : '添加 CMS 站点'} onClose={onClose}
      actions={
        <>
          <button className="btn-secondary px-4 py-2 rounded-lg text-sm text-gray-300" onClick={onClose}>取消</button>
          <button className="btn-primary px-4 py-2 rounded-lg text-sm text-white" onClick={handleSubmit}>{site ? '保存' : '添加'}</button>
        </>
      }>
      <div className="space-y-4">
        <div>
          <label className="block text-xs text-gray-500 mb-1.5">站点名称</label>
          <input type="text" className="input-dark w-full px-4 py-2.5 rounded-lg text-sm" placeholder="站点名称"
            value={name} onChange={e => setName(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1.5">站点 URL</label>
          <input type="text" className="input-dark w-full px-4 py-2.5 rounded-lg text-sm" placeholder="https://example.com"
            value={url} onChange={e => setUrl(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}
