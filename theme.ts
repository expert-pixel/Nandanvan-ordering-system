import type { Restaurant } from './types'

export function applyTheme(r: Pick<Restaurant, 'primary_color' | 'secondary_color' | 'accent_color' | 'background_color' | 'text_color'> | null) {
  const root = document.documentElement.style
  const d = { p: '#1E3D2F', s: '#2F5D46', a: '#C79A3B', b: '#F3F6F2', t: '#14201A' }
  root.setProperty('--c-primary', r?.primary_color ?? d.p)
  root.setProperty('--c-secondary', r?.secondary_color ?? d.s)
  root.setProperty('--c-accent', r?.accent_color ?? d.a)
  root.setProperty('--c-bg', r?.background_color ?? d.b)
  root.setProperty('--c-text', r?.text_color ?? d.t)
}
