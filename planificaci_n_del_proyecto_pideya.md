# Planificación del Proyecto: PideYa (Catálogo Web con Pedidos por WhatsApp)

## 1. Resumen Ejecutivo y Propuesta de Valor

* **Nombre del Proyecto:** **PideYa**

* **Contexto:** Negocio de comidas rápidas / plancha (hamburguesas, perros calientes, salchipapas, picadas, bebidas, adiciones, etc.).

* **Problema actual:** Los pedidos por WhatsApp suelen llegar desordenados (audios largos, mensajes incompletos sin dirección, sin método de pago o sin aclarar si llevan salsas/cebolla). Esto genera demoras en la atención, errores en la plancha y pérdida de ventas en horas pico.

* **Solución:** **PideYa** es una aplicación web *mobile-first* donde el cliente ve el menú actualizado con fotos reales, arma su pedido con notas/adiciones y, al confirmar, el sistema guarda el pedido en la base de datos y abre automáticamente el WhatsApp del negocio con un **mensaje estructurado y con el total ya calculado**.

* **Beneficio para tus jefes:** Menos errores en cocina/plancha, atención más rápida en horas pico, historial real de pedidos y un menú digital actualizable en segundos (sin pagar comisiones a plataformas externas).

* **Beneficio para tu Hoja de Vida:** Demuestra un desarrollo *Full-Stack* real con autenticación, almacenamiento de imágenes en la nube, base de datos relacional y diseño orientado a conversión.

## 2. Arquitectura y Stack Tecnológico Sugerido

Para mantener los costos en **\$0 USD** durante el despliegue inicial y usar tecnologías muy demandadas en la industria:

* **Frontend:** React o Next.js + Tailwind CSS (rápido, diseño *mobile-first* y excelente experiencia de usuario).

* **Backend y Base de Datos:** Supabase (PostgreSQL + Auth + Storage). Te resuelve en un solo lugar la base de datos relacional, el login seguro del administrador y el almacenamiento de las fotos del menú.

* **Alternativa para imágenes:** Cloudinary (si prefieres optimización automática de peso de imágenes).

* **Despliegue (Hosting):** Vercel (Frontend conectado directamente a tu repositorio de GitHub).

* **Integración de Pedidos:** API de enlaces de WhatsApp (`https://wa.me/57XXXXXXXXXX?text=...`).

## 3. Requisitos del Sistema

### 3.1. Requisitos Funcionales (RF)

#### Módulo Cliente (Público - Sin registro obligatorio)

* **RF-01 (Catálogo y Categorías):** El cliente podrá visualizar los productos activos organizados por categorías (ej. Hamburguesas, Perros, Salchipapas, Bebidas, Adiciones) y buscar por nombre.

* **RF-02 (Detalle y Personalización):** El cliente podrá ver la foto, descripción, precio y agregar notas específicas por producto (ej. *"sin cebolla"*, *"salsa aparte"*, *"término bien asado"*).

* **RF-03 (Carrito de Compras):** El cliente podrá agregar, modificar cantidades o eliminar productos del carrito, viendo el subtotal actualizado en tiempo real. El carrito debe persistir en `localStorage` por si recarga la página.

* **RF-04 (Datos de Entrega):** Antes de finalizar, el cliente llenará un formulario rápido con: Nombre, Teléfono, Tipo de entrega (*Domicilio* o *Recoger en local*), Dirección/Barrio (si es domicilio) y Método de pago (*Efectivo*, *Nequi/Daviplata*, *Transferencia*).

* **RF-05 (Registro y Envío a WhatsApp):** Al presionar "Enviar Pedido por WhatsApp", el sistema deberá:

  1. Guardar el pedido en la base de datos con un código único (ej. `#PED-104`).

  2. Construir el texto codificado para URL con el resumen completo.

  3. Redirigir automáticamente a WhatsApp con el mensaje listo para enviar.

#### Módulo Administrador (Protegido por Login)

* **RF-06 (Autenticación):** Solo usuarios autorizados (dueños/administradores) podrán iniciar sesión con correo y contraseña para acceder al panel `/admin`.

* **RF-07 (Gestión de Categorías y Productos - CRUD):** El administrador podrá crear, editar, eliminar y subir fotos de productos.

* **RF-08 (Control de Disponibilidad Rápida):** El administrador tendrá un interruptor (*switch*) para marcar un producto como **"Agotado / No disponible"** al instante (ideal si se acaba el pan o la carne en medio del turno) sin necesidad de borrarlo.

* **RF-09 (Gestión de Pedidos):** El administrador podrá ver la lista de pedidos entrantes y cambiar su estado: `Pendiente` $\rightarrow$ `En preparación` $\rightarrow$ `Entregado` / `Cancelado`.

* **RF-10 (Configuración del Negocio):** Poder editar el número de WhatsApp receptor, el horario de atención (botón de *Local Abierto / Cerrado*) y el costo base del domicilio.

### 3.2. Requisitos No Funcionales (RNF)

* **RNF-01 (Diseño Mobile-First):** Más del 85% de los clientes pedirán desde el celular. La interfaz debe ser cómoda para usarse con una sola mano (botones grandes, barra inferior de carrito fija).

* **RNF-02 (Rendimiento):** Tiempo de carga inicial menor a 2.5 segundos en redes móviles 4G. Las imágenes deben cargarse optimizadas (formato WebP o comprimidas).

* **RNF-03 (Seguridad):** Uso de políticas RLS (*Row Level Security*) en Supabase para garantizar que cualquier persona pueda leer el catálogo y crear pedidos, pero **solo el administrador autenticado** pueda modificar precios, productos o ver el historial completo de ventas.

* **RNF-04 (Usabilidad):** El flujo desde entrar a la página hasta enviar el pedido por WhatsApp no debe tomar más de 60 segundos ni exigir crear cuentas al cliente.

* **RNF-05 (Disponibilidad):** Desplegado en la nube con HTTPS (certificado SSL gratuito de Vercel) y disponible 24/7.

## 4. Diagramas de Flujo del Sistema

### 4.1. Flujo del Cliente y el Sistema (Proceso de Pedido)

```mermaid
flowchart TD
    A[Cliente entra al link de PideYa] --> B{¿El local está abierto?}
    B -- No --> C[Mostrar aviso de horario de atención]
    B -- Sí --> D[Cargar categorías y productos activos desde DB]
    D --> E[Cliente explora menú y selecciona productos]
    E --> F[Agrega notas ej: sin cebolla y añade al carrito]
    F --> G{¿Desea agregar más?}
    G -- Sí --> E
    G -- No --> H[Abre el Carrito y revisa subtotal]
    H --> I[Llena datos: Nombre, Domicilio/Recoger, Método de pago]
    I --> J[Clic en 'Enviar Pedido por WhatsApp']
    J --> K[Sistema valida campos obligatorios]
    K -- Faltan datos --> I
    K -- Válido --> L[Sistema guarda el pedido en Supabase DB]
    L --> M[Sistema genera código único #PED-XXX y texto formateado]
    M --> N[Redirige a api.whatsapp.com / wa.me con el mensaje listo]
    N --> O[Cliente presiona Enviar en su WhatsApp]
    O --> P[Negocio recibe el pedido ordenado y pasa a la plancha]
```

### 4.2. Flujo del Administrador (Panel de Control)

```mermaid
flowchart TD
    A[Admin ingresa a /admin] --> B{¿Sesión iniciada?}
    B -- No --> C[Pantalla de Login - Supabase Auth]
    C --> D{¿Credenciales válidas?}
    D -- No --> C
    D -- Sí --> E[Dashboard Administrativo de PideYa]
    B -- Sí --> E

    E --> F[Gestión de Menú]
    E --> G[Historial de Pedidos]
    E --> H[Configuración del Local]

    F --> F1[Crear/Editar producto y subir foto a Storage]
    F --> F2[Activar/Desactivar producto agotado]
    G --> G1[Ver detalle del pedido y cambiar estado]
    H --> H1[Abrir/Cerrar local o cambiar número de WhatsApp]
```

## 5. Diseño de Base de Datos (Modelo Relacional)

Este esquema está pensado para PostgreSQL (Supabase):

1. **`categories` (Categorías)**

   * `id` (UUID, PK)

   * `name` (TEXT) — *Ej: Hamburguesas, Perros, Bebidas*

   * `display_order` (INT) — *Para ordenar qué aparece primero*

   * `created_at` (TIMESTAMP)

2. **`products` (Productos)**

   * `id` (UUID, PK)

   * `category_id` (UUID, FK $\rightarrow$ `categories.id`)

   * `name` (TEXT)

   * `description` (TEXT)

   * `price` (NUMERIC)

   * `image_url` (TEXT)

   * `is_available` (BOOLEAN, default `true`)

   * `created_at` (TIMESTAMP)

3. **`orders` (Pedidos)**

   * `id` (UUID, PK)

   * `order_number` (SERIAL / INT único para mostrar como `#101`)

   * `customer_name` (TEXT)

   * `customer_phone` (TEXT)

   * `delivery_type` (TEXT) — *'domicilio' o 'recoger'*

   * `address` (TEXT, nullable)

   * `payment_method` (TEXT) — *'efectivo', 'nequi', 'transferencia'*

   * `total_amount` (NUMERIC)

   * `status` (TEXT, default `'pendiente'`) — *'pendiente', 'preparando', 'entregado', 'cancelado'*

   * `created_at` (TIMESTAMP)

4. **`order_items` (Detalle de cada pedido)**

   * `id` (UUID, PK)

   * `order_id` (UUID, FK $\rightarrow$ `orders.id`)

   * `product_id` (UUID, FK $\rightarrow$ `products.id`)

   * `product_name` (TEXT) — *Se guarda el nombre por si luego se edita el producto*

   * `quantity` (INT)

   * `unit_price` (NUMERIC)

   * `notes` (TEXT, nullable) — *Ej: "Sin salsa de piña"*

5. **`store_settings` (Configuración del negocio)**

   * `id` (INT, PK)

   * `store_name` (TEXT)

   * `whatsapp_number` (TEXT)

   * `delivery_fee` (NUMERIC)

   * `is_open` (BOOLEAN)

## 6. Ejemplo del Mensaje Generado para WhatsApp

Así le llegará el mensaje al celular del negocio desde **PideYa** (claro, sin confusiones y listo para cantar en la plancha):

```text
*NUEVO PEDIDO #104 - PideYa* 🍔🔥
--------------------------
*Cliente:* Carlos Pérez
*Entrega:* Domicilio
*Dirección:* Calle 100 # 45-20, Barrio Centro
*Pago:* Nequi

*DETALLE DEL PEDIDO:*
• 2x Hamburguesa Especial ($18.000 c/u)
  _Nota: 1 sin cebolla, 1 con todo_
• 1x Salchipapa Gratinada ($22.000)
• 2x Gaseosa Personal ($4.000 c/u)

--------------------------
*Subtotal:* $66.000
*Domicilio:* $4.000
*TOTAL A PAGAR: $70.000*
```

## 7. Hoja de Ruta (Roadmap de Desarrollo por Fases)

Para no abrumarte y tener algo funcional rápido, divídelo en 4 fases:

* **Fase 1: Base de datos y Maquetación (Días 1-3)**

  * Crear proyecto en Supabase y configurar las 5 tablas.

  * Crear proyecto en React/Next.js + Tailwind CSS.

  * Diseñar la vista del catálogo *mobile-first* conectada a los datos reales.

* **Fase 2: Carrito y Flujo de WhatsApp (Días 4-6)**

  * Implementar el estado global del carrito (Context API o Zustand) con guardado en `localStorage`.

  * Crear el modal/página de Checkout con el formulario de cliente.

  * Conectar el guardado en `orders` + `order_items` y la redirección a `wa.me`.

* **Fase 3: Panel Administrativo (Días 7-10)**

  * Implementar Login con Supabase Auth y protección de rutas (`/admin`).

  * Construir el CRUD de productos con subida de imágenes a Supabase Storage.

  * Agregar el botón rápido de "Disponible / Agotado" y la vista de historial de pedidos.

* **Fase 4: Pruebas, Pulido y Despliegue (Días 11-14)**

  * Probar todo el flujo desde un celular real (iOS y Android).

  * Desplegar en Vercel y configurar el `README.md` en GitHub con capturas de pantalla.

## 8. Consejos para Presentarlo

### A tus jefes (Propuesta laboral/comercial)

1. **Llévalo funcionando en tu celular:** No les muestres solo la idea en papel; carga 5 o 6 productos reales del negocio con fotos tomadas por ti y haz un pedido de prueba frente a ellos para que vean cómo llega al WhatsApp.

2. **Habla de sus beneficios, no de código:** Diles que ahorra tiempo en horas pico, evita errores en los pedidos de la plancha y que el link se puede poner en el estado de WhatsApp, Instagram y en un código QR pegado en las mesas.

### En tu Hoja de Vida (Portafolio)

* **Título:** *PideYa — Plataforma Web de Catálogo y Pedidos por WhatsApp (Full-Stack)*

* **Descripción sugerida:** *"Desarrollé PideYa, una aplicación web mobile-first para la gestión de pedidos de negocios de comidas rápidas. Implementé un catálogo dinámico con carrito persistente, generación automática de comandas estructuradas vía WhatsApp y un panel administrativo protegido por autenticación para control de inventario, carga de imágenes en la nube y seguimiento de pedidos."*

* **Extra para reclutadores:** Deja un botón de **"Acceso Demo Admin"** en tu portafolio con credenciales de solo lectura o de prueba para que cualquier reclutador pueda ver el panel por dentro sin registrarse.



# Actualización v1.1: Gestión de Ventas Diarias (PideYa)

Este documento detalla los cambios necesarios para agregar el módulo de **Confirmación de Pagos y Resumen Diario de Ventas (Opción 1)** sobre la versión base de **PideYa** que ya tienes desarrollada.

---

## 1. Objetivo de la Actualización
Pasar de un simple historial de pedidos enviados a WhatsApp a un **control real de ingresos diarios**, asegurando que solo los pedidos efectivamente pagados sumen a la caja del día.

---

## 2. Migración de Base de Datos (Supabase / PostgreSQL)

No necesitas borrar ni recrear tus tablas. Solo ejecuta este script en el **SQL Editor** de Supabase para agregar las columnas de control de pago a tu tabla `orders` existente:

```sql
-- 1. Agregar columnas de control de pago a la tabla orders
ALTER TABLE orders 
ADD COLUMN IF NOT EXISTS is_paid BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ NULL;

-- 2. (Opcional) Índice para acelerar las consultas de ventas por fecha
CREATE INDEX IF NOT EXISTS idx_orders_paid_at ON orders (paid_at) WHERE is_paid = true;
```

> **Nota sobre RLS (Seguridad):** Si ya tienes una política de `UPDATE` en `orders` para usuarios autenticados (administradores), no necesitas crear una nueva. Si aún no la tienes, asegúrate de permitir que el admin pueda actualizar `is_paid`, `paid_at` y `payment_method`.

---

## 3. Nuevos Requisitos de la Versión 1.1

* **RF-11 (Confirmación de Pago):** En la lista de pedidos del panel `/admin`, cada pedido no pagado mostrará un botón **"Marcar como Pagado"**. Al presionarlo:
  1. Permite confirmar o cambiar el método de pago (por si el cliente dijo *Efectivo* en la web pero pagó por *Nequi* al recibir).
  2. Actualiza `is_paid = true` y guarda la fecha/hora actual en `paid_at`.
  3. Opcionalmente, permite revertir el estado ("Desmarcar pago") en caso de error humano.
* **RF-12 (Dashboard "Ventas de Hoy"):** Nueva pestaña o sección en `/admin` que consulta únicamente los pedidos donde `is_paid = true` y `paid_at` corresponde al día actual, mostrando:
  1. **Total Vendido Hoy ($):** Suma de `total_amount`.
  2. **Pedidos Confirmados:** Conteo total de pedidos pagados.
  3. **Desglose por Método de Pago:** Total en Efectivo, Nequi, Daviplata y Transferencia.
  4. **Top 3 Productos del Día:** Los productos más vendidos hoy (calculado desde `order_items` de los pedidos pagados).

---

## 4. Flujo de la Actualización

```mermaid
flowchart TD
    A[Pedido entra desde WhatsApp] --> B[Guardado en DB: is_paid = false]
    B --> C[Admin ve el pedido en /admin]
    C --> D{¿Cliente pagó el pedido?}
    D -- No / Cancelado --> E[Queda en is_paid = false - No suma a caja]
    D -- Sí --> F[Admin clic en 'Marcar como Pagado']
    F --> G[Confirma método de pago: Efectivo / Nequi / etc.]
    G --> H[DB actualiza: is_paid = true, paid_at = NOW]
    H --> I[Pestaña 'Ventas de Hoy' recalcula KPIs automáticamente]
```

---

## 5. Checklist de Implementación en tu Código Actual

### Paso 1: Actualizar la tabla/lista de Pedidos (`/admin/orders`)
* Agrega una etiqueta visual (badge) en cada pedido:
  * 🟢 **Pagado** (`is_paid === true`)
  * 🟡 **Pendiente de pago** (`is_paid === false`)
* Agrega el botón **"Marcar como Pagado"** que dispare el `UPDATE` en Supabase:
  ```javascript
  const { error } = await supabase
    .from('orders')
    .update({
      is_paid: true,
      paid_at: new Date().toISOString(),
      payment_method: selectedMethod // por si cambió el método de pago
    })
    .eq('id', orderId);
  ```

### Paso 2: Cuidado con la Zona Horaria (Muy importante en Colombia)
Supabase guarda las fechas en **UTC**. Si filtras "hoy" usando UTC directo, a las **7:00 PM (hora Colombia)** el sistema creerá que ya es mañana y te reiniciará las ventas en pleno turno de la noche.
* **Solución en el Frontend:** Calcula el inicio y fin del día en hora local (`America/Bogota`, UTC-5) antes de hacer la consulta a Supabase:
  ```javascript
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  const { data: todaySales } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('is_paid', true)
    .gte('paid_at', startOfDay.toISOString())
    .lte('paid_at', endOfDay.toISOString());
  ```

### Paso 3: Construir la vista "Ventas de Hoy"
Con el arreglo `todaySales` que te devuelve la consulta anterior, calcula en el frontend:
1. **Total del día:** `todaySales.reduce((acc, order) => acc + Number(order.total_amount), 0)`
2. **Desglose por método de pago:** Agrupar sumando `total_amount` según `order.payment_method`.
3. **Top 3 productos:** Recorrer los `order_items` de `todaySales`, sumar `quantity` por `product_name`, ordenar de mayor a menor y tomar los primeros 3 (`.slice(0, 3)`).

### Paso 4: Prueba Rápida
1. Crea 2 pedidos de prueba desde el catálogo.
2. Marca solo **1 como pagado** en Efectivo y deja el otro pendiente.
3. Verifica que en **"Ventas de Hoy"** solo aparezca el monto del pedido pagado y que el total en Efectivo coincida exacto.