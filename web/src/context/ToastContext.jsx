import { createContext, useContext, useState, useCallback } from 'react';

const ToastContext = createContext(null);

let toastId = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((msg, type = 'info', duration = 3000) => {
    const id = ++toastId;
    setToasts(prev => [...prev, { id, msg, type, duration }]);
    return id;
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div className="toast-container">
        {toasts.map(t => (
          <ToastItem key={t.id} id={t.id} msg={t.msg} type={t.type} duration={t.duration} onRemove={removeToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ id, msg, type, duration, onRemove }) {
  setTimeout(() => onRemove(id), duration);

  return <div className={`toast toast-${type}`}>{msg}</div>;
}

export function useToast() {
  const ctx = useContext(ToastContext);
  return ctx?.addToast || (() => {});
}
