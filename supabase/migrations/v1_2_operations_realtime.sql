-- ============================================================================
-- PideYa v1.2 — Migración: Adiciones, Mesas QR, Barrios, KDS Realtime,
--               Turnos de Caja y Mini POS
-- Ejecuta este script en el SQL Editor de Supabase sobre tu base existente.
-- ============================================================================

-- 1. Tabla de adiciones / extras
CREATE TABLE IF NOT EXISTS public.addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  price NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (price >= 0),
  is_available BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Relación muchos a muchos entre productos y adiciones
CREATE TABLE IF NOT EXISTS public.product_addons (
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  addon_id UUID NOT NULL REFERENCES public.addons(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, addon_id)
);

CREATE INDEX IF NOT EXISTS idx_product_addons_product ON public.product_addons(product_id);
CREATE INDEX IF NOT EXISTS idx_product_addons_addon ON public.product_addons(addon_id);

-- 3. Tabla de barrios y tarifas de domicilio
CREATE TABLE IF NOT EXISTS public.delivery_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  neighborhood TEXT NOT NULL,
  fee NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (fee >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Tabla de turnos de caja (apertura y cierre real)
CREATE TABLE IF NOT EXISTS public.cash_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ NULL,
  opening_cash NUMERIC(12, 0) NOT NULL DEFAULT 0,
  closing_cash NUMERIC(12, 0) NULL,
  status TEXT NOT NULL DEFAULT 'abierto' CHECK (status IN ('abierto', 'cerrado'))
);

CREATE INDEX IF NOT EXISTS idx_cash_shifts_status ON public.cash_shifts(status);

-- 5. Actualización de tabla orders (mesa, turno, origen y zona)
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_delivery_type_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_delivery_type_check
  CHECK (delivery_type IN ('domicilio', 'recoger', 'mesa'));

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS table_number TEXT NULL,
  ADD COLUMN IF NOT EXISTS order_source TEXT NOT NULL DEFAULT 'web' CHECK (order_source IN ('web', 'pos_local')),
  ADD COLUMN IF NOT EXISTS shift_id UUID REFERENCES public.cash_shifts(id) ON DELETE SET NULL NULL,
  ADD COLUMN IF NOT EXISTS delivery_zone_id UUID REFERENCES public.delivery_zones(id) ON DELETE SET NULL NULL;

CREATE INDEX IF NOT EXISTS idx_orders_shift_id ON public.orders(shift_id);

-- 6. Actualización de order_items para guardar las adiciones elegidas en JSON
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS selected_addons JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 7. Row Level Security para nuevas tablas
ALTER TABLE public.addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_shifts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read addons" ON public.addons;
CREATE POLICY "Public can read addons"
  ON public.addons FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin can manage addons" ON public.addons;
CREATE POLICY "Admin can manage addons"
  ON public.addons FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Public can read product_addons" ON public.product_addons;
CREATE POLICY "Public can read product_addons"
  ON public.product_addons FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin can manage product_addons" ON public.product_addons;
CREATE POLICY "Admin can manage product_addons"
  ON public.product_addons FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Public can read delivery_zones" ON public.delivery_zones;
CREATE POLICY "Public can read delivery_zones"
  ON public.delivery_zones FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin can manage delivery_zones" ON public.delivery_zones;
CREATE POLICY "Admin can manage delivery_zones"
  ON public.delivery_zones FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Admin can manage cash_shifts" ON public.cash_shifts;
CREATE POLICY "Admin can manage cash_shifts"
  ON public.cash_shifts FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- 8. Actualizar RPC segura para soportar mesa, zona, origen, turno y adiciones
CREATE OR REPLACE FUNCTION public.create_order_with_items(
  p_customer_name text,
  p_customer_phone text,
  p_delivery_type text,
  p_address text,
  p_payment_method text,
  p_delivery_fee numeric,
  p_total_amount numeric,
  p_items jsonb,
  p_table_number text DEFAULT NULL,
  p_order_source text DEFAULT 'web',
  p_shift_id uuid DEFAULT NULL,
  p_delivery_zone_id uuid DEFAULT NULL,
  p_is_paid boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id uuid;
  v_order_number int;
  v_created_at timestamptz;
  v_paid_at timestamptz;
  v_item jsonb;
BEGIN
  IF p_is_paid THEN
    v_paid_at := now();
  ELSE
    v_paid_at := NULL;
  END IF;

  INSERT INTO public.orders (
    customer_name,
    customer_phone,
    delivery_type,
    address,
    payment_method,
    delivery_fee,
    total_amount,
    status,
    is_paid,
    paid_at,
    table_number,
    order_source,
    shift_id,
    delivery_zone_id
  )
  VALUES (
    p_customer_name,
    p_customer_phone,
    p_delivery_type,
    NULLIF(TRIM(COALESCE(p_address, '')), ''),
    p_payment_method,
    COALESCE(p_delivery_fee, 0),
    p_total_amount,
    'pendiente',
    COALESCE(p_is_paid, false),
    v_paid_at,
    NULLIF(TRIM(COALESCE(p_table_number, '')), ''),
    COALESCE(NULLIF(TRIM(COALESCE(p_order_source, '')), ''), 'web'),
    p_shift_id,
    p_delivery_zone_id
  )
  RETURNING id, order_number, created_at
  INTO v_order_id, v_order_number, v_created_at;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_name,
      quantity,
      unit_price,
      notes,
      selected_addons
    )
    VALUES (
      v_order_id,
      NULLIF(v_item->>'product_id', '')::uuid,
      v_item->>'product_name',
      (v_item->>'quantity')::int,
      (v_item->>'unit_price')::numeric,
      NULLIF(TRIM(COALESCE(v_item->>'notes', '')), ''),
      COALESCE(v_item->'selected_addons', '[]'::jsonb)
    );
  END LOOP;

  RETURN jsonb_build_object(
    'id', v_order_id,
    'order_number', v_order_number,
    'created_at', v_created_at,
    'paid_at', v_paid_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_order_with_items TO anon, authenticated;

-- 9. Habilitar Realtime en la tabla orders para la Pantalla de Cocina (KDS)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 10. Datos semilla iniciales para barrios y adiciones (si están vacías)
INSERT INTO public.delivery_zones (neighborhood, fee, is_active)
SELECT neighborhood, fee, true
FROM (VALUES
  ('Barrio Centro', 3000),
  ('Cabecera', 4000),
  ('Sotomayor', 4000),
  ('San Alonso', 4500),
  ('La Concordia', 5000),
  ('Conucos / Provenza', 6000)
) AS v(neighborhood, fee)
WHERE NOT EXISTS (SELECT 1 FROM public.delivery_zones);

INSERT INTO public.addons (name, price, is_available)
SELECT name, price, true
FROM (VALUES
  ('Tocineta ahumada extra', 3500),
  ('Queso cheddar fundido', 3000),
  ('Huevo frito a la plancha', 2500),
  ('Carne artesanal extra (150g)', 7000),
  ('Papas a la francesa (porción)', 5000),
  ('Salsa de la casa extra', 1500)
) AS v(name, price)
WHERE NOT EXISTS (SELECT 1 FROM public.addons);
