import { useMemo } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { money, startOfDayISO, todayStr } from '../../lib/format'
import { useOrders } from '../../components/useOrders'
import MenuAdmin from './MenuAdmin'
import CategoriesAdmin from './CategoriesAdmin'
import OrdersAdmin from './OrdersAdmin'
import TablesAdmin from './TablesAdmin'
import StaffAdmin from './StaffAdmin'
import SettingsAdmin from './SettingsAdmin'

const NAV = [
  { to: '', label: 'Overview', end: true }, { to: 'menu', label: 'Menu' }, { to: 'categories', label: 'Categories' },
  { to: 'orders', label: 'Orders' }, { to: 'tables', label: 'Tables & QR' }, { to: 'staff', label: 'Staff' }, { to: 'settings', label: 'Settings' },
]

function Overview() {
  const { restaurant, profile } = useAuth()
  const from = useMemo(() => startOfDayISO(todayStr()), [])
  const { orders, connected } = useOrders(profile?.restaurant_id, from)
  const cur = restaurant?.currency ?? 'INR'
  const live = orders.filter((o) => !['completed', 'cancelled'].includes(o.status)).length
  const sales = orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0)
  const cards = [
    { k: 'Orders today', v: String(orders.length) }, { k: 'Active now', v: String(live) },
    { k: 'Sales today', v: money(sales, cur) }, { k: 'Live updates', v: connected ? 'Connected' : 'Reconnecting' },
  ]
  return (
    <div>
      <h1 className="font-display text-4xl font-bold text-brand">Welcome to {restaurant?.name}</h1>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.k} className="rounded-2xl bg-white p-4 shadow-sm border border-black/5">
            <div className="text-sm text-gray-600">{c.k}</div><div className="mt-1 text-2xl font-bold">{c.v}</div>
          </div>
        ))}
      </div>
      <div className="mt-6 rounded-2xl bg-white p-5 border border-black/5">
        <h2 className="font-semibold text-lg">Daily checklist</h2>
        <ul className="mt-2 list-disc pl-5 space-y-1 text-gray-700">
          <li>Dish finished? Open <b>Menu</b> and switch it OFF. Switch it ON when it is back.</li>
          <li>Price changed? Open <b>Menu</b>, tap the pencil next to the price.</li>
          <li>Closing early? Turn off &ldquo;Accepting orders&rdquo; in <b>Settings</b>.</li>
          <li>Kitchen screen: <b>/kitchen</b> &middot; Counter screen: <b>/counter</b></li>
        </ul>
      </div>
    </div>
  )
}

export default function Admin() {
  const { restaurant, signOut } = useAuth()
  return (
    <div className="min-h-screen lg:flex">
      <aside className="bg-brand text-white lg:w-60 lg:min-h-screen lg:sticky lg:top-0 lg:self-start">
        <div className="flex items-center justify-between px-4 pt-4 lg:block">
          <div className="font-display text-3xl font-bold">{restaurant?.name ?? 'Admin'}</div>
          <button onClick={signOut} className="rounded-lg bg-white/15 px-3 py-1.5 text-sm lg:mt-2">Sign out</button>
        </div>
        <nav aria-label="Admin sections" className="mt-3 flex gap-1 overflow-x-auto no-scrollbar px-3 pb-3 lg:flex-col lg:overflow-visible">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => `shrink-0 rounded-xl px-4 py-2.5 font-semibold ${isActive ? 'bg-white text-brand' : 'text-white/90 hover:bg-white/10'}`}>
              {n.label}
            </NavLink>
          ))}
          <NavLink to="/kitchen" className="shrink-0 rounded-xl px-4 py-2.5 text-white/80">Open Kitchen</NavLink>
          <NavLink to="/counter" className="shrink-0 rounded-xl px-4 py-2.5 text-white/80">Open Counter</NavLink>
        </nav>
      </aside>
      <main className="flex-1 p-4 lg:p-8 max-w-5xl">
        <Routes>
          <Route index element={<Overview />} />
          <Route path="menu" element={<MenuAdmin />} />
          <Route path="categories" element={<CategoriesAdmin />} />
          <Route path="orders" element={<OrdersAdmin />} />
          <Route path="tables" element={<TablesAdmin />} />
          <Route path="staff" element={<StaffAdmin />} />
          <Route path="settings" element={<SettingsAdmin />} />
          <Route path="*" element={<Navigate to="" replace />} />
        </Routes>
      </main>
    </div>
  )
}
