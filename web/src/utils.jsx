export function formatSize(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) { size /= 1024; i++; }
  return size.toFixed(i > 0 ? 1 : 0) + ' ' + units[i];
}

export function formatDate(dateStr) {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

const STATUS_COLORS = {
  pending: 'bg-yellow-500/20 text-yellow-400',
  saving: 'bg-blue-500/20 text-blue-400',
  downloading: 'bg-purple-500/20 text-purple-400',
  organizing: 'bg-orange-500/20 text-orange-400',
  done: 'bg-green-500/20 text-green-400',
  failed: 'bg-red-500/20 text-red-400',
  running: 'bg-blue-500/20 text-blue-400',
  success: 'bg-green-500/20 text-green-400',
};

const STATUS_LABELS = {
  pending: '等待中',
  saving: '转存中',
  downloading: '下载中',
  organizing: '整理中',
  done: '完成',
  failed: '失败',
  running: '运行中',
  success: '成功',
};

export function StatusBadge({ status }) {
  return (
    <span className={`badge ${STATUS_COLORS[status] || 'bg-gray-500/20 text-gray-400'}`}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export function getTaskName(t) {
  try {
    const p = JSON.parse(t.params || '{}');
    if (p.names && p.names.length > 0) return p.names.join(', ');
    if (p.media_name) return p.media_name;
    if (p.share_url) return p.share_url.substring(0, 50) + (p.share_url.length > 50 ? '...' : '');
    if (p.keyword) return p.keyword;
  } catch (e) {}
  return t.id.substring(0, 8) + '...';
}

export function getTaskTypeLabel(type) {
  const map = { 'download': '⬇️ 下载', 'save': '📥 转存', 'save_link': '🔗 转存链接' };
  return map[type] || type;
}

export function Loading() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="dot-pulse"><span></span><span></span><span></span></div>
    </div>
  );
}
