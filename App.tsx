import { Link, Route, Routes } from 'react-router-dom'
import { isConfigured } from './lib/supabase'
import { Notice } from './components/ui'
import { RequireRole } from './components/RequireRole'
import Customer from './pages/Customer'
import Login from './pages/Login'
import Kitchen from './pages/Kitchen'
import Counter from './pages/Counter'
import Admin from './pages/admin/Admin'

function Home() {
  return (
    <Notice title="Nandanvan" action={<Link to="/login" className="underline text-brand font-semibold">Staff login</Link>}>
      Please scan the QR code on your table to see the menu and place your order.
    </Notice>
  )
}

export default function App() {
  if (!isConfigured) {
    return (
      <Notice title="Setup needed">
        The website is missing its Supabase settings. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
        (see README, Step 6), then rebuild.
      </Notice>
    )
  }
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/r/:slug" element={<Customer />} />
      <Route path="/login" element={<Login />} />
      <Route path="/kitchen" element={<RequireRole roles={['kitchen', 'admin']}><Kitchen /></RequireRole>} />
      <Route path="/counter" element={<RequireRole roles={['counter', 'admin']}><Counter /></RequireRole>} />
      <Route path="/admin/*" element={<RequireRole roles={['admin']}><Admin /></RequireRole>} />
      <Route path="*" element={<Notice title="Page not found" action={<Link to="/" className="underline">Go home</Link>} />} />
    </Routes>
  )
}
