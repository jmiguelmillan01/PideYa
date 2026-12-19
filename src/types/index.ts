export type DeliveryType = "domicilio" | "recoger";
export type PaymentMethod = "efectivo" | "nequi" | "daviplata" | "transferencia";
export type OrderStatus = "pendiente" | "preparando" | "entregado" | "cancelado";

export interface Category {
  id: string;
  name: string;
  display_order: number;
  created_at: string;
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
}

export interface Order {
  id: string;
  order_number: number;
  customer_name: string;
  customer_phone: string;
  delivery_type: DeliveryType;
  address: string | null;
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
}

export interface CreateOrderPayload {
  customer_name: string;
  customer_phone: string;
  delivery_type: DeliveryType;
  address: string | null;
  payment_method: PaymentMethod;
  delivery_fee: number;
  total_amount: number;
  items: Array<{
    product_id: string;
    product_name: string;
    quantity: number;
    unit_price: number;
    notes: string | null;
  }>;
}
