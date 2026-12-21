# Actualización v1.2: Mejoras Operativas, Conversión y Tiempo Real (PideYa)

Este documento planifica la evolución de **PideYa** a su versión **v1.2**, enfocada en aumentar el ticket promedio del negocio, agilizar la operación en la plancha durante horas pico y profesionalizar el control de caja.

---

## 1. Resumen de Mejoras Incluidas

1. **Adiciones y Modificadores con Precio:** Permitir que el cliente agregue extras (tocineta, queso, papas, salsas especiales) que sumen automáticamente al subtotal.
2. **Pedidos en Mesa con Código QR:** Soporte para consumo en el local con generador de QR desde `/admin`.
3. **Autocompletado de Cliente:** Guardar los datos frecuentes del cliente en `localStorage` para pedidos recurrentes más rápidos.
4. **Tarifas de Domicilio por Barrio:** Reemplazar la tarifa fija única por un selector de barrios con costo exacto.
5. **Pantalla de Cocina en Tiempo Real (Mini KDS):** Vista `/admin/cocina` conectada a Supabase Realtime con alerta sonora para la plancha.
6. **Turnos de Caja, Mini POS y Exportación:** Apertura/cierre de caja (ideal para turnos que pasan de medianoche), registro rápido de ventas presenciales y descarga de reporte en CSV.
7. **PWA (Progressive Web App):** Instalación del panel administrativo como app en el celular del dueño/administrador.

---

## 2. Nuevos Requisitos Funcionales (RF)

* **RF-13 (Adiciones por Producto):** El administrador podrá crear adiciones con nombre y precio (ej. *Tocineta +$3.000*) y asociarlas a productos o categorías. El cliente podrá marcar múltiples adiciones al agregar un producto al carrito.
* **RF-14 (Consumo en Mesa y QR):** El formulario de checkout añadirá la opción `mesa` (solicitando el número de mesa). Si el cliente entra por un enlace como `/?mesa=4`, el campo se prellenará automáticamente.
* **RF-15 (Tarifas por Barrio):** En el checkout (si elige `domicilio`), el cliente seleccionará su barrio de una lista desplegable administrable, actualizando el total al instante.
* **RF-16 (Pantalla de Cocina - Mini KDS):** Nueva ruta `/admin/cocina` que escucha en tiempo real nuevos pedidos en estado `pendiente` o `preparando`. Muestra tarjetas grandes con productos, adiciones y notas resaltadas, además de un botón **"Listo"** que actualiza el estado.
* **RF-17 (Turnos de Caja y Mini POS):** El administrador podrá abrir y cerrar turnos de caja (`cash_shifts`) para agrupar ventas por jornada real y no solo por fecha calendario. Además, podrá registrar pedidos presenciales desde `/admin/pos` con 2 clics.
* **RF-18 (Exportación y Analíticas):** Botón para exportar las ventas del turno o rango de fechas en formato `.csv`, acompañado de gráficos básicos (ventas por día de la semana y horas pico).
* **RF-19 (Autocompletado y PWA):** Guardar nombre, teléfono y dirección del cliente en `localStorage` tras su primer pedido. Configurar `manifest.json` para instalar PideYa en Android/iOS.

---

## 3. Migración de Base de Datos (Supabase / PostgreSQL)

Ejecuta este script en el **SQL Editor** de Supabase para soportar las nuevas funcionalidades sin afectar los datos existentes:

```sql
-- 1. Tabla de adiciones / extras
CREATE TABLE IF NOT EXISTS addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  price NUMERIC NOT NULL DEFAULT 0,
  is_available BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Relación muchos a muchos entre productos y adiciones
CREATE TABLE IF NOT EXISTS product_addons (
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  addon_id UUID REFERENCES addons(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, addon_id)
);

-- 3. Tabla de barrios y tarifas de domicilio
CREATE TABLE IF NOT EXISTS delivery_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  neighborhood TEXT NOT NULL,
  fee NUMERIC NOT NULL DEFAULT 0,
  is_active BOOLEAN DEFAULT true
);

-- 4. Tabla de turnos de caja (apertura y cierre real)
CREATE TABLE IF NOT EXISTS cash_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opened_at TIMESTAMPTZ DEFAULT now(),
  closed_at TIMESTAMPTZ NULL,
  opening_cash NUMERIC DEFAULT 0,
  closing_cash NUMERIC NULL,
  status TEXT DEFAULT 'abierto' -- 'abierto' | 'cerrado'
);

-- 5. Actualización de tabla orders (mesa, turno, origen y zona)
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS table_number TEXT NULL,
ADD COLUMN IF NOT EXISTS order_source TEXT DEFAULT 'web', -- 'web' | 'pos_local'
ADD COLUMN IF NOT EXISTS shift_id UUID REFERENCES cash_shifts(id) NULL,
ADD COLUMN IF NOT EXISTS delivery_zone_id UUID REFERENCES delivery_zones(id) NULL;

-- 6. Actualización de order_items para guardar las adiciones elegidas en JSON
ALTER TABLE order_items
ADD COLUMN IF NOT EXISTS selected_addons JSONB DEFAULT '[]'::jsonb;

-- 7. Habilitar Realtime en la tabla orders para la Pantalla de Cocina (KDS)
ALTER PUBLICATION supabase_realtime ADD TABLE orders;
```

---

## 4. Flujo de la Pantalla de Cocina en Tiempo Real (Mini KDS)

```mermaid
flowchart TD
    A[Cliente envía pedido en Web o Admin registra en POS] --> B[Inserción en tabla orders de Supabase]
    B --> C[Supabase Realtime emite evento INSERT]
    C --> D[Pantalla /admin/cocina recibe el pedido al instante]
    D --> E[Reproduce sonido de alerta y muestra tarjeta grande]
    E --> F[Planchero prepara producto revisando adiciones y notas]
    F --> G[Planchero presiona 'Listo para entregar']
    G --> H[Actualiza estado a 'entregado' y limpia la tarjeta]
```

---

## 5. Checklist de Implementación por Fases (v1.2)

### Fase A: Conversión y Experiencia del Cliente
- [ ] Crear CRUD de **Adiciones** y **Barrios** en `/admin`.
- [ ] Actualizar el modal de producto en el catálogo para mostrar checkboxes de adiciones y recalcular el precio unitario.
- [ ] Actualizar el formato del mensaje de WhatsApp para listar las adiciones debajo de cada producto.
- [ ] Agregar lectura de parámetro `?mesa=X` en la URL y guardar datos del cliente en `localStorage`.

### Fase B: Operación en Plancha (Mini KDS)
- [ ] Crear la vista `/admin/cocina` con diseño de alto contraste (ideal para una tablet o celular en la cocina).
- [ ] Suscribirse a los cambios de `orders` usando `supabase.channel('kitchen-orders')`.
- [ ] Agregar un archivo de audio corto (`/sounds/bell.mp3`) que suene al entrar un nuevo pedido (requiere un botón inicial de *"Activar sonido"* por políticas del navegador).

### Fase C: Caja, Mini POS y Reportes
- [ ] Crear botón **"Abrir Turno"** / **"Cerrar Turno"** en `/admin` y asociar el `shift_id` activo a cada pedido pagado.
- [ ] Construir la vista rápida `/admin/pos` con botones grandes de productos para registrar ventas presenciales.
- [ ] Agregar botón **"Exportar CSV"** en el resumen del turno y una pestaña de gráficos con `Recharts` (ventas por día y hora pico).

### Fase D: PWA
- [ ] Agregar `manifest.json` e íconos de la app (`192x192` y `512x512`) en la carpeta `public/`.
- [ ] Verificar la opción *"Agregar a pantalla de inicio"* desde un celular Android y iOS.