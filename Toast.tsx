import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

type Kind = 'ok' | 'error'
const Ctx = createContext<(msg: string, kind?: Kind) => void>(() => {})
export const useToast = () => useContext(Ctx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; kind: Kind }[]>([])
  const push = useCallback((msg: string, kind: Kind = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x, { id, msg, kind }])
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), kind === 'error' ? 6000 : 2200)
  }, [])
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="fixed left-0 right-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 pointer-events-none" role="status" aria-live="polite">
        {items.map((i) => (
          <div key={i.id} className={`rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg text-white max-w-md ${i.kind === 'error' ? 'bg-red-700' : 'bg-brand'}`}>
            {i.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}
