import type { DiningTable, Product } from './types'

export const demoProducts: Product[] = [
  { id: 'p1', name: 'Pasta cremosa', description: 'Fettuccine, crema de parmesano y hierbas frescas.', price: 48, category: 'Platos fuertes', image_url: 'https://images.unsplash.com/photo-1551183053-bf91a1d81141?auto=format&fit=crop&w=1000&q=85', is_available: true },
  { id: 'p2', name: 'Hamburguesa de la casa', description: 'Carne a la parrilla, queso, cebolla caramelizada y papas.', price: 56, category: 'Platos fuertes', image_url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1000&q=85', is_available: true },
  { id: 'p3', name: 'Pizza margarita', description: 'Tomate, mozzarella fresca y albahaca sobre masa artesanal.', price: 62, category: 'Platos fuertes', image_url: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=1000&q=85', is_available: true },
  { id: 'p4', name: 'Ensalada de temporada', description: 'Hojas frescas, palta, tomates y vinagreta cítrica.', price: 38, category: 'Entradas', image_url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1000&q=85', is_available: true },
  { id: 'p5', name: 'Limonada de hierbabuena', description: 'Limón recién exprimido, hierbabuena y un toque de jengibre.', price: 16, category: 'Bebidas', image_url: 'https://images.unsplash.com/photo-1513558161293-cdaf765edfd7?auto=format&fit=crop&w=1000&q=85', is_available: true },
  { id: 'p6', name: 'Cheesecake de frutos rojos', description: 'Cheesecake suave con frutos rojos de estación.', price: 24, category: 'Postres', image_url: 'https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=1000&q=85', is_available: true },
]

export const demoTables: DiningTable[] = [
  { id: 't1', name: 'Mesa 01', code: 'mesa-01', is_active: true },
  { id: 't2', name: 'Mesa 02', code: 'mesa-02', is_active: true },
  { id: 't3', name: 'Mesa 03', code: 'mesa-03', is_active: true },
  { id: 't4', name: 'Terraza 01', code: 'terraza-01', is_active: true },
]

