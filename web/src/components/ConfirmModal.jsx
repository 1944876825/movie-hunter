export default function ConfirmModal({ title, message, onConfirm, onCancel }) {
  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onCancel?.(); }}>
      <div className="modal-content p-6">
        <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
        <p className="text-gray-400 text-sm mb-6">{message}</p>
        <div className="flex gap-3 justify-end">
          <button className="btn-secondary px-4 py-2 rounded-lg text-sm text-gray-300" onClick={onCancel}>取消</button>
          <button className="btn-primary px-4 py-2 rounded-lg text-sm text-white" onClick={onConfirm}>确认</button>
        </div>
      </div>
    </div>
  );
}
