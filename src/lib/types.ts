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
  restaurant_name: string
  location_label: string
  logo_url: string
  hero_eyebrow: string
  hero_title: string
  hero_description: string
  hero_cta_text: string
  hero_image_url: string
  hero_image_caption: string
  hero_image_detail: string
  hero_badge_top: string
  hero_badge_bottom: string
  hero_meta_title: string
  hero_meta_detail: string
  hero_open_label: string
  menu_eyebrow: string
  menu_title: string
  menu_description: string
  prep_title: string
  prep_description: string
  about_eyebrow: string
  about_title: string
  about_caption: string
  about_text: string
  gallery_urls: string[]
  highlights: { title: string; detail: string }[]
  footer_text: string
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

