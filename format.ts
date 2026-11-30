export function money(n: number, currency = 'INR'): string {
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: n % 1 === 0 ? 0 : 2 }).format(n)
  } catch { return `${currency} ${n}` }
}
export function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
}
export function dateTimeOf(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}
export function minutesAgo(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
}
export function errText(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e)
  const map: Record<string, string> = {
    INVALID_RESTAURANT: 'This restaurant could not be found.',
    INVALID_TABLE: 'This table is not valid. Please scan the QR code on your table again.',
    INVALID_CART: 'Your cart could not be read. Please check the items and try again.',
    CLOSED: 'The restaurant is not taking orders right now.',
    RATE_LIMIT: 'Too many orders from this table in a short time. Please wait a moment.',
    FORBIDDEN: 'You do not have permission to do that.',
    FINAL: 'This order is already finished.',
    NOT_FOUND: 'Order not found.',
    USER_NOT_FOUND: 'No account with that email. Create it first in Supabase (Authentication -> Users).',
    ALREADY_STAFF_ELSEWHERE: 'That account belongs to another restaurant.',
    CANNOT_EDIT_SELF: 'You cannot change your own account here.',
  }
  const key = Object.keys(map).find((k) => m.includes(k))
  return key ? map[key] : m
}
export function startOfDayISO(d: string): string { return new Date(d + 'T00:00:00').toISOString() }
export function endOfDayISO(d: string): string { return new Date(d + 'T23:59:59.999').toISOString() }
export function todayStr(): string {
  const d = new Date(); const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
