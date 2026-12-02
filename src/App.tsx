import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  ArrowDownLeft, ArrowLeft, ArrowRight, BadgeCheck, Bell, Check, ChefHat,
  CircleHelp, Clock3, CreditCard, FileText, LayoutDashboard, Leaf, LogOut,
  ImagePlus, Menu as MenuIcon, Minus, Moon, Pencil, Plus, QrCode, ReceiptText, Search, Settings2,
  ShoppingBag, ShoppingCart, Sparkles, Store, Sun, Table2, Trash2, Utensils, X,
  Upload,
} from 'lucide-react'
import { demoProducts, demoTables } from './lib/demo'
import { isDemoMode, supabase } from './lib/supabase'
import type { AdminOrder, DiningTable, GuestOrder, OrderItem, Product, RestaurantProfile } from './lib/types'

const money = (amount: number) => new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB', maximumFractionDigits: 2 }).format(amount)
const DEMO_PRODUCTS_KEY = 'mesa-lista-demo-products'
const DEMO_TABLES_KEY = 'mesa-lista-demo-tables'
const DEMO_ORDERS_KEY = 'mesa-lista-demo-orders'
const DEMO_RESTAURANT_KEY = 'mesa-lista-demo-restaurant'
const DISH_IMAGES_BUCKET = 'dish-images'
const THEME_STORAGE_KEY = 'mesa-lista-theme'
const QRCodeSVG = lazy(() => import('qrcode.react').then(module => ({ default: module.QRCodeSVG })))
const RESTAURANT_PROFILE_FIELDS = 'restaurant_name,location_label,logo_url,hero_eyebrow,hero_title,hero_description,hero_cta_text,hero_image_url,hero_image_caption,hero_image_detail,hero_badge_top,hero_badge_bottom,hero_meta_title,hero_meta_detail,hero_open_label,menu_eyebrow,menu_title,menu_description,prep_title,prep_description,about_eyebrow,about_title,about_text,about_caption,gallery_urls,highlights,footer_text'
const DEFAULT_RESTAURANT_PROFILE: RestaurantProfile = {
  restaurant_name: 'la mesa',
  location_label: 'TRINIDAD · 18 DE NOVIEMBRE',
  logo_url: '',
  hero_eyebrow: 'BUENOS INGREDIENTES, BUENOS MOMENTOS',
  hero_title: 'Una buena comida\nempieza aquí.',
  hero_description: 'Sabores honestos, ingredientes frescos y un menú pensado para disfrutar sin prisa.',
  hero_cta_text: 'Explorar el menú',
  hero_image_url: 'https://images.unsplash.com/photo-1476224203421-9ac39bcb3327?auto=format&fit=crop&w=1400&q=90',
  hero_image_caption: 'De la cocina',
  hero_image_detail: 'a tu mesa',
  hero_badge_top: 'Fresco',
  hero_badge_bottom: 'local',
  hero_meta_title: 'Hecho con cariño',
  hero_meta_detail: 'y productos locales',
  hero_open_label: 'Abierto hoy',
  menu_eyebrow: 'HECHO AL MOMENTO',
  menu_title: 'Encuentra tu favorito',
  menu_description: 'Elige algo rico. Nosotros nos encargamos del resto.',
  prep_title: 'Preparado al pedir',
  prep_description: 'Tiempo estimado: 20–30 min',
  about_eyebrow: 'NUESTRA COCINA',
  about_title: 'Acerca de nuestra cocina',
  about_caption: 'Preparado para disfrutar en la mesa.',
  about_text: 'Pronto compartiremos aquí la historia, los sabores y los momentos que hacen especial a nuestro restaurante.',
  gallery_urls: [],
  highlights: [
    { title: 'Ingredientes frescos', detail: 'Elegidos cada día' },
    { title: 'Cocina con cariño', detail: 'Hecho al momento' },
    { title: 'Compra sin sorpresas', detail: 'Tu cuenta siempre visible' },
  ],
  footer_text: 'Un buen momento empieza en la mesa.',
}

function normalizeRestaurantProfile(value: Partial<RestaurantProfile> | null | undefined): RestaurantProfile {
  const profile = Object.fromEntries(
    (Object.keys(DEFAULT_RESTAURANT_PROFILE) as (keyof RestaurantProfile)[]).map(key => [key, value?.[key] ?? DEFAULT_RESTAURANT_PROFILE[key]]),
  ) as RestaurantProfile
  return {
    ...profile,
    gallery_urls: Array.isArray(value?.gallery_urls) ? value.gallery_urls : [],
    highlights: DEFAULT_RESTAURANT_PROFILE.highlights.map((fallback, index) => ({
      title: value?.highlights?.[index]?.title ?? fallback.title,
      detail: value?.highlights?.[index]?.detail ?? fallback.detail,
    })),
  }
}

function getInitialDarkMode() {
  try {
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (savedTheme === 'dark' || savedTheme === 'light') return savedTheme === 'dark'
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  } catch { return false }
}

function fileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('No se pudo leer la foto seleccionada.'))
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('No se pudo leer la foto seleccionada.'))
    reader.readAsDataURL(file)
  })
}

function getStorageImagePath(url: string | null) {
  if (!url) return null
  const marker = `/storage/v1/object/public/${DISH_IMAGES_BUCKET}/`
  const markerIndex = url.indexOf(marker)
  if (markerIndex < 0) return null
  return decodeURIComponent(url.slice(markerIndex + marker.length))
}

function readStore<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) as T : fallback
  } catch { return fallback }
}

function getGuestToken(tableCode: string) {
  const key = `mesa-lista-guest-${tableCode}`
  let token = localStorage.getItem(key)
  if (!token) {
    token = crypto.randomUUID()
    localStorage.setItem(key, token)
  }
  return token
}

function App() {
  const [adminRoute, setAdminRoute] = useState(() => window.location.pathname.startsWith('/admin'))
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [demoAdmin, setDemoAdmin] = useState(false)
  const [darkMode, setDarkMode] = useState(getInitialDarkMode)

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light'
    try { window.localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light') } catch { /* El tema sigue aplicado aunque el navegador no permita guardar preferencias. */ }
  }, [darkMode])

  useEffect(() => {
    const onPop = () => setAdminRoute(window.location.pathname.startsWith('/admin'))
    window.addEventListener('popstate', onPop)
    const verifyStaff = async (session: Session | null) => {
      if (!session || !supabase) { setUserEmail(null); return }
      const { data: authorized, error } = await supabase.rpc('is_staff')
      if (error || authorized !== true) {
        setUserEmail(null)
        await supabase.auth.signOut()
        return
      }
      setUserEmail(session.user.email ?? null)
    }
    if (supabase) supabase.auth.getSession().then(({ data }) => void verifyStaff(data.session))
    const { data } = supabase?.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => void verifyStaff(session), 0)
    }) ?? { data: null }
    return () => {
      window.removeEventListener('popstate', onPop)
      data?.subscription.unsubscribe()
    }
  }, [])

  const goAdmin = () => {
    window.history.pushState({}, '', '/admin')
    setAdminRoute(true)
  }
  const goMenu = () => {
    window.history.pushState({}, '', '/')
    setAdminRoute(false)
  }
  const signOut = async () => {
    if (supabase && userEmail) await supabase.auth.signOut()
    setDemoAdmin(false)
    goMenu()
  }
  const toggleTheme = () => setDarkMode(current => !current)

  if (adminRoute) {
    const authenticated = Boolean(userEmail) || demoAdmin
    return authenticated
      ? <AdminApp email={userEmail ?? 'modo demostración'} onSignOut={signOut} darkMode={darkMode} onToggleTheme={toggleTheme} />
      : <AdminLogin onDemo={() => setDemoAdmin(true)} onBack={goMenu} darkMode={darkMode} onToggleTheme={toggleTheme} />
  }
  return <CustomerApp onAdmin={goAdmin} darkMode={darkMode} onToggleTheme={toggleTheme} />
}

function ThemeToggle({ darkMode, onToggle, className = '' }: { darkMode: boolean; onToggle: () => void; className?: string }) {
  const label = darkMode ? 'Cambiar al modo claro' : 'Activar modo oscuro'
  return <button type="button" className={`theme-toggle ${className}`} onClick={onToggle} aria-label={label} aria-pressed={darkMode} title={label}>
    {darkMode ? <Sun size={17} /> : <Moon size={17} />}
  </button>
}

function AdminLogin({ onDemo, onBack, darkMode, onToggleTheme }: { onDemo: () => void; onBack: () => void; darkMode: boolean; onToggleTheme: () => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const login = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (username.trim().toLowerCase() !== 'admin') {
      setError('El usuario administrador es admin.')
      return
    }
    if (isDemoMode) {
      if (password === 'admin1234') onDemo()
      else setError('Contraseña incorrecta.')
      return
    }
    setLoading(true)
    try {
      const adminEmail = (import.meta.env.VITE_ADMIN_EMAIL as string | undefined)?.trim() || 'admin@restaurante.com'
      const { error: loginError } = await supabase!.auth.signInWithPassword({ email: adminEmail, password })
      if (loginError) setError('No pudimos iniciar sesión. Revisa la contraseña del usuario admin en Supabase.')
      else {
        const { data: authorized, error: authorizationError } = await supabase!.rpc('is_staff')
        if (authorizationError || authorized !== true) {
          setError('La cuenta admin todavía no está habilitada en Supabase.')
          await supabase!.auth.signOut()
        }
      }
    } catch { setError('No pudimos conectar con Supabase. Intenta de nuevo.') }
    finally { setLoading(false) }
  }

  return <main className="login-page">
    <button className="back-link" onClick={onBack}><ArrowLeft size={17} /> Volver al menú</button>
    <ThemeToggle className="login-theme-toggle" darkMode={darkMode} onToggle={onToggleTheme} />
    <section className="login-card">
      <RestaurantEmblem size="large" />
      <span className="eyebrow">MESA LISTA · CAJA</span>
      <h1>Hola de nuevo</h1>
      <p>Ingresa para administrar el menú y revisar las cuentas de tus mesas.</p>
      {isDemoMode ? <div className="demo-notice"><Sparkles size={17} /><span>Demostración local: los cambios se guardan en este navegador. Ingresa con <b>admin</b> / <b>admin1234</b>.</span></div> : null}
      <form onSubmit={login} className="login-form">
        <label>Usuario<input type="text" value={username} onChange={e => setUsername(e.target.value)} placeholder="admin" autoComplete="username" required /></label>
        <label>Contraseña<input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" required /></label>
        {error ? <p className="form-error">{error}</p> : null}
        <button className="button button-primary full" disabled={loading}>{loading ? 'Ingresando…' : 'Iniciar sesión'} <ArrowRight size={16} /></button>
      </form>
      <p className="login-foot"><Settings2 size={14} /> {isDemoMode ? 'Acceso local de demostración.' : 'Acceso administrativo validado con Supabase.'}</p>
    </section>
  </main>
}

function CustomerApp({ onAdmin, darkMode, onToggleTheme }: { onAdmin: () => void; darkMode: boolean; onToggleTheme: () => void }) {
  const query = new URLSearchParams(window.location.search)
  const requestedTable = query.get('mesa')?.toLowerCase() ?? ''
  const [products, setProducts] = useState<Product[]>(() => isDemoMode ? readStore(DEMO_PRODUCTS_KEY, demoProducts) : [])
  const [restaurantProfile, setRestaurantProfile] = useState<RestaurantProfile>(() => isDemoMode ? normalizeRestaurantProfile(readStore(DEMO_RESTAURANT_KEY, DEFAULT_RESTAURANT_PROFILE)) : DEFAULT_RESTAURANT_PROFILE)
  const [table, setTable] = useState<DiningTable | null>(null)
  const [menuLoading, setMenuLoading] = useState(!isDemoMode)
  const [menuError, setMenuError] = useState('')
  const [category, setCategory] = useState('Todo')
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<Record<string, number>>({})
  const [cartOpen, setCartOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [orders, setOrders] = useState<GuestOrder[]>([])
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [toast, setToast] = useState('')

  const refreshAccount = useCallback(async () => {
    if (!table) return
    const token = getGuestToken(table.code)
    if (isDemoMode) {
      const all = readStore<GuestOrder[]>(DEMO_ORDERS_KEY, [])
      setOrders(all.filter(order => order.table_id === table.id && (order as GuestOrder & { guest_token?: string }).guest_token === token).sort((a, b) => b.created_at.localeCompare(a.created_at)))
      return
    }
    const { data, error } = await supabase!.rpc('get_guest_account', { p_table_code: table.code, p_guest_token: token })
    if (!error && data) setOrders(data as GuestOrder[])
  }, [table])

  useEffect(() => {
    const load = async () => {
      if (isDemoMode) {
        const tables = readStore(DEMO_TABLES_KEY, demoTables)
        const found = tables.find(item => item.code === (requestedTable || 'mesa-01') && item.is_active)
        setTable(found ?? (requestedTable ? null : tables[0] ?? null))
        setProducts(readStore(DEMO_PRODUCTS_KEY, demoProducts).filter(item => item.is_available))
        setRestaurantProfile(normalizeRestaurantProfile(readStore(DEMO_RESTAURANT_KEY, DEFAULT_RESTAURANT_PROFILE)))
        setMenuLoading(false)
        return
      }
      const [tableResult, productResult, profileResult] = await Promise.all([
        requestedTable ? supabase!.from('restaurant_tables').select('id,name,code,is_active').eq('code', requestedTable).eq('is_active', true).maybeSingle() : Promise.resolve({ data: null, error: null }),
        supabase!.from('products').select('id,name,description,price,category,image_url,is_available,sort_order').eq('is_available', true).order('sort_order'),
        supabase!.from('restaurant_profile').select(RESTAURANT_PROFILE_FIELDS).eq('id', true).maybeSingle(),
      ])
      if (tableResult.error || productResult.error) setMenuError('No pudimos cargar el menú. Intenta actualizar la página.')
      setTable(tableResult.data as DiningTable | null)
      setProducts(productResult.data ?? [])
      if (profileResult.data) setRestaurantProfile(normalizeRestaurantProfile(profileResult.data as Partial<RestaurantProfile>))
      setMenuLoading(false)
    }
    void load()
  }, [requestedTable])

  useEffect(() => { void refreshAccount() }, [refreshAccount])
  useEffect(() => {
    const timer = window.setInterval(() => { void refreshAccount() }, 15000)
    return () => window.clearInterval(timer)
  }, [refreshAccount])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const categories = useMemo(() => ['Todo', ...Array.from(new Set(products.map(item => item.category)))], [products])
  const filtered = useMemo(() => products.filter(item => (category === 'Todo' || item.category === category) && `${item.name} ${item.description}`.toLowerCase().includes(search.toLowerCase())), [products, category, search])
  const cartCount = Object.values(cart).reduce((sum, count) => sum + count, 0)
  const cartItems = useMemo(() => products.filter(item => cart[item.id]).map(item => ({ ...item, quantity: cart[item.id] })), [products, cart])
  const total = useMemo(() => cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0), [cartItems])
  const changeQuantity = (id: string, diff: number) => setCart(prev => {
    const next = { ...prev, [id]: Math.max(0, (prev[id] ?? 0) + diff) }
    if (!next[id]) delete next[id]
    return next
  })

  const placeOrder = async () => {
    if (!table || cartItems.length === 0) return
    setSending(true)
    try {
      const token = getGuestToken(table.code)
      const payload = cartItems.map(item => ({ product_id: item.id, quantity: item.quantity }))
      if (isDemoMode) {
        const newOrder: GuestOrder & { guest_token: string } = {
          id: crypto.randomUUID(), table_id: table.id, guest_token: token, status: 'pendiente', total,
          note: note.trim() || null, created_at: new Date().toISOString(),
          items: cartItems.map(item => ({ product_id: item.id, product_name: item.name, quantity: item.quantity, unit_price: item.price, subtotal: item.price * item.quantity })),
        }
        localStorage.setItem(DEMO_ORDERS_KEY, JSON.stringify([newOrder, ...readStore<GuestOrder[]>(DEMO_ORDERS_KEY, [])]))
      } else {
        const { error } = await supabase!.rpc('create_guest_order', { p_table_code: table.code, p_guest_token: token, p_items: payload, p_note: note.trim() || null })
        if (error) throw error
      }
      setCart({})
      setNote('')
      await refreshAccount()
      setToast('¡Pedido enviado! Puedes seguir su estado en Mi cuenta.')
      setCartOpen(false)
    } catch {
      setToast('No se pudo enviar el pedido. Intenta nuevamente.')
    } finally { setSending(false) }
  }

  return <div className="customer-app">
    <header className="site-header">
      <a className="brand" href="/" onClick={e => { e.preventDefault(); window.history.pushState({}, '', '/'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
        <RestaurantEmblem customSrc={restaurantProfile.logo_url} alt={restaurantProfile.restaurant_name} /><span className="brand-copy"><strong>{restaurantProfile.restaurant_name}</strong><small>{restaurantProfile.location_label}</small></span>
      </a>
      <nav className="header-nav"><a href="#menu">El menú</a><a href="#nosotros">Nuestra cocina</a></nav>
      <div className="header-actions">
        <span className="table-chip"><span className="status-dot" />{table?.name ?? (requestedTable ? 'Mesa no disponible' : 'Escanea tu QR')}</span>
        <button className="admin-entry" onClick={onAdmin} title="Acceso del administrador"><Settings2 size={16} /><span>Administrador</span></button>
        <button className="account-button" onClick={() => setAccountOpen(true)}><ReceiptText size={18} /><span>Cuenta del pedido</span>{orders.some(order => order.status !== 'pagado' && order.status !== 'cancelado') ? <i className="notification-dot" /> : null}</button>
        <button className="cart-icon-button" aria-label="Abrir carrito" onClick={() => setCartOpen(true)}><ShoppingBag size={19} />{cartCount ? <b>{cartCount}</b> : null}</button>
        <ThemeToggle darkMode={darkMode} onToggle={onToggleTheme} />
      </div>
    </header>

    <main>
      {!table ? <section className="table-prompt"><QrCode size={18} /><span>{requestedTable ? 'Esta mesa no está disponible. Escanea el QR de una mesa activa para hacer tu pedido.' : 'Explora el menú. Para enviar un pedido, escanea el código QR de tu mesa.'}</span></section> : null}
        <section className="hero">
          <div className="hero-copy"><span className="eyebrow"><Leaf size={14} /> {restaurantProfile.hero_eyebrow}</span>
            <h1>{restaurantProfile.hero_title.split('\n').map((line, index) => <span key={`${line}-${index}`}>{index ? <br /> : null}{line}</span>)}</h1>
            <p>{restaurantProfile.hero_description}</p>
            <a className="button button-dark" href="#menu">{restaurantProfile.hero_cta_text} <ArrowDownLeft size={16} /></a>
            <div className="hero-meta"><div className="avatars"><span>👨🏻‍🍳</span><span>🌿</span><span>🍋</span></div><div><strong>{restaurantProfile.hero_meta_title}</strong><small>{restaurantProfile.hero_meta_detail}</small></div><span className="meta-divider" /><div className="open-pill"><span className="status-dot" />{restaurantProfile.hero_open_label}</div></div>
          </div>
          <div className="hero-art"><div className="hero-photo">{restaurantProfile.hero_image_url ? <img src={restaurantProfile.hero_image_url} alt={`Imagen de ${restaurantProfile.restaurant_name}`} fetchPriority="high" decoding="async" /> : <div className="hero-photo-empty"><ImagePlus size={30} /><span>Agrega la foto principal en Administración → Restaurante</span></div>}<div className="photo-label"><span className="photo-label-icon">✦</span><span><strong>{restaurantProfile.hero_image_caption}</strong><small>{restaurantProfile.hero_image_detail}</small></span></div></div><div className="hero-sticker"><span>{restaurantProfile.hero_badge_top}</span><strong>&</strong><span>{restaurantProfile.hero_badge_bottom}</span><i>✳</i></div><span className="art-spark spark-one">✳</span><span className="art-spark spark-two">✦</span></div>
        </section>

        <section id="menu" className="menu-section">
          <div className="section-heading"><div><span className="eyebrow">{restaurantProfile.menu_eyebrow}</span><h2>{restaurantProfile.menu_title}</h2><p>{restaurantProfile.menu_description}</p></div><div className="menu-heading-note"><Clock3 size={17} /><span><strong>{restaurantProfile.prep_title}</strong><small>{restaurantProfile.prep_description}</small></span></div></div>
          <div className="menu-toolbar"><div className="category-list">{categories.map(name => <button key={name} className={`category-pill ${category === name ? 'selected' : ''}`} onClick={() => setCategory(name)}>{name}</button>)}</div><label className="search-field"><Search size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar en el menú" /></label></div>
          {menuLoading ? <div className="loading-state"><span className="spinner" /> Cargando menú…</div> : menuError ? <div className="empty-state"><CircleHelp size={22} /><p>{menuError}</p></div> : filtered.length === 0 ? <div className="empty-state"><Search size={22} /><p>No encontramos platos con esa búsqueda.</p></div> : <div className="product-grid">{filtered.map((item, index) => <article className="product-card" key={item.id}>
            <div className="product-image"><img src={item.image_url || ''} alt={item.name} loading="lazy" decoding="async" onError={e => { e.currentTarget.style.display = 'none' }} /><span className="image-fallback">{['🍝', '🥗', '🍕', '🥤'][index % 4]}</span><span className="product-category">{item.category}</span><button className="add-product" disabled={!table} onClick={() => changeQuantity(item.id, 1)} aria-label={table ? `Agregar ${item.name}` : 'Escanea el QR de tu mesa para pedir'}><Plus size={20} /></button></div>
            <div className="product-info"><div className="product-title-row"><h3>{item.name}</h3><strong>{money(item.price)}</strong></div><p>{item.description}</p>{cart[item.id] ? <div className="inline-quantity"><button onClick={() => changeQuantity(item.id, -1)} aria-label="Quitar uno"><Minus size={14} /></button><b>{cart[item.id]} en tu pedido</b><button onClick={() => changeQuantity(item.id, 1)} aria-label="Agregar uno"><Plus size={14} /></button></div> : <button className="text-add" disabled={!table} onClick={() => changeQuantity(item.id, 1)}>{table ? 'Agregar al pedido' : 'Escanea el QR para pedir'} <Plus size={14} /></button>}</div>
          </article>)}</div>}
        </section>

        <section id="nosotros" className="restaurant-story">
          <div className="restaurant-story-copy"><span className="eyebrow"><ChefHat size={14} /> {restaurantProfile.about_eyebrow}</span><h2>{restaurantProfile.about_title}</h2><p>{restaurantProfile.about_text}</p><div className="restaurant-story-note"><Leaf size={17} /><span>{restaurantProfile.about_caption}</span></div></div>
          <div className="restaurant-gallery">{restaurantProfile.gallery_urls.length ? <div className="restaurant-gallery-grid">{restaurantProfile.gallery_urls.slice(0, 6).map((url, index) => <figure className="restaurant-gallery-card" key={`${url}-${index}`}><img src={url} alt={`Foto de nuestro restaurante ${index + 1}`} loading="lazy" decoding="async" /></figure>)}</div> : <div className="restaurant-gallery-empty"><Store size={28} /><strong>Un espacio para tu restaurante</strong><span>Agrega fotos desde Administración → Restaurante.</span></div>}</div>
        </section>
        <section className="values-strip">{restaurantProfile.highlights.map((item, index) => { const Icon = [Leaf, ChefHat, BadgeCheck][index] ?? Leaf; return <div className="value-item" key={`${item.title}-${index}`}><span className="value-icon"><Icon size={20} /></span><div><strong>{item.title}</strong><small>{item.detail}</small></div></div> })}</section>
    </main>

    <footer className="site-footer"><a className="brand footer-brand" href="#"><RestaurantEmblem size="small" customSrc={restaurantProfile.logo_url} alt={restaurantProfile.restaurant_name} /><span className="brand-copy"><strong>{restaurantProfile.restaurant_name}</strong><small>{restaurantProfile.location_label}</small></span></a><span>{restaurantProfile.footer_text}</span><button onClick={onAdmin}>Acceso de caja <ArrowRight size={14} /></button></footer>

    {cartCount > 0 && !cartOpen ? <button className="floating-cart" onClick={() => setCartOpen(true)}><span className="floating-cart-icon"><ShoppingCart size={19} /><b>{cartCount}</b></span><span>Ver mi pedido</span><strong>{money(total)}</strong><ArrowRight size={17} /></button> : null}
    {cartOpen ? <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) setCartOpen(false) }}><aside className="side-drawer">
      <div className="drawer-heading"><div><span className="eyebrow">{table?.name ?? 'TU MESA'}</span><h2>Tu pedido</h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Cerrar"><X size={20} /></button></div>
      {cartItems.length ? <><div className="drawer-items">{cartItems.map(item => <div className="drawer-item" key={item.id}><div className="drawer-thumb">{item.image_url ? <img src={item.image_url} alt="" /> : '🍽️'}</div><div className="drawer-item-main"><strong>{item.name}</strong><small>{money(item.price)} c/u</small><div className="quantity-control"><button onClick={() => changeQuantity(item.id, -1)}><Minus size={13} /></button><span>{item.quantity}</span><button onClick={() => changeQuantity(item.id, 1)}><Plus size={13} /></button></div></div><b className="drawer-item-price">{money(item.price * item.quantity)}</b></div>)}</div>
        <label className="note-field">Nota para cocina <textarea value={note} onChange={e => setNote(e.target.value)} placeholder="¿Alguna indicación especial? (opcional)" maxLength={240} /></label>
        <div className="drawer-summary"><div><span>Subtotal</span><strong>{money(total)}</strong></div><div><span>Servicio</span><strong>Incluido</strong></div><div className="summary-total"><span>Total</span><strong>{money(total)}</strong></div></div>
        <button className="button button-primary full checkout-button" disabled={sending || !table} onClick={placeOrder}>{sending ? 'Enviando pedido…' : 'Enviar pedido a cocina'} <ArrowRight size={17} /></button><p className="secure-note"><Check size={14} /> El total de tu pedido queda visible en Mi cuenta.</p>
      </> : <div className="empty-cart"><div><ShoppingBag size={25} /></div><h3>Aún no hay platos</h3><p>Explora el menú y agrega algo delicioso.</p><button className="button button-secondary" onClick={() => setCartOpen(false)}>Volver al menú</button></div>}
    </aside></div> : null}
    {accountOpen ? <AccountModal table={table} orders={orders} onClose={() => setAccountOpen(false)} /> : null}
    {toast ? <div className="toast"><Check size={17} />{toast}</div> : null}
  </div>
}

function AccountModal({ table, orders, onClose }: { table: DiningTable | null; orders: GuestOrder[]; onClose: () => void }) {
  const total = orders.filter(order => order.status !== 'pagado' && order.status !== 'cancelado').reduce((sum, order) => sum + Number(order.total), 0)
  return <div className="overlay centered" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="account-modal">
    <div className="modal-heading"><div className="modal-heading-icon"><ReceiptText size={20} /></div><div><span className="eyebrow">{table?.name ?? 'MI CUENTA'}</span><h2>Tu cuenta</h2></div><button className="icon-button" onClick={onClose} aria-label="Cerrar"><X size={20} /></button></div>
    {orders.length ? <><div className="account-open-total"><span>Saldo pendiente</span><strong>{money(total)}</strong><small>El equipo de caja te ayudará con el pago.</small></div><div className="account-orders">{orders.map(order => <article className="account-order" key={order.id}><div className="account-order-top"><span>Pedido · {new Date(order.created_at).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}</span><StatusPill status={order.status} /></div><div className="account-order-items">{order.items.map((item, index) => <div key={`${order.id}-${index}`}><span>{item.quantity} × {item.product_name}</span><strong>{money(item.subtotal)}</strong></div>)}</div>{order.note ? <p className="order-note"><span>Nota:</span> {order.note}</p> : null}<div className="account-order-total"><span>Total del pedido</span><strong>{money(Number(order.total))}</strong></div></article>)}</div></> : <div className="empty-account"><span><FileText size={24} /></span><h3>Aún no tienes pedidos</h3><p>Cuando envíes tu primer pedido, aquí podrás ver los platos y el total de tu cuenta.</p></div>}
    <div className="account-modal-foot"><CreditCard size={16} /><span>Para pagar, solicita la cuenta al personal de caja.</span></div>
  </section></div>
}

function RestaurantEmblem({ size = 'normal', customSrc, alt }: { size?: 'normal' | 'small' | 'large'; customSrc?: string; alt?: string }) {
  return <img className={`restaurant-emblem restaurant-emblem-${size}`} src={customSrc || '/trinidad-18-noviembre.webp'} alt={alt || 'Escudo de Trinidad, 18 de Noviembre'} />
}

function StatusPill({ status }: { status: string }) {
  const labels: Record<string, string> = { pendiente: 'Recibido', preparando: 'En preparación', servido: 'Servido', pagado: 'Pagado', cancelado: 'Cancelado' }
  return <span className={`status-pill status-${status}`}><span />{labels[status] ?? status}</span>
}

type AdminView = 'resumen' | 'menu' | 'restaurante' | 'mesas' | 'cuentas'

function AdminApp({ email, onSignOut, darkMode, onToggleTheme }: { email: string; onSignOut: () => void; darkMode: boolean; onToggleTheme: () => void }) {
  const [view, setView] = useState<AdminView>('resumen')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const menuToggleRef = useRef<HTMLButtonElement>(null)
  const sidebarCloseRef = useRef<HTMLButtonElement>(null)
  const [products, setProducts] = useState<Product[]>(() => readStore(DEMO_PRODUCTS_KEY, demoProducts))
  const [tables, setTables] = useState<DiningTable[]>(() => readStore(DEMO_TABLES_KEY, demoTables))
  const [restaurantProfile, setRestaurantProfile] = useState<RestaurantProfile>(() => normalizeRestaurantProfile(readStore(DEMO_RESTAURANT_KEY, DEFAULT_RESTAURANT_PROFILE)))
  const [restaurantLoading, setRestaurantLoading] = useState(false)
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [orderItems, setOrderItems] = useState<Record<string, OrderItem[]>>({})
  const [loading, setLoading] = useState(!isDemoMode)
  const [editor, setEditor] = useState<Product | 'new' | null>(null)
  const [tableName, setTableName] = useState('')
  const [qrTable, setQrTable] = useState<DiningTable | null>(null)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')

  const reload = useCallback(async () => {
    if (isDemoMode) {
      setProducts(readStore(DEMO_PRODUCTS_KEY, demoProducts))
      setTables(readStore(DEMO_TABLES_KEY, demoTables))
      const demoOrders = readStore<(AdminOrder & { guest_token?: string; items?: OrderItem[] })[]>(DEMO_ORDERS_KEY, [])
      setOrders(demoOrders)
      setOrderItems(Object.fromEntries(demoOrders.map(order => [order.id, order.items ?? []])))
      setLoading(false)
      return
    }
    const [productResult, tableResult, orderResult] = await Promise.all([
      supabase!.from('products').select('id,name,description,price,category,image_url,is_available,sort_order').order('sort_order').order('created_at', { ascending: false }),
      supabase!.from('restaurant_tables').select('id,name,code,is_active,created_at').order('created_at'),
      supabase!.from('orders').select('id,table_id,status,total,note,created_at').order('created_at', { ascending: false }),
    ])
    const orderIds = (orderResult.data ?? []).map(order => order.id)
    const itemResult = orderIds.length
      ? await supabase!.from('order_items').select('id,order_id,product_id,product_name,unit_price,quantity,subtotal,created_at').in('order_id', orderIds)
      : null
    if (productResult.data) setProducts(productResult.data as Product[])
    if (tableResult.data) setTables(tableResult.data as DiningTable[])
    if (orderResult.data) setOrders(orderResult.data as AdminOrder[])
    {
      const grouped = ((itemResult?.data ?? []) as (OrderItem & { order_id: string })[]).reduce<Record<string, OrderItem[]>>((all, item) => {
        const orderItems = all[item.order_id] ?? (all[item.order_id] = [])
        orderItems.push(item)
        return all
      }, {})
      setOrderItems(grouped)
    }
    const firstError = productResult.error || tableResult.error || orderResult.error || itemResult?.error
    if (firstError) setToast('No se pudo actualizar toda la información. Revisa tu conexión.')
    setLoading(false)
  }, [])

  useEffect(() => { void reload() }, [reload])
  useEffect(() => {
    if (!mobileNavOpen) return
    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobileNavOpen(false) }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    sidebarCloseRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
      menuToggleRef.current?.focus()
    }
  }, [mobileNavOpen])
  useEffect(() => {
    if (view !== 'restaurante') return
    let active = true
    const loadProfile = async () => {
      setRestaurantLoading(true)
      if (isDemoMode) {
        if (active) setRestaurantProfile(normalizeRestaurantProfile(readStore(DEMO_RESTAURANT_KEY, DEFAULT_RESTAURANT_PROFILE)))
        if (active) setRestaurantLoading(false)
        return
      }
      const { data, error } = await supabase!.from('restaurant_profile').select(RESTAURANT_PROFILE_FIELDS).eq('id', true).maybeSingle()
      if (!active) return
      if (error) setToast('No se pudo cargar esta sección. Ejecuta el supabase/schema.sql actualizado en el SQL Editor.')
      else if (data) setRestaurantProfile(normalizeRestaurantProfile(data as Partial<RestaurantProfile>))
      setRestaurantLoading(false)
    }
    void loadProfile()
    return () => { active = false }
  }, [view])
  useEffect(() => {
    if (view !== 'cuentas' && view !== 'resumen') return
    const timer = window.setInterval(() => { void reload() }, 15000)
    return () => window.clearInterval(timer)
  }, [view, reload])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const openOrders = orders.filter(order => order.status !== 'pagado' && order.status !== 'cancelado')
  const openBalance = openOrders.reduce((sum, order) => sum + Number(order.total), 0)
  const saveProduct = async (values: Omit<Product, 'id'>, id?: string, imageFile?: File | null) => {
    setSaving(true)
    let uploadedPath: string | null = null
    const previousImageUrl = id ? products.find(product => product.id === id)?.image_url ?? null : null
    try {
      let savedValues = values
      if (imageFile) {
        if (isDemoMode) {
          savedValues = { ...values, image_url: await fileAsDataUrl(imageFile) }
        } else {
          const extension = imageFile.type === 'image/png' ? 'png' : imageFile.type === 'image/webp' ? 'webp' : 'jpg'
          uploadedPath = `dishes/${crypto.randomUUID()}.${extension}`
          const { error: uploadError } = await supabase!.storage.from(DISH_IMAGES_BUCKET).upload(uploadedPath, imageFile, {
            cacheControl: '3600',
            contentType: imageFile.type,
            upsert: false,
          })
          if (uploadError) throw new Error('No se pudo subir la foto. Ejecuta el esquema actualizado de Supabase para crear el depósito de imágenes.')
          const { data: publicImage } = supabase!.storage.from(DISH_IMAGES_BUCKET).getPublicUrl(uploadedPath)
          savedValues = { ...values, image_url: publicImage.publicUrl }
        }
      }

      if (isDemoMode) {
        const current = readStore<Product[]>(DEMO_PRODUCTS_KEY, demoProducts)
        const next: Product[] = id ? current.map(item => item.id === id ? { ...savedValues, id } : item) : [{ ...savedValues, id: crypto.randomUUID() }, ...current]
        localStorage.setItem(DEMO_PRODUCTS_KEY, JSON.stringify(next))
        setProducts(next)
      } else if (id) {
        const { error } = await supabase!.from('products').update(savedValues).eq('id', id)
        if (error) throw error
        await reload()
      } else {
        const { error } = await supabase!.from('products').insert(savedValues)
        if (error) throw error
        await reload()
      }
      const previousPath = getStorageImagePath(previousImageUrl)
      if (!isDemoMode && previousPath && (uploadedPath !== null || savedValues.image_url !== previousImageUrl)) {
        try { await supabase!.storage.from(DISH_IMAGES_BUCKET).remove([previousPath]) } catch { /* El plato ya se guardó; una foto antigua pendiente no debe invalidar el cambio. */ }
      }
      setToast(id ? 'Plato actualizado.' : 'Plato agregado al menú.')
      setEditor(null)
    } catch (error) {
      if (uploadedPath) {
        try { await supabase!.storage.from(DISH_IMAGES_BUCKET).remove([uploadedPath]) } catch { /* El error original se muestra al administrador. */ }
      }
      const quotaError = error instanceof DOMException && error.name === 'QuotaExceededError'
      setToast(quotaError ? 'El almacenamiento local está lleno. Activa Supabase para guardar más fotos.' : error instanceof Error ? error.message : 'No se pudo guardar el plato. Intenta de nuevo.')
    }
    finally { setSaving(false) }
  }

  const saveRestaurant = async (values: RestaurantProfile, images: { logo: File | null; hero: File | null; gallery: File[] }) => {
    setSaving(true)
    const uploadedPaths: string[] = []
    try {
      let nextProfile = { ...values }
      if (isDemoMode) {
        const [logoUrl, heroUrl, ...galleryUrls] = await Promise.all([
          images.logo ? fileAsDataUrl(images.logo) : Promise.resolve(values.logo_url),
          images.hero ? fileAsDataUrl(images.hero) : Promise.resolve(values.hero_image_url),
          ...images.gallery.map(file => fileAsDataUrl(file)),
        ])
        nextProfile = normalizeRestaurantProfile({ ...values, logo_url: logoUrl, hero_image_url: heroUrl, gallery_urls: [...values.gallery_urls, ...galleryUrls] })
        localStorage.setItem(DEMO_RESTAURANT_KEY, JSON.stringify(nextProfile))
        setRestaurantProfile(nextProfile)
      } else {
        const uploadImage = async (file: File) => {
          const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
          const path = `restaurant/${crypto.randomUUID()}.${extension}`
          const { error: uploadError } = await supabase!.storage.from(DISH_IMAGES_BUCKET).upload(path, file, {
            cacheControl: '3600', contentType: file.type, upsert: false,
          })
          if (uploadError) throw new Error('No se pudo subir una foto. Revisa el depósito dish-images en Supabase.')
          uploadedPaths.push(path)
          return supabase!.storage.from(DISH_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl
        }
        const logoUrl = images.logo ? await uploadImage(images.logo) : values.logo_url
        const heroUrl = images.hero ? await uploadImage(images.hero) : values.hero_image_url
        const galleryUrls: string[] = []
        for (const file of images.gallery) galleryUrls.push(await uploadImage(file))
        nextProfile = normalizeRestaurantProfile({ ...values, logo_url: logoUrl, hero_image_url: heroUrl, gallery_urls: [...values.gallery_urls, ...galleryUrls] })
        const { error } = await supabase!.from('restaurant_profile').upsert({ id: true, ...nextProfile }, { onConflict: 'id' })
        if (error) throw new Error('No se pudo guardar. Ejecuta el supabase/schema.sql actualizado en el SQL Editor y vuelve a intentar.')
        setRestaurantProfile(nextProfile)
        const retainedUrls = new Set([nextProfile.logo_url, nextProfile.hero_image_url, ...nextProfile.gallery_urls])
        const previousUrls = [restaurantProfile.logo_url, restaurantProfile.hero_image_url, ...restaurantProfile.gallery_urls]
        const removedPaths = [...new Set(previousUrls.filter(url => url && !retainedUrls.has(url)).map(getStorageImagePath).filter((path): path is string => Boolean(path)))]
        if (removedPaths.length) {
          try { await supabase!.storage.from(DISH_IMAGES_BUCKET).remove(removedPaths) } catch { /* Las fotos que no se pudieron limpiar no afectan el perfil guardado. */ }
        }
      }
      setToast('Información del restaurante guardada.')
    } catch (error) {
      if (uploadedPaths.length) {
        try { await supabase!.storage.from(DISH_IMAGES_BUCKET).remove(uploadedPaths) } catch { /* Se conserva el error original. */ }
      }
      const quotaError = error instanceof DOMException && error.name === 'QuotaExceededError'
      setToast(quotaError ? 'El almacenamiento local está lleno. Prueba con fotos más pequeñas o conecta Supabase.' : error instanceof Error ? error.message : 'No se pudo guardar la información.')
    } finally { setSaving(false) }
  }

  const toggleProduct = async (product: Product) => {
    const nextValue = !product.is_available
    if (isDemoMode) {
      const next = products.map(item => item.id === product.id ? { ...item, is_available: nextValue } : item)
      setProducts(next)
      localStorage.setItem(DEMO_PRODUCTS_KEY, JSON.stringify(next))
    } else {
      const { error } = await supabase!.from('products').update({ is_available: nextValue }).eq('id', product.id)
      if (error) { setToast('No se pudo actualizar la disponibilidad.'); return }
      await reload()
    }
    setToast(nextValue ? 'Plato disponible en el menú.' : 'Plato pausado del menú.')
  }

  const deleteProduct = async (product: Product) => {
    if (!window.confirm(`¿Eliminar “${product.name}” del menú?`)) return
    if (isDemoMode) {
      const next = products.filter(item => item.id !== product.id)
      setProducts(next)
      localStorage.setItem(DEMO_PRODUCTS_KEY, JSON.stringify(next))
    } else {
      const { error } = await supabase!.from('products').delete().eq('id', product.id)
      if (error) { setToast('No se pudo eliminar el plato.'); return }
      const imagePath = getStorageImagePath(product.image_url)
      if (imagePath) {
        try { await supabase!.storage.from(DISH_IMAGES_BUCKET).remove([imagePath]) } catch { /* La foto sobrante no impide borrar el plato. */ }
      }
      await reload()
    }
    setToast('Plato eliminado del menú.')
  }

  const addTable = async (event: FormEvent) => {
    event.preventDefault()
    const name = tableName.trim()
    if (!name) return
    const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const code = `${slug}-${Math.random().toString(36).slice(2, 6)}`
    setSaving(true)
    try {
      if (isDemoMode) {
        const next = [...tables, { id: crypto.randomUUID(), name, code, is_active: true }]
        localStorage.setItem(DEMO_TABLES_KEY, JSON.stringify(next))
        setTables(next)
      } else {
        const { error } = await supabase!.from('restaurant_tables').insert({ name, code, is_active: true })
        if (error) throw error
        await reload()
      }
      setTableName('')
      setToast('Mesa creada. Ya puedes imprimir su QR.')
    } catch { setToast('No se pudo crear la mesa.') }
    finally { setSaving(false) }
  }

  const toggleTable = async (table: DiningTable) => {
    if (isDemoMode) {
      const next = tables.map(item => item.id === table.id ? { ...item, is_active: !item.is_active } : item)
      setTables(next)
      localStorage.setItem(DEMO_TABLES_KEY, JSON.stringify(next))
    } else {
      const { error } = await supabase!.from('restaurant_tables').update({ is_active: !table.is_active }).eq('id', table.id)
      if (error) { setToast('No se pudo actualizar la mesa.'); return }
      await reload()
    }
  }

  const markPaid = async (tableOrders: AdminOrder[]) => {
    const ids = tableOrders.filter(order => order.status !== 'pagado' && order.status !== 'cancelado').map(order => order.id)
    if (!ids.length) return
    if (!window.confirm(`¿Marcar ${ids.length === 1 ? 'este pedido' : `estos ${ids.length} pedidos`} como pagado?`)) return
    if (isDemoMode) {
      const all = readStore<AdminOrder[]>(DEMO_ORDERS_KEY, [])
      const next = all.map(order => ids.includes(order.id) ? { ...order, status: 'pagado' as const } : order)
      localStorage.setItem(DEMO_ORDERS_KEY, JSON.stringify(next))
      await reload()
    } else {
      const { error } = await supabase!.from('orders').update({ status: 'pagado' }).in('id', ids)
      if (error) { setToast('No se pudo cerrar la cuenta.'); return }
      await reload()
    }
    setToast('Cuenta marcada como pagada.')
  }

  const setOrderStatus = async (order: AdminOrder, status: AdminOrder['status']) => {
    if (isDemoMode) {
      const all = readStore<AdminOrder[]>(DEMO_ORDERS_KEY, [])
      localStorage.setItem(DEMO_ORDERS_KEY, JSON.stringify(all.map(item => item.id === order.id ? { ...item, status } : item)))
      await reload()
    } else {
      const { error } = await supabase!.from('orders').update({ status }).eq('id', order.id)
      if (error) { setToast('No se pudo cambiar el estado del pedido.'); return }
      await reload()
    }
  }

  const navItems: { key: AdminView; icon: typeof LayoutDashboard; label: string }[] = [
    { key: 'resumen', icon: LayoutDashboard, label: 'Resumen' },
    { key: 'menu', icon: Utensils, label: 'Menú' },
    { key: 'restaurante', icon: Store, label: 'Restaurante' },
    { key: 'mesas', icon: QrCode, label: 'Mesas y QR' },
    { key: 'cuentas', icon: ReceiptText, label: 'Cuentas' },
  ]

  return <div className={`admin-layout ${mobileNavOpen ? 'mobile-nav-open' : ''}`}>
    {mobileNavOpen ? <button className="admin-sidebar-backdrop" aria-label="Cerrar menú de administración" onClick={() => setMobileNavOpen(false)} /> : null}
    <aside className={`admin-sidebar ${mobileNavOpen ? 'is-open' : ''}`} id="admin-navigation">
      <div className="admin-sidebar-heading"><a className="brand admin-brand" href="/admin"><RestaurantEmblem /><span className="brand-copy"><strong>la mesa</strong><small>TRINIDAD · ADMINISTRACIÓN</small></span></a><button ref={sidebarCloseRef} type="button" className="icon-button admin-sidebar-close" onClick={() => setMobileNavOpen(false)} aria-label="Cerrar menú"><X size={19} /></button></div>
      <div className="sidebar-caption">ADMINISTRACIÓN</div><nav className="admin-nav">{navItems.map(item => <button key={item.key} className={view === item.key ? 'active' : ''} title={item.label} aria-label={item.label} aria-current={view === item.key ? 'page' : undefined} onClick={() => { setView(item.key); setMobileNavOpen(false) }}><item.icon size={18} />{item.label}{item.key === 'cuentas' && openOrders.length ? <span className="nav-count">{openOrders.length}</span> : null}</button>)}</nav>
      <div className="sidebar-help"><div className="help-icon"><CircleHelp size={18} /></div><strong>¿Necesitas ayuda?</strong><span>Configura tu menú y comparte los QR con tus mesas.</span><button onClick={() => { setView('mesas'); setMobileNavOpen(false) }}>Ver mis códigos <ArrowRight size={14} /></button></div>
      <div className="sidebar-user"><span className="user-avatar">{email.slice(0, 1).toUpperCase()}</span><span><strong>{email}</strong><small>Administrador de caja</small></span><button aria-label="Cerrar sesión" title="Cerrar sesión" onClick={onSignOut}><LogOut size={17} /></button></div>
    </aside>
    <main className="admin-main">
      <header className="admin-topbar"><div className="admin-topbar-title"><button ref={menuToggleRef} type="button" className="icon-button admin-mobile-menu-toggle" aria-label="Abrir menú de administración" aria-expanded={mobileNavOpen} aria-controls="admin-navigation" onClick={() => setMobileNavOpen(true)}><MenuIcon size={19} /></button><div><span className="eyebrow">LA MESA · ADMINISTRACIÓN</span><h1>{({ resumen: 'Resumen', menu: 'Tu menú', restaurante: 'Nuestra cocina', mesas: 'Mesas y códigos QR', cuentas: 'Cuentas de las mesas' })[view]}</h1></div></div><div className="admin-top-actions"><span className="today-label"><span className="status-dot" />Servicio activo</span><ThemeToggle darkMode={darkMode} onToggle={onToggleTheme} /><button className="icon-button notification-button" onClick={() => { setView('cuentas'); setMobileNavOpen(false) }} aria-label="Ver cuentas"><Bell size={18} />{openOrders.length ? <i /> : null}</button></div></header>

      {view === 'resumen' ? <DashboardView products={products} tables={tables} orderItems={orderItems} openBalance={openBalance} openOrders={openOrders} loading={loading} onView={setView} onPaid={markPaid} /> : null}
      {view === 'menu' ? <MenuView products={products} loading={loading} onCreate={() => setEditor('new')} onEdit={product => setEditor(product)} onToggle={toggleProduct} onDelete={deleteProduct} /> : null}
      {view === 'restaurante' ? <RestaurantSettingsView profile={restaurantProfile} loading={restaurantLoading} saving={saving} onSave={saveRestaurant} /> : null}
      {view === 'mesas' ? <TablesView tables={tables} tableName={tableName} setTableName={setTableName} addTable={addTable} saving={saving} onToggle={toggleTable} onShowQr={setQrTable} /> : null}
      {view === 'cuentas' ? <AccountsView tables={tables} orders={orders} orderItems={orderItems} loading={loading} onPaid={markPaid} onStatus={setOrderStatus} /> : null}
    </main>
    {editor ? <ProductEditor initial={editor === 'new' ? null : editor} saving={saving} onClose={() => setEditor(null)} onSave={saveProduct} /> : null}
    {qrTable ? <QrModal table={qrTable} onClose={() => setQrTable(null)} /> : null}
    {toast ? <div className="toast admin-toast"><Check size={17} />{toast}</div> : null}
  </div>
}

function DashboardView({ products, tables, orderItems, openBalance, openOrders, loading, onView, onPaid }: {
  products: Product[]; tables: DiningTable[]; orderItems: Record<string, OrderItem[]>; openBalance: number; openOrders: AdminOrder[]; loading: boolean; onView: (view: AdminView) => void; onPaid: (orders: AdminOrder[]) => void
}) {
  const pending = openOrders.filter(order => order.status === 'pendiente').length
  const served = openOrders.filter(order => order.status === 'servido').length
  const activeTables = tables.filter(item => item.is_active).length
  return <div className="admin-content">
    <div className="welcome-banner"><div><span className="eyebrow">LUNES · TU RESTAURANTE</span><h2>Un vistazo a tu servicio <span>✦</span></h2><p>Revisa los pedidos activos y las cuentas abiertas de tus mesas.</p></div><div className="banner-illustration"><div className="banner-orbit orbit-a"/><div className="banner-orbit orbit-b"/><span>🍽️</span><i>✦</i><b>✳</b></div></div>
    <section className="stat-grid"><StatCard label="Saldo por cobrar" value={money(openBalance)} note={`${openOrders.length} pedidos sin cerrar`} icon={CreditCard} tint="green" /><StatCard label="Pedidos por preparar" value={`${pending}`} note="Esperando en cocina" icon={ChefHat} tint="orange" /><StatCard label="Pedidos servidos" value={`${served}`} note="Listos para cobrar" icon={Check} tint="blue" /><StatCard label="Mesas activas" value={`${activeTables}`} note={`${tables.length} mesas registradas`} icon={Table2} tint="purple" /></section>
    <div className="dashboard-columns"><section className="admin-panel recent-panel"><div className="panel-heading"><div><h3>Pedidos recientes</h3><p>Actividad de todas tus mesas</p></div><button className="link-button" onClick={() => onView('cuentas')}>Ver todas <ArrowRight size={15} /></button></div>{loading ? <LoadingLine /> : openOrders.length ? <div className="recent-list">{openOrders.slice(0, 5).map(order => <div className="recent-row" key={order.id}><span className={`order-round-icon order-${order.status}`}><ShoppingBag size={17} /></span><div className="recent-main"><strong>{tables.find(table => table.id === order.table_id)?.name ?? 'Mesa'}</strong><small>{(orderItems[order.id] ?? []).map(item => `${item.quantity}× ${item.product_name}`).join(', ') || 'Pedido recibido'}</small></div><StatusPill status={order.status} /><strong className="recent-total">{money(Number(order.total))}</strong><span className="recent-time">{new Date(order.created_at).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}</span></div>)}</div> : <EmptyAdmin icon={ShoppingBag} title="Sin pedidos pendientes" text="Los nuevos pedidos aparecerán aquí." />}</section>
      <section className="admin-panel quick-panel"><div className="panel-heading"><div><h3>Accesos rápidos</h3><p>Lo más importante, a mano</p></div><span className="quick-star">✦</span></div><button className="quick-action" onClick={() => onView('menu')}><span className="quick-icon quick-menu"><Utensils size={18} /></span><span><strong>Editar el menú</strong><small>{products.filter(item => item.is_available).length} platos disponibles</small></span><ArrowRight size={17} /></button><button className="quick-action" onClick={() => onView('mesas')}><span className="quick-icon quick-qr"><QrCode size={18} /></span><span><strong>Gestionar códigos QR</strong><small>{activeTables} mesas activas</small></span><ArrowRight size={17} /></button><button className="quick-action" onClick={() => onView('cuentas')}><span className="quick-icon quick-bills"><ReceiptText size={18} /></span><span><strong>Revisar cuentas</strong><small>{money(openBalance)} por cobrar</small></span><ArrowRight size={17} /></button></section></div>
    <section className="admin-panel table-summary"><div className="panel-heading"><div><h3>Mesas con cuenta abierta</h3><p>Un resumen rápido de las mesas que necesitan atención.</p></div><button className="link-button" onClick={() => onView('cuentas')}>Ir a cuentas <ArrowRight size={15} /></button></div>{tables.filter(table => openOrders.some(order => order.table_id === table.id)).length ? <div className="summary-table-grid">{tables.filter(table => openOrders.some(order => order.table_id === table.id)).slice(0, 4).map(table => { const tableOrders = openOrders.filter(order => order.table_id === table.id); return <div className="summary-table-card" key={table.id}><div className="summary-table-top"><span className="table-avatar"><Table2 size={17} /></span><StatusPill status={tableOrders.some(order => order.status === 'pendiente') ? 'pendiente' : 'servido'} /></div><strong>{table.name}</strong><small>{tableOrders.length} {tableOrders.length === 1 ? 'pedido' : 'pedidos'}</small><div><span>Saldo</span><b>{money(tableOrders.reduce((sum, order) => sum + Number(order.total), 0))}</b></div><button onClick={() => onPaid(tableOrders)}>Cerrar cuenta <ArrowRight size={14} /></button></div> })}</div> : <EmptyAdmin icon={ReceiptText} title="Todas las cuentas están al día" text="Cuando alguien haga un pedido, aquí podrás ver su cuenta." />}</section>
  </div>
}

function StatCard({ label, value, note, icon: Icon, tint }: { label: string; value: string; note: string; icon: typeof CreditCard; tint: string }) {
  return <article className="stat-card"><div className={`stat-icon ${tint}`}><Icon size={18} /></div><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong><small>{note}</small><span className="stat-deco">✳</span></article>
}

function MenuView({ products, loading, onCreate, onEdit, onToggle, onDelete }: { products: Product[]; loading: boolean; onCreate: () => void; onEdit: (product: Product) => void; onToggle: (product: Product) => void; onDelete: (product: Product) => void }) {
  const categories = Array.from(new Set(products.map(item => item.category)))
  const [activeCategory, setActiveCategory] = useState('Todas')
  const shown = activeCategory === 'Todas' ? products : products.filter(item => item.category === activeCategory)
  return <div className="admin-content"><div className="content-intro"><div><h2>Menú del restaurante</h2><p>Agrega platos, actualiza precios y decide qué está disponible.</p></div><button className="button button-primary" onClick={onCreate}><Plus size={17} /> Agregar plato</button></div>
    <section className="admin-panel menu-admin-panel"><div className="admin-menu-toolbar"><div className="category-list">{['Todas', ...categories].map(name => <button key={name} className={`category-pill ${activeCategory === name ? 'selected' : ''}`} onClick={() => setActiveCategory(name)}>{name}</button>)}</div><span className="menu-count">{products.length} platos en el menú</span></div>
      {loading ? <LoadingLine /> : shown.length ? <div className="admin-product-list">{shown.map(product => <article key={product.id} className={`admin-product-row ${!product.is_available ? 'paused' : ''}`}><div className="admin-product-thumb">{product.image_url ? <img src={product.image_url} alt="" onError={e => { e.currentTarget.style.display = 'none' }} /> : <Utensils size={20} />}</div><div className="admin-product-name"><strong>{product.name}</strong><small>{product.description}</small></div><span className="admin-category-label">{product.category}</span><strong className="admin-product-price">{money(Number(product.price))}</strong><span className={`availability ${product.is_available ? 'available' : ''}`}><i />{product.is_available ? 'Disponible' : 'Pausado'}</span><div className="row-actions"><button title="Editar plato" onClick={() => onEdit(product)}><Pencil size={16} /></button><button title={product.is_available ? 'Pausar plato' : 'Activar plato'} onClick={() => onToggle(product)}><Settings2 size={16} /></button><button title="Eliminar plato" onClick={() => onDelete(product)}><Trash2 size={16} /></button></div></article>)}</div> : <EmptyAdmin icon={Utensils} title="Aún no tienes platos" text="Agrega tu primer plato para comenzar a armar el menú." />}
    </section><div className="menu-tip"><Sparkles size={17} /><span><strong>Un buen menú empieza con una buena descripción.</strong> Cuenta qué hace especial a cada plato para ayudar a tus clientes a elegir.</span></div>
  </div>
}

function TablesView({ tables, tableName, setTableName, addTable, saving, onToggle, onShowQr }: {
  tables: DiningTable[]; tableName: string; setTableName: (value: string) => void; addTable: (event: FormEvent) => void; saving: boolean; onToggle: (table: DiningTable) => void; onShowQr: (table: DiningTable) => void
}) {
  return <div className="admin-content"><div className="content-intro"><div><h2>Tus mesas, siempre conectadas</h2><p>Cada mesa tiene un QR propio que abre el menú y permite identificar los pedidos.</p></div></div>
    <section className="admin-panel add-table-panel"><div className="add-table-icon"><QrCode size={21} /></div><div className="add-table-copy"><strong>Agregar una mesa</strong><small>Al crearla, generaremos su código QR automáticamente.</small></div><form onSubmit={addTable}><input value={tableName} onChange={e => setTableName(e.target.value)} placeholder="Ej. Patio 2" aria-label="Nombre de la mesa" required /><button className="button button-primary" disabled={saving}><Plus size={16} />Crear mesa</button></form></section>
    <div className="table-section-label"><div><h3>Todas las mesas <span>{tables.length}</span></h3><p>Descarga e imprime un código para cada mesa.</p></div><span className="table-key"><QrCode size={15} /> Cada código abre su mesa</span></div>
    {tables.length ? <div className="qr-grid">{tables.map(table => <article className={`qr-card ${!table.is_active ? 'inactive' : ''}`} key={table.id}><div className="qr-card-top"><span className="table-avatar"><Table2 size={17} /></span><span className={`availability ${table.is_active ? 'available' : ''}`}><i />{table.is_active ? 'Activa' : 'Pausada'}</span><button className="dots-button" title="Cambiar estado" onClick={() => onToggle(table)}><Settings2 size={17} /></button></div><div className="qr-illustration"><Suspense fallback={<span className="qr-loading"><span className="spinner" /></span>}><QRCodeSVG value={`${window.location.origin}/?mesa=${encodeURIComponent(table.code)}`} size={96} bgColor="#ffffff" fgColor="#342c24" level="M" /></Suspense></div><h3>{table.name}</h3><span className="qr-table-code">/{table.code}</span><button className="button button-secondary qr-open-button" disabled={!table.is_active} onClick={() => onShowQr(table)}><QrCode size={15} /> Ver e imprimir QR</button></article>)}</div> : <section className="admin-panel"><EmptyAdmin icon={Table2} title="Todavía no has agregado mesas" text="Crea una mesa para generar un código QR y empezar a recibir pedidos." /></section>}
    <div className="qr-hint"><span>✦</span><p><strong>Consejo:</strong> imprime los QR y colócalos sobre cada mesa. Los clientes podrán ver el menú sin instalar ninguna aplicación.</p></div>
  </div>
}

function AccountsView({ tables, orders, orderItems, loading, onPaid, onStatus }: { tables: DiningTable[]; orders: AdminOrder[]; orderItems: Record<string, OrderItem[]>; loading: boolean; onPaid: (orders: AdminOrder[]) => void; onStatus: (order: AdminOrder, status: AdminOrder['status']) => void }) {
  const [showClosed, setShowClosed] = useState(false)
  const visibleOrders = orders.filter(order => showClosed ? order.status === 'pagado' || order.status === 'cancelado' : order.status !== 'pagado' && order.status !== 'cancelado')
  const groups = tables.map(table => ({ table, orders: visibleOrders.filter(order => order.table_id === table.id) })).filter(item => item.orders.length)
  const sumOpen = orders.filter(order => order.status !== 'pagado' && order.status !== 'cancelado').reduce((sum, order) => sum + Number(order.total), 0)
  return <div className="admin-content"><div className="accounts-overview"><div><span className="eyebrow">CUENTAS EN TIEMPO REAL</span><h2>Todo claro, mesa por mesa.</h2><p>Revisa pedidos, actualiza su estado y cierra cada cuenta cuando hayan pagado.</p></div><div className="accounts-overview-total"><span>Saldo abierto</span><strong>{money(sumOpen)}</strong><small>Se actualiza automáticamente</small></div></div>
    <div className="account-filter-row"><div className="category-list"><button className={`category-pill ${!showClosed ? 'selected' : ''}`} onClick={() => setShowClosed(false)}>Abiertas</button><button className={`category-pill ${showClosed ? 'selected' : ''}`} onClick={() => setShowClosed(true)}>Historial pagado</button></div><span className="live-indicator"><span className="status-dot" />Actualización cada 15 s</span></div>
    {loading ? <section className="admin-panel"><LoadingLine /></section> : groups.length ? <div className="account-groups">{groups.map(({ table, orders: tableOrders }) => {
      const due = tableOrders.filter(order => order.status !== 'pagado' && order.status !== 'cancelado').reduce((sum, order) => sum + Number(order.total), 0)
      return <section className="admin-panel account-table-group" key={table.id}><div className="account-table-heading"><div className="account-table-name"><span className="table-avatar"><Table2 size={18} /></span><div><h3>{table.name}</h3><small>{tableOrders.length} {tableOrders.length === 1 ? 'pedido' : 'pedidos'} · {showClosed ? 'Historial pagado' : 'Cuenta abierta'}</small></div></div><div className="account-table-total"><small>{showClosed ? 'Total pagado' : 'Saldo de mesa'}</small><strong>{money(tableOrders.reduce((sum, order) => sum + Number(order.total), 0))}</strong>{!showClosed ? <button className="button button-primary small-button" disabled={!due} onClick={() => onPaid(tableOrders)}>Cerrar cuenta <Check size={14} /></button> : null}</div></div>
        <div className="table-order-list">{tableOrders.map(order => <article className="table-order" key={order.id}><div className="table-order-head"><span className="order-reference">Pedido {order.id.slice(0, 6).toUpperCase()}</span><span className="order-date">{new Date(order.created_at).toLocaleString('es-BO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span><StatusPill status={order.status} /><strong>{money(Number(order.total))}</strong>{!showClosed ? <select className="order-status-select" aria-label="Estado del pedido" value={order.status} onChange={event => onStatus(order, event.target.value as AdminOrder['status'])}><option value="pendiente">Recibido</option><option value="preparando">En preparación</option><option value="servido">Servido</option><option value="pagado">Pagado</option><option value="cancelado">Cancelado</option></select> : null}</div><div className="table-order-items">{(orderItems[order.id] ?? []).map((item, index) => <span key={`${order.id}-${index}`}><b>{item.quantity}×</b> {item.product_name}</span>)}</div>{order.note ? <div className="table-order-note"><span>Nota de cocina:</span> {order.note}</div> : null}</article>)}</div>
      </section>
    })}</div> : <section className="admin-panel"><EmptyAdmin icon={showClosed ? BadgeCheck : ReceiptText} title={showClosed ? 'Aún no hay cuentas pagadas' : 'No hay cuentas abiertas'} text={showClosed ? 'Las cuentas que cierres aparecerán aquí.' : 'Los pedidos de tus clientes aparecerán aquí al instante.'} /></section>}
  </div>
}

type RestaurantTextKey = Exclude<keyof RestaurantProfile, 'gallery_urls' | 'highlights'>

function RestaurantSettingsView({ profile, loading, saving, onSave }: { profile: RestaurantProfile; loading: boolean; saving: boolean; onSave: (profile: RestaurantProfile, images: { logo: File | null; hero: File | null; gallery: File[] }) => void }) {
  const [draft, setDraft] = useState(() => normalizeRestaurantProfile(profile))
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [heroFile, setHeroFile] = useState<File | null>(null)
  const [galleryFiles, setGalleryFiles] = useState<File[]>([])
  const [galleryPreviews, setGalleryPreviews] = useState<string[]>([])
  const [formError, setFormError] = useState('')

  useEffect(() => {
    setDraft(normalizeRestaurantProfile(profile))
    setLogoFile(null)
    setHeroFile(null)
    setGalleryFiles([])
  }, [profile])

  useEffect(() => {
    const urls = galleryFiles.map(file => URL.createObjectURL(file))
    setGalleryPreviews(urls)
    return () => urls.forEach(url => URL.revokeObjectURL(url))
  }, [galleryFiles])

  const setText = (key: RestaurantTextKey, value: string) => setDraft(current => ({ ...current, [key]: value }))
  const textField = (key: RestaurantTextKey, label: string, maxLength = 160) => <label className="restaurant-editor-field" key={key}><span>{label}</span><input value={draft[key]} onChange={event => setText(key, event.target.value)} maxLength={maxLength} /></label>
  const textArea = (key: RestaurantTextKey, label: string, maxLength = 1000, rows = 3, placeholder = '') => <label className="restaurant-editor-field restaurant-editor-field-wide" key={key}><span>{label}</span><textarea value={draft[key]} onChange={event => setText(key, event.target.value)} maxLength={maxLength} rows={rows} placeholder={placeholder} /></label>

  const validImage = (file: File) => {
    const maxBytes = isDemoMode ? 512 * 1024 : 5 * 1024 * 1024
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > maxBytes) {
      setFormError(isDemoMode ? 'Elige una imagen JPG, PNG o WebP de hasta 512 KB en modo demostración.' : 'Elige una imagen JPG, PNG o WebP de hasta 5 MB.')
      return false
    }
    setFormError('')
    return true
  }

  const addPhotos = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    const maxBytes = isDemoMode ? 512 * 1024 : 5 * 1024 * 1024
    const validFiles = files.filter(file => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= maxBytes)
    setFormError(validFiles.length !== files.length ? (isDemoMode ? 'Elige imágenes JPG, PNG o WebP de hasta 512 KB en modo demostración.' : 'Elige imágenes JPG, PNG o WebP de hasta 5 MB.') : '')
    const slots = Math.max(0, 6 - draft.gallery_urls.length - galleryFiles.length)
    if (validFiles.length > slots) setFormError('Puedes mostrar hasta 6 fotos en la galería. Quita una antes de agregar más.')
    setGalleryFiles(current => [...current, ...validFiles.slice(0, slots)])
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    onSave(normalizeRestaurantProfile(draft), { logo: logoFile, hero: heroFile, gallery: galleryFiles })
  }

  return <div className="admin-content restaurant-settings-view">
    <div className="content-intro"><div><h2>Edita el contenido de tu portada</h2><p>Actualiza los textos, la identidad y las imágenes que ven tus clientes. Los platos se editan en “Menú”.</p></div></div>
    <form className="admin-panel restaurant-settings-form" onSubmit={submit}>
      <section className="restaurant-settings-section"><div className="restaurant-settings-section-heading"><Store size={18} /><div><h3>Identidad del restaurante</h3><p>Nombre, ubicación y logo del encabezado.</p></div></div><div className="restaurant-editor-grid">{textField('restaurant_name', 'Nombre del restaurante', 60)}{textField('location_label', 'Ubicación o texto debajo del nombre', 80)}</div><RestaurantImagePicker title="Logo del restaurante" url={draft.logo_url} file={logoFile} disabled={loading || saving} onSelect={file => { if (validImage(file)) setLogoFile(file) }} onClear={() => { setLogoFile(null); setText('logo_url', '') }} /></section>

      <section className="restaurant-settings-section"><div className="restaurant-settings-section-heading"><Sparkles size={18} /><div><h3>Portada principal</h3><p>Título, descripción, imagen y textos sobre la foto.</p></div></div><div className="restaurant-editor-grid">{textField('hero_eyebrow', 'Frase pequeña sobre el título', 100)}{textArea('hero_title', 'Título principal (usa Enter para saltar de línea)', 120, 2)}{textArea('hero_description', 'Descripción principal', 500, 3)}{textField('hero_cta_text', 'Texto del botón de portada', 40)}{textField('hero_open_label', 'Estado o etiqueta de apertura', 30)}<RestaurantImagePicker title="Imagen principal de la portada" url={draft.hero_image_url} file={heroFile} disabled={loading || saving} onSelect={file => { if (validImage(file)) setHeroFile(file) }} onClear={() => { setHeroFile(null); setText('hero_image_url', '') }} />{textField('hero_image_caption', 'Texto sobre la foto', 45)}{textField('hero_image_detail', 'Segunda línea sobre la foto', 45)}{textField('hero_badge_top', 'Etiqueta redonda: primera línea', 22)}{textField('hero_badge_bottom', 'Etiqueta redonda: segunda línea', 22)}{textField('hero_meta_title', 'Texto destacado', 60)}{textField('hero_meta_detail', 'Detalle del texto destacado', 80)}</div></section>

      <section className="restaurant-settings-section"><div className="restaurant-settings-section-heading"><Utensils size={18} /><div><h3>Presentación del menú</h3><p>Título y textos que acompañan la lista de platos.</p></div></div><div className="restaurant-editor-grid">{textField('menu_eyebrow', 'Frase pequeña', 70)}{textField('menu_title', 'Título de la sección', 80)}{textArea('menu_description', 'Descripción de la sección', 300, 2)}{textField('prep_title', 'Texto de preparación', 60)}{textField('prep_description', 'Detalle de preparación', 80)}</div></section>

      <section className="restaurant-settings-section"><div className="restaurant-settings-section-heading"><ChefHat size={18} /><div><h3>Nuestra cocina</h3><p>La historia y las fotos que aparecen en la sección acerca del restaurante.</p></div></div><div className="restaurant-editor-grid">{textField('about_eyebrow', 'Frase pequeña de la sección', 60)}{textField('about_title', 'Título de esta sección', 80)}{textArea('about_text', 'Descripción del restaurante', 3000, 6, 'Cuenta cómo empezó tu restaurante o qué hace especial tu cocina…')}{textField('about_caption', 'Frase al pie de la historia', 100)}</div><div className="restaurant-settings-gallery"><div className="restaurant-settings-gallery-heading"><div><strong>Galería de fotos</strong><small>Hasta 6 imágenes JPG, PNG o WebP.</small></div><label className="photo-picker"><ImagePlus size={15} /> Agregar fotos<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addPhotos} disabled={loading || saving || draft.gallery_urls.length + galleryFiles.length >= 6} /></label></div>
        {draft.gallery_urls.length || galleryFiles.length ? <div className="restaurant-admin-gallery-grid">{draft.gallery_urls.map((url, index) => <figure className="restaurant-admin-photo" key={`${url}-${index}`}><img src={url} alt={`Foto del restaurante ${index + 1}`} /><button type="button" className="restaurant-photo-remove" onClick={() => setDraft(current => ({ ...current, gallery_urls: current.gallery_urls.filter((_, photoIndex) => photoIndex !== index) }))} aria-label={`Quitar foto ${index + 1}`}><X size={15} /></button></figure>)}{galleryFiles.map((file, index) => <figure className="restaurant-admin-photo" key={`${file.name}-${file.lastModified}-${index}`}><img src={galleryPreviews[index] ?? ''} alt={file.name} /><button type="button" className="restaurant-photo-remove" onClick={() => setGalleryFiles(current => current.filter((_, fileIndex) => fileIndex !== index))} aria-label={`Quitar ${file.name}`}><X size={15} /></button><figcaption>Nueva</figcaption></figure>)}</div> : <div className="restaurant-settings-empty"><ImagePlus size={22} /><span>Todavía no agregaste fotos.</span></div>}</div></section>

      <section className="restaurant-settings-section"><div className="restaurant-settings-section-heading"><BadgeCheck size={18} /><div><h3>Mensajes destacados</h3><p>Los tres mensajes que aparecen al final de la portada.</p></div></div><div className="restaurant-editor-grid">{draft.highlights.map((item, index) => <div className="restaurant-highlight-editor" key={index}><label className="restaurant-editor-field"><span>Destacado {index + 1}: título</span><input value={item.title} maxLength={60} onChange={event => setDraft(current => ({ ...current, highlights: current.highlights.map((highlight, currentIndex) => currentIndex === index ? { ...highlight, title: event.target.value } : highlight) }))} /></label><label className="restaurant-editor-field"><span>Destacado {index + 1}: detalle</span><input value={item.detail} maxLength={80} onChange={event => setDraft(current => ({ ...current, highlights: current.highlights.map((highlight, currentIndex) => currentIndex === index ? { ...highlight, detail: event.target.value } : highlight) }))} /></label></div>)}</div></section>

      <section className="restaurant-settings-section"><div className="restaurant-settings-section-heading"><FileText size={18} /><div><h3>Pie de página</h3><p>La frase que aparece al final de la página pública.</p></div></div><div className="restaurant-editor-grid">{textField('footer_text', 'Frase del pie de página', 120)}</div></section>

      {formError ? <p className="form-error">{formError}</p> : null}
      <div className="restaurant-settings-actions"><span>{loading ? 'Cargando información guardada…' : 'Los cambios se reflejarán en la página pública al guardar.'}</span><button className="button button-primary" disabled={loading || saving}>{saving ? 'Guardando…' : 'Guardar todos los cambios'} <Check size={16} /></button></div>
    </form>
  </div>
}

function RestaurantImagePicker({ title, url, file, disabled, onSelect, onClear }: { title: string; url: string; file: File | null; disabled: boolean; onSelect: (file: File) => void; onClear: () => void }) {
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) { setPreview(''); return }
    const objectUrl = URL.createObjectURL(file)
    setPreview(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])
  const currentImage = preview || url
  return <div className="restaurant-single-image"><strong>{title}</strong><div className="restaurant-single-image-row"><div className="restaurant-single-image-preview">{currentImage ? <img src={currentImage} alt={title} /> : <ImagePlus size={22} />}</div><div className="restaurant-single-image-actions"><label className="photo-picker"><Upload size={14} /> {currentImage ? 'Cambiar imagen' : 'Subir imagen'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled} onChange={event => { const selected = event.target.files?.[0]; event.target.value = ''; if (selected) onSelect(selected) }} /></label>{currentImage ? <button type="button" className="photo-remove" onClick={onClear}>Quitar imagen</button> : null}<small>JPG, PNG o WebP · Hasta {isDemoMode ? '512 KB' : '5 MB'}</small></div></div></div>
}

function ProductEditor({ initial, saving, onClose, onSave }: { initial: Product | null; saving: boolean; onClose: () => void; onSave: (values: Omit<Product, 'id'>, id?: string, imageFile?: File | null) => void }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [price, setPrice] = useState(initial?.price?.toString() ?? '')
  const [category, setCategory] = useState(initial?.category ?? 'Platos fuertes')
  const [imageUrl, setImageUrl] = useState(initial?.image_url ?? '')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(initial?.image_url ?? null)
  const [formError, setFormError] = useState('')
  useEffect(() => {
    if (!imageFile) { setPreviewUrl(imageUrl || null); return }
    const localUrl = URL.createObjectURL(imageFile)
    setPreviewUrl(localUrl)
    return () => URL.revokeObjectURL(localUrl)
  }, [imageFile, imageUrl])

  const chooseImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    if (!file) return
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
    const maxBytes = isDemoMode ? 900 * 1024 : 5 * 1024 * 1024
    if (!allowedTypes.includes(file.type)) {
      setFormError('Elige una imagen JPG, PNG o WebP.')
      event.currentTarget.value = ''
      return
    }
    if (file.size > maxBytes) {
      setFormError(isDemoMode ? 'En demostración, la foto puede pesar hasta 900 KB.' : 'La foto puede pesar hasta 5 MB.')
      event.currentTarget.value = ''
      return
    }
    setFormError('')
    setImageFile(file)
    setImageUrl('')
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (Number(price) < 0 || !Number.isFinite(Number(price))) { setFormError('Ingresa un precio válido.'); return }
    onSave({ name: name.trim(), description: description.trim(), price: Number(price), category: category.trim(), image_url: imageUrl.trim() || null, is_available: initial?.is_available ?? true, sort_order: initial?.sort_order ?? 0 }, initial?.id, imageFile)
  }
  return <div className="overlay centered" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
    <section className="form-modal product-editor">
      <div className="modal-heading"><div className="modal-heading-icon"><Utensils size={19} /></div><div><span className="eyebrow">MENÚ DEL RESTAURANTE</span><h2>{initial ? 'Editar plato' : 'Agregar un plato'}</h2></div><button className="icon-button" onClick={onClose} aria-label="Cerrar"><X size={20} /></button></div>
      <form className="editor-form" onSubmit={submit}>
        <label>Nombre del plato<input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Ej. Pasta cremosa" required maxLength={80} /></label>
        <label>Descripción<textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Ingredientes y qué lo hace especial" required maxLength={300} rows={3} /></label>
        <div className="form-two-col">
          <label>Precio (Bs)<input type="number" min="0" step="0.5" value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00" required /></label>
          <label>Categoría<input value={category} onChange={e => setCategory(e.target.value)} placeholder="Platos fuertes" list="category-options" required /><datalist id="category-options"><option value="Entradas" /><option value="Platos fuertes" /><option value="Bebidas" /><option value="Postres" /></datalist></label>
        </div>
        <div className="photo-upload-field">
          <span className="photo-upload-title">Foto del plato <span className="optional-label">OPCIONAL</span></span>
          <div className="photo-upload-control">
            <div className="photo-preview">{previewUrl ? <img src={previewUrl} alt="Vista previa del plato" /> : <ImagePlus size={25} />}</div>
            <div className="photo-upload-actions">
              <label className="photo-picker"><Upload size={15} /><span>{previewUrl ? 'Cambiar foto' : 'Elegir foto'}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} /></label>
              {previewUrl ? <button className="photo-remove" type="button" onClick={() => { setImageFile(null); setImageUrl(''); setFormError('') }}>Quitar foto</button> : null}
              <small>JPG, PNG o WebP · {isDemoMode ? 'máximo 900 KB en demostración' : 'máximo 5 MB'}</small>
            </div>
          </div>
        </div>
        {formError ? <p className="form-error">{formError}</p> : null}
        <div className="modal-actions"><button className="button button-secondary" type="button" onClick={onClose}>Cancelar</button><button className="button button-primary" disabled={saving}>{saving ? 'Guardando…' : initial ? 'Guardar cambios' : 'Agregar al menú'} <ArrowRight size={15} /></button></div>
      </form>
    </section>
  </div>
}

function QrModal({ table, onClose }: { table: DiningTable; onClose: () => void }) {
  const value = `${window.location.origin}/?mesa=${encodeURIComponent(table.code)}`
  return <div className="overlay centered print-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="qr-modal"><button className="icon-button qr-modal-close no-print" onClick={onClose} aria-label="Cerrar"><X size={20} /></button><RestaurantEmblem /><span className="eyebrow">TRINIDAD · MENÚ DIGITAL</span><h2>{table.name}</h2><p>Escanea para ver el menú<br />y pedir desde tu mesa.</p><div className="qr-modal-code"><Suspense fallback={<span className="qr-loading"><span className="spinner" /></span>}><QRCodeSVG value={value} size={232} bgColor="#ffffff" fgColor="#005126" level="H" includeMargin /></Suspense></div><div className="qr-modal-url">{value}</div><div className="qr-modal-actions no-print"><button className="button button-secondary" onClick={() => navigator.clipboard.writeText(value).then(() => window.alert('Enlace copiado.'))}>Copiar enlace</button><button className="button button-primary" onClick={() => window.print()}><QrCode size={16} /> Imprimir este QR</button></div><small className="qr-print-footer">Un buen momento empieza en la mesa.</small></section></div>
}

function LoadingLine() { return <div className="admin-loading"><span className="spinner" /> Cargando información…</div> }
function EmptyAdmin({ icon: Icon, title, text }: { icon: typeof ShoppingBag; title: string; text: string }) { return <div className="empty-admin"><span><Icon size={23} /></span><strong>{title}</strong><p>{text}</p></div> }

export default App


