export default function Modal({ title, onClose, children, actions }) {
  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="modal-content">
        <div className="flex items-center justify-between p-5 border-b border-dark-600">
          <h3 className="text-lg font-semibold text-white">{title}</h3>
          <button className="text-gray-500 hover:text-white p-1" onClick={onClose}>
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="p-5">{children}</div>
        {actions && (
          <div className="flex gap-3 justify-end p-5 border-t border-dark-600">{actions}</div>
        )}
      </div>
    </div>
  );
}
