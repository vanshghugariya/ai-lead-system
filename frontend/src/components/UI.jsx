// Category badge (Hot, Warm, Cold)
// Color code: Hot = Red, Warm = Yellow/Amber, Cold = Blue
export function CategoryBadge({ category }) {
  const cat = (category || 'Cold').toLowerCase()

  const styles = {
    hot: 'bg-red-50 text-red-700 border-red-200 ring-red-500/10',
    warm: 'bg-amber-50 text-amber-700 border-amber-200 ring-amber-500/10',
    cold: 'bg-blue-50 text-blue-700 border-blue-200 ring-blue-500/10',
  }

  const icons = {
    hot: '🔥',
    warm: '⚡',
    cold: '❄️',
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ring-1 ${
        styles[cat] || styles.cold
      }`}
    >
      <span>{icons[cat] || icons.cold}</span>
      <span className="capitalize">{category || 'Cold'}</span>
    </span>
  )
}

// Status badge (New, Contacted, Qualified, Closed)
export function StatusBadge({ status }) {
  const s = (status || 'New').toLowerCase()

  const styles = {
    new: 'bg-slate-100 text-slate-700 border-slate-200',
    contacted: 'bg-purple-50 text-purple-700 border-purple-200',
    qualified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    closed: 'bg-zinc-100 text-zinc-600 border-zinc-300',
  }

  return (
    <span
      className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-medium border ${
        styles[s] || styles.new
      }`}
    >
      {status || 'New'}
    </span>
  )
}

// Loading spinner state
export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-12">
      <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
      <p className="mt-3 text-sm text-slate-500">{message}</p>
    </div>
  )
}

// Empty state
export function EmptyState({ title, description, actionText, onAction }) {
  return (
    <div className="text-center py-12 px-4 bg-white rounded-xl border border-slate-200">
      <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
        </svg>
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 text-sm text-slate-500 max-w-sm mx-auto">{description}</p>
      {actionText && onAction && (
        <button
          onClick={onAction}
          className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition"
        >
          {actionText}
        </button>
      )}
    </div>
  )
}

// Confirmation Dialog Modal
export function ConfirmModal({ isOpen, title, message, onConfirm, onCancel, confirmText = 'Delete', isDanger = true }) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl animate-in fade-in zoom-in-95">
        <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition ${
              isDanger ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}
