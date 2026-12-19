-- ============================================================================
-- PideYa v1.1 — Migración: Gestión de Ventas Diarias y Confirmación de Pagos
-- Ejecuta este script en el SQL Editor de Supabase sobre tu base existente.
-- ============================================================================

-- 1. Agregar columnas de control de pago a la tabla orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS is_paid BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ NULL;

-- 2. Ampliar los métodos de pago permitidos para incluir Daviplata por separado
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_payment_method_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method IN ('efectivo', 'nequi', 'daviplata', 'transferencia'));

-- 3. Índice parcial para acelerar consultas de "Ventas de Hoy"
CREATE INDEX IF NOT EXISTS idx_orders_paid_at
  ON public.orders (paid_at)
  WHERE is_paid = true;
