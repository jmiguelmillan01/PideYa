# PideYa — Catálogo Web, Pedidos por WhatsApp y Control de Ventas Diarias 🍔🔥

Aplicación web **Full-Stack *mobile-first*** pensada para negocios de comidas rápidas y plancha (hamburguesas, perros calientes, salchipapas, picadas, bebidas y adiciones).

Permite a los clientes explorar el menú con fotos reales, personalizar notas para la plancha, armar su carrito persistente y enviar pedidos ordenados directo al **WhatsApp del negocio** con código único (`#PED-XXX`) y total calculado. Al mismo tiempo, ofrece a los administradores un panel completo (`/admin`) para gestionar menú, stock en tiempo real, estado de comandas, **confirmación de pagos** y **cierre de caja diario / semanal**.

---

## ✨ Funcionalidades implementadas

### 1. Módulo Cliente (`/`) — Público, sin registro
- **Catálogo dinámico por categorías y búsqueda en tiempo real (`RF-01`):** Pestañas horizontales deslizables, buscador instantáneo por nombre/descripción y aviso automático si el negocio está cerrado.
- **Personalización para la plancha (`RF-02`):** Modal de detalle con foto, descripción, chips rápidos (*Sin cebolla*, *Sin salsas*, *Salsa aparte*, *Bien asado*, *Sin tomate*, *Con todo*) y campo de notas libres.
- **Carrito persistente (`RF-03`):** Guardado automático en `localStorage`, soporte para el mismo producto con notas distintas (ej. 1 hamburguesa sin cebolla y 1 con todo) y barra inferior fija diseñada para usar con una sola mano (*mobile-first*).
- **Checkout rápido y envío a WhatsApp (`RF-04` / `RF-05`):**
  - Selección de entrega (*Domicilio* con tarifa configurable o *Recoger en local*).
  - Selección de método de pago (*Efectivo*, *Nequi*, *Daviplata* o *Transferencia*).
  - Registro automático del pedido en base de datos con consecutivo `#PED-XXX`.
  - Redirección a `https://wa.me/...` con mensaje estructurado, vista previa y botón para copiar el texto.

### 2. Módulo Administrador (`/admin`) — Protegido por login
- **Autenticación segura (`RF-06`):** Inicio de sesión con **Supabase Auth** en producción, y botón de **Acceso Demo Admin en 1 clic** cuando corre en Modo Demo Local.
- **CRUD de categorías, productos y fotos (`RF-07`):** Crear, editar y eliminar categorías y productos, con carga de imágenes a **Supabase Storage** (o compresión local en WebP cuando se usa el Modo Demo).
- **Control rápido de disponibilidad (`RF-08`):** Interruptor instantáneo *Disponible / Agotado* en cada producto para reaccionar en segundos durante horas pico sin borrar ítems.
- **Gestión de comandas y confirmación de pagos (`RF-09` / `RF-11`):**
  - Flujo de estados: `Pendiente` → `En preparación` → `Entregado` / `Cancelado`.
  - Filtros combinados por estado del pedido y estado de pago (*Todos*, *Sin pagar*, *Pagados*).
  - Badges visuales (**Pagado** con hora de cobro / **Pendiente de pago**).
  - Modal **Marcar como Pagado** que permite confirmar o cambiar el método de pago real (por ejemplo, si el cliente pidió *Efectivo* en la web pero pagó por *Nequi* al recibir) y opción **Desmarcar pago** en caso de error.
  - Enlace directo al WhatsApp del cliente desde cada pedido.
- **Dashboard de Ventas Diarias y Multi-día (`RF-12` — v1.1):**
  - Contabiliza **únicamente pedidos confirmados como pagados** (`is_paid = true`) respetando la zona horaria local (`America/Bogota`, evitando reinicios prematuros a las 7:00 PM UTC).
  - Selector de período: **Hoy**, **Ayer**, **Últimos 7 días** y **Elegir día** (selector de fecha).
  - **KPIs de caja:** Total vendido, pedidos confirmados y ticket promedio.
  - **Gráfico de barras de 7 días + tabla comparativa día por día** con *drill-down* en 1 clic para inspeccionar el cierre de cualquier jornada.
  - **Desglose por método de pago** (*Efectivo*, *Nequi*, *Daviplata* y *Transferencia*) con monto, cantidad de pedidos y porcentaje.
  - **Top 3 Productos más vendidos** del período y listado auditable de pagos confirmados.
- **Configuración del negocio (`RF-10`):**
  - Switch rápido global **Local Abierto / Cerrado**.
  - Edición en vivo del nombre del local, frase principal, dirección, horario, tarifa base de domicilio y **número de WhatsApp receptor** (con normalización automática del indicativo `57` para Colombia y vista previa `wa.me/...`).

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
   - **Si ya habías ejecutado la v1.0:** ejecuta únicamente [`supabase/migrations/v1_1_daily_sales.sql`](supabase/migrations/v1_1_daily_sales.sql) para agregar el control de pagos y ventas diarias sin perder datos.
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
