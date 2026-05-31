import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api';
import { useToast } from '../context/ToastContext';
import CrawlerEditor from '../components/CrawlerEditor';

export default function CrawlerEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [crawler, setCrawler] = useState(null);
  const [loading, setLoading] = useState(!!id);

  useEffect(() => {
    if (!id) {
      setCrawler({});
      return;
    }
    (async () => {
      try {
        const data = await api('GET', `/api/crawlers/${id}`);
        setCrawler(data);
      } catch (e) {
        toast('加载爬虫失败: ' + e.message, 'error');
        navigate('/sources');
      } finally {
        setLoading(false);
      }
    })();
  }, [id, toast, navigate]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500 text-sm">加载中...</div>
    );
  }

  return (
    <CrawlerEditor
      crawler={crawler || {}}
      onSave={async (form) => {
        try {
          if (form.id) {
            await api('PUT', `/api/crawlers/${form.id}`, form);
            toast('爬虫已更新', 'success');
          } else {
            const res = await api('POST', '/api/crawlers', { ...form, enabled: true });
            toast('爬虫已添加', 'success');
            if (res.id) navigate(`/sources/crawlers/${res.id}`, { replace: true });
          }
        } catch (e) {
          toast((form.id ? '更新' : '添加') + '失败: ' + e.message, 'error');
        }
      }}
      onClose={() => navigate('/sources')}
    />
  );
}
