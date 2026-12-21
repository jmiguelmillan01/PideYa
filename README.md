# PideYa v1.2 — Catálogo Web, WhatsApp, Pantalla de Cocina (KDS), Mini POS y Caja 🍔🔥

Aplicación web **Full-Stack *mobile-first*** pensada para negocios de comidas rápidas y plancha (hamburguesas, perros calientes, salchipapas, picadas, bebidas y adiciones).

Permite a los clientes explorar el menú con fotos reales, personalizar notas para la plancha, armar su carrito persistente y enviar pedidos ordenados directo al **WhatsApp del negocio** con código único (`#PED-XXX`) y total calculado. Al mismo tiempo, ofrece a los administradores un panel completo (`/admin`) para gestionar menú, stock en tiempo real, estado de comandas, **confirmación de pagos** y **cierre de caja diario / semanal**.

---

## ✨ Funcionalidades implementadas

### 1. Módulo Cliente (`/`) — Público, sin registro
- **Catálogo dinámico por categorías y búsqueda en tiempo real (`RF-01`):** Pestañas horizontales deslizables, buscador instantáneo por nombre/descripción y aviso automático si el negocio está cerrado.
- **Adiciones / Extras con precio y notas para la plancha (`RF-02` / `RF-13`):** Modal de detalle con checkboxes de extras (*Tocineta*, *Queso cheddar*, *Papas*, *Salsas*, etc.) que recalculan el precio unitario en vivo, más chips rápidos y notas libres.
- **Carrito persistente (`RF-03`):** Guardado automático en `localStorage`, soporte para el mismo producto con distintas adiciones/notas y barra inferior fija *mobile-first*.
- **Pedidos en Mesa con QR (`RF-14`):** Al escanear un enlace `/?mesa=4`, muestra banner de mesa detectada y prellena automáticamente la opción **En Mesa**.
- **Tarifas de Domicilio por Barrio (`RF-15`):** Selector desplegable de barrios administrables que actualiza el valor del domicilio y el total al instante.
- **Autocompletado de cliente (`RF-19`):** Guarda nombre, teléfono, barrio, dirección y método de pago en `localStorage` tras el primer pedido para compras recurrentes en segundos.
- **Checkout rápido y envío a WhatsApp (`RF-04` / `RF-05`):** Guarda el pedido (`#PED-XXX`) y genera el mensaje estructurado para `wa.me` listando productos, adiciones, notas, barrio o número de mesa y total exacto.

### 2. Módulo Administrador (`/admin`), Cocina (`/admin/cocina`) y Mini POS (`/admin/pos`)
- **Autenticación segura (`RF-06`):** Login con **Supabase Auth** en producción y botón de **Acceso Demo Admin en 1 clic** en Modo Demo Local.
- **CRUD de categorías, productos, fotos y adiciones (`RF-07` / `RF-13`):** Gestión de categorías, productos (con subida de imágenes), extras con precio y asignación de extras por producto.
- **Control rápido de disponibilidad (`RF-08`):** Interruptor instantáneo *Disponible / Agotado* en cada producto.
- **Gestión de comandas y confirmación de pagos (`RF-09` / `RF-11`):** Estados (`Pendiente` → `En preparación` → `Entregado` / `Cancelado`), badges *Pagado / Pendiente de pago*, modal para confirmar o cambiar método de pago (*Efectivo*, *Nequi*, *Daviplata*, *Transferencia*) y opción *Desmarcar pago*.
- **Pantalla de Cocina en Tiempo Real — Mini KDS (`/admin/cocina`, `RF-16`):** Vista oscura de alto contraste para tablet/celular en la plancha con alertas sonoras (`/sounds/bell.wav` + fallback Web Audio), temporizador de espera, extras/notas resaltadas y botón gigante **LISTO**. Conectada a **Supabase Realtime** (y sincronización entre pestañas con `BroadcastChannel` en Modo Demo).
- **Turnos de Caja y Mini POS (`/admin/pos`, `RF-17`):** Apertura y cierre de turnos (`cash_shifts`) con base en efectivo y cuadre esperado (ideal para turnos nocturnos después de medianoche), más vista rápida `/admin/pos` para ventas presenciales en 2 clics.
- **Dashboard de Ventas, Gráficos Recharts y Exportación CSV (`RF-12` / `RF-18`):** Selector (*Turno actual*, *Hoy*, *Ayer*, *Últimos 7 días*, *Elegir día*), gráficos interactivos con **Recharts** (ventas por día y **horas pico**), desglose por método de pago, Top 3 productos y botón **Exportar CSV** compatible con Excel.
- **Configuración, Barrios y Generador de QR para Mesas (`RF-10` / `RF-14` / `RF-15`):** Edición del WhatsApp receptor (normalización automática `57`), CRUD de barrios con tarifas y generador de códigos QR descargables/imprimibles por mesa.
- **PWA instalable (`RF-19`):** `manifest.json` e íconos `192x192` / `512x512` listos para *"Agregar a pantalla de inicio"* en Android e iOS.

---

## 🛠️ Stack Tecnológico

- **Frontend:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4 + Lucide Icons
- **Backend / Base de Datos / Auth / Storage:** Supabase (PostgreSQL + Row Level Security + RPC `create_order_with_items` + Storage bucket `product-images`)
- **Modo Demo Local:** Capa de datos dual en `src/lib/data/repository.ts` que usa `localStorage` automáticamente si no hay credenciales de Supabase configuradas, precargada con menú, fotografías y 6 días de historial de ventas de prueba.
- **Despliegue recomendado:** Vercel (HTTPS automático y plan gratuito).

---

## 📁 Estructura del Proyecto

```text
PideYa/
├── public/images/                         # Fotografías del menú inicial
├── supabase/
│   ├── schema.sql                         # Esquema completo (5 tablas, RLS, RPC, Storage y datos semilla)
│   └── migrations/
│       └── v1_1_daily_sales.sql           # Migración v1.1 (is_paid, paid_at, índice y daviplata)
├── src/
│   ├── app/
│   │   ├── layout.tsx                     # Layout raíz + CartProvider
│   │   ├── globals.css                    # Estilos globales y tema Tailwind v4
│   │   ├── page.tsx                       # Catálogo público (/)
│   │   └── admin/page.tsx                 # Panel administrativo (/admin)
│   ├── components/
│   │   ├── store/
│   │   │   ├── StorefrontClient.tsx       # Catálogo, buscador, categorías y barra fija de carrito
│   │   │   ├── ProductDetailModal.tsx     # Detalle del producto y notas para la plancha
│   │   │   └── CartCheckoutDrawer.tsx     # Carrito, formulario de entrega y envío a WhatsApp
│   │   └── admin/
│   │       ├── AdminLoginView.tsx         # Login con Supabase Auth + Acceso Demo 1 clic
│   │       ├── AdminDashboardClient.tsx   # Panel principal (Pedidos, Ventas, Menú y Configuración)
│   │       ├── ConfirmPaymentModal.tsx    # Modal de confirmación/cambio de método de pago
│   │       ├── TodaySalesView.tsx         # Dashboard de ventas (Hoy, Ayer, 7 días, fecha y Top 3)
│   │       └── ProductFormModal.tsx       # Formulario CRUD de productos con carga de foto
│   ├── context/
│   │   └── CartContext.tsx                # Estado global del carrito con persistencia en localStorage
│   ├── lib/
│   │   ├── data/
│   │   │   ├── demo-seed.ts               # Categorías, productos y 6 días de pedidos demo
│   │   │   └── repository.ts              # Repositorio dual (Supabase <-> localStorage Demo)
│   │   ├── supabase/
│   │   │   └── client.ts                  # Cliente Supabase con detección automática de env vars
│   │   ├── format.ts                      # Formateo COP, fechas/rangos locales y etiquetas
│   │   └── whatsapp.ts                    # Construcción de comandas y URLs wa.me
│   └── types/
│       └── index.ts                       # Tipos TypeScript del dominio
├── .env.example                           # Plantilla de variables de entorno
└── package.json
```

---

## 🚀 Inicio rápido (Modo Demo Local)

No necesitas crear base de datos ni configurar claves para probar toda la aplicación de inmediato.

1. Instala las dependencias:
   ```bash
   npm install
   ```
2. Inicia el servidor de desarrollo:
   ```bash
   npm run dev
   ```
   > **Nota en Windows PowerShell:** Si PowerShell bloquea `npm.ps1`, ejecuta `npm.cmd install` y `npm.cmd run dev`.
3. Abre en tu navegador:
   - **Catálogo público:** `http://localhost:3000`
   - **Panel administrativo:** `http://localhost:3000/admin`
     - Acceso demo en 1 clic o con `admin@pideya.co` / `demo1234`.
     - Para probar pedidos llegando a tu WhatsApp real, ve a `/admin` → **Configuración**, ingresa el número receptor y guarda.

---

## ☁️ Conectar con Supabase (Producción)

1. Crea un proyecto gratuito en [supabase.com](https://supabase.com).
2. En el **SQL Editor** de Supabase:
   - **Instalación nueva:** ejecuta el contenido completo de [`supabase/schema.sql`](supabase/schema.sql). Esto crea las 5 tablas (`categories`, `products`, `orders`, `order_items`, `store_settings`), las políticas **RLS**, la función RPC `create_order_with_items`, el bucket `product-images` y los datos iniciales.
   - **Si ya habías ejecutado la v1.0:** ejecuta [`supabase/migrations/v1_1_daily_sales.sql`](supabase/migrations/v1_1_daily_sales.sql) y luego [`supabase/migrations/v1_2_operations_realtime.sql`](supabase/migrations/v1_2_operations_realtime.sql).
   - **Si ya habías ejecutado la v1.1:** ejecuta únicamente [`supabase/migrations/v1_2_operations_realtime.sql`](supabase/migrations/v1_2_operations_realtime.sql) para agregar adiciones, zonas de domicilio, turnos de caja, mesa QR y Realtime en `orders`.
3. En **Authentication → Users**, crea el usuario administrador (correo y contraseña).
4. Copia `.env.example` como `.env.local` y agrega tus credenciales:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key
   ```
5. Reinicia el servidor (`npm run dev`). Al detectar estas variables, PideYa cambia automáticamente de Modo Demo a Supabase en tiempo real.

---

## 🌐 Despliegue en Vercel

1. Sube este repositorio a GitHub.
2. Importa el proyecto en [vercel.com](https://vercel.com).
3. Configura `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` en **Settings → Environment Variables**.
4. Despliega: tendrás tu enlace público con HTTPS listo para compartir en estados de WhatsApp, Instagram o códigos QR en las mesas.

---

## 🧪 Scripts disponibles

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Levanta el servidor de desarrollo en `http://localhost:3000` |
| `npm run build` | Compila la aplicación optimizada para producción |
| `npm run start` | Ejecuta el build de producción |
| `npm run typecheck` | Verifica tipos de TypeScript (`tsc --noEmit`) |
