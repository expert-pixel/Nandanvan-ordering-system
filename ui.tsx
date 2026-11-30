import type { ReactNode } from 'react'

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-ink" role="status">
      <span className="h-6 w-6 rounded-full border-[3px] border-accent border-t-transparent animate-spin" />
      <span className="text-sm">{label}...</span>
    </div>
  )
}

export function Notice({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-6 py-20 text-center">
      <h1 className="font-display text-3xl font-bold text-brand">{title}</h1>
      {children && <p className="mt-3 text-ink">{children}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function Switch({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={label} disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-green-600' : 'bg-gray-400'} ${disabled ? 'opacity-60' : ''}`}>
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  )
}

export function VegDot({ veg }: { veg: boolean }) {
  return (
    <span title={veg ? 'Vegetarian' : 'Non-vegetarian'} aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'}
      className={`inline-flex h-4 w-4 items-center justify-center border-2 rounded-sm ${veg ? 'border-green-700' : 'border-red-700'}`}>
      <span className={`h-2 w-2 rounded-full ${veg ? 'bg-green-700' : 'bg-red-700'}`} />
    </span>
  )
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={title}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-2xl font-bold text-brand">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="h-9 w-9 rounded-full bg-gray-100 text-xl leading-none">&times;</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export const btnPrimary = 'rounded-xl bg-brand text-white px-4 py-2.5 font-semibold disabled:opacity-50'
export const btnGhost = 'rounded-xl border border-black/20 bg-white px-4 py-2.5 font-semibold disabled:opacity-50'
export const inputCls = 'w-full rounded-xl border border-black/25 bg-white px-3 py-2.5 text-base'

export function PencilIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
    </svg>
  )
}
export function LeafIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3c5 3 7 7 5 12-1.5 3.5-5 6-5 6s-3.500-2.500-5-6c-2-5 0-9 5-12z" /><path d="M12 8v13" />
    </svg>
  )
}
