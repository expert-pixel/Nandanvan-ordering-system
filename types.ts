export type Role = 'admin' | 'kitchen' | 'counter'
export type OrderStatus = 'new' | 'accepted' | 'preparing' | 'ready' | 'served' | 'completed' | 'cancelled'

export interface Restaurant {
  id: string; slug: string; name: string; logo_url: string | null
  primary_color: string; secondary_color: string; accent_color: string; background_color: string; text_color: string
  welcome_message: string; contact_phone: string | null; contact_address: string | null; opening_hours: string | null
  currency: string; tax_percent: number; service_charge_percent: number; is_open: boolean; announcement: string | null
}
export interface Category { id: string; restaurant_id: string; name: string; sort_order: number; is_active: boolean }
export interface MenuItem {
  id: string; restaurant_id: string; category_id: string | null; name: string; description: string
  price: number; image_url: string | null; is_veg: boolean; is_available: boolean; is_featured: boolean; sort_order: number
}
export interface TableRow { id: string; restaurant_id: string; label: string; is_active: boolean }
export interface OrderItem {
  id: string; order_id: string; name_snapshot: string; unit_price: number; quantity: number
  instructions: string | null; line_total: number
}
export interface Order {
  id: string; restaurant_id: string; table_label: string; order_number: number; status: OrderStatus
  subtotal: number; tax_amount: number; service_charge: number; total: number; created_at: string
  order_items: OrderItem[]
}
export interface StaffProfile { user_id: string; restaurant_id: string; role: Role; display_name: string | null }
