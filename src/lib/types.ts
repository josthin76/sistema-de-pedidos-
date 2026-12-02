export type Product = {
  id: string
  name: string
  description: string
  price: number
  category: string
  image_url: string | null
  is_available: boolean
  sort_order?: number
}

export type DiningTable = {
  id: string
  name: string
  code: string
  is_active: boolean
}

export type RestaurantProfile = {
  about_text: string
  gallery_urls: string[]
}

export type OrderItem = {
  id?: string
  product_id?: string | null
  product_name: string
  unit_price: number
  quantity: number
  subtotal: number
}

export type GuestOrder = {
  id: string
  table_id: string
  status: 'pendiente' | 'preparando' | 'servido' | 'pagado' | 'cancelado'
  total: number
  note: string | null
  created_at: string
  items: OrderItem[]
}

export type AdminOrder = Omit<GuestOrder, 'items'>

