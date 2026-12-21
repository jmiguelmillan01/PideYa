export type DeliveryType = "domicilio" | "recoger" | "mesa";
export type PaymentMethod = "efectivo" | "nequi" | "daviplata" | "transferencia";
export type OrderStatus = "pendiente" | "preparando" | "entregado" | "cancelado";
export type OrderSource = "web" | "pos_local";
export type CashShiftStatus = "abierto" | "cerrado";

export interface Category {
  id: string;
  name: string;
  display_order: number;
  created_at: string;
}

export interface Addon {
  id: string;
  name: string;
  price: number;
  is_available: boolean;
  created_at: string;
}

export interface ProductAddonLink {
  product_id: string;
  addon_id: string;
}

export interface SelectedAddon {
  id: string;
  name: string;
  price: number;
}

export interface DeliveryZone {
  id: string;
  neighborhood: string;
  fee: number;
  is_active: boolean;
}

export interface CashShift {
  id: string;
  opened_at: string;
  closed_at: string | null;
  opening_cash: number;
  closing_cash: number | null;
  status: CashShiftStatus;
}

export interface Product {
  id: string;
  category_id: string;
  name: string;
  description: string;
  price: number;
  image_url: string;
  is_available: boolean;
  created_at: string;
}

export interface OrderItem {
  id?: string;
  order_id?: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
  notes?: string | null;
  selected_addons?: SelectedAddon[];
}

export interface Order {
  id: string;
  order_number: number;
  customer_name: string;
  customer_phone: string;
  delivery_type: DeliveryType;
  address: string | null;
  table_number: string | null;
  order_source: OrderSource;
  shift_id: string | null;
  delivery_zone_id: string | null;
  payment_method: PaymentMethod;
  delivery_fee: number;
  total_amount: number;
  status: OrderStatus;
  is_paid: boolean;
  paid_at: string | null;
  created_at: string;
  items: OrderItem[];
}

export interface StoreSettings {
  id: number;
  store_name: string;
  store_tagline: string;
  store_address: string;
  opening_hours: string;
  whatsapp_number: string;
  delivery_fee: number;
  is_open: boolean;
}

export interface CartItem {
  cartItemId: string;
  product: Product;
  quantity: number;
  notes: string;
  selectedAddons: SelectedAddon[];
}

export interface CustomerProfile {
  customer_name: string;
  customer_phone: string;
  delivery_type: DeliveryType;
  delivery_zone_id: string;
  address: string;
  payment_method: PaymentMethod;
}

export interface CreateOrderPayload {
  customer_name: string;
  customer_phone: string;
  delivery_type: DeliveryType;
  address: string | null;
  table_number?: string | null;
  order_source?: OrderSource;
  shift_id?: string | null;
  delivery_zone_id?: string | null;
  is_paid?: boolean;
  payment_method: PaymentMethod;
  delivery_fee: number;
  total_amount: number;
  items: Array<{
    product_id: string;
    product_name: string;
    quantity: number;
    unit_price: number;
    notes: string | null;
    selected_addons: SelectedAddon[];
  }>;
}
