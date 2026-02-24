export default function Modal({ open, title, onClose, children, footer }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="w-full max-w-2xl bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="font-semibold">{title}</div>
            <button
              className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-sm"
              onClick={onClose}
              type="button"
            >
              Close
            </button>
          </div>
          <div className="p-5">{children}</div>
          {footer ? <div className="px-5 py-4 border-t border-slate-100">{footer}</div> : null}
        </div>
      </div>
    </div>
  );
}
