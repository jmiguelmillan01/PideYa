import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { sanitizeWhatsAppNumber } from "@/lib/whatsapp";
import { getTodayLocalBounds } from "@/lib/format";
import {
  DEFAULT_STORE_SETTINGS,
  DEMO_ADMIN_EMAIL,
  DEMO_ADMIN_PASS,
  DEMO_CATEGORIES,
  DEMO_HISTORICAL_ORDERS,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
} from "@/lib/data/demo-seed";
import type {
  Category,
  CreateOrderPayload,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  StoreSettings,
} from "@/types";

const STORAGE_KEYS = {
  categories: "pideya_demo_categories_v1",
  products: "pideya_demo_products_v1",
  orders: "pideya_demo_orders_v1",
  settings: "pideya_demo_settings_v1",
  demoSession: "pideya_demo_admin_session_v1",
  nextOrderNum: "pideya_demo_next_order_num_v1",
  historySeeded: "pideya_demo_history_seeded_v1_1",
} as const;

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      window.localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isDemoMode(): boolean {
  return !isSupabaseConfigured;
}

export interface CatalogSnapshot {
  categories: Category[];
  products: Product[];
  settings: StoreSettings;
}

export async function fetchCatalog(): Promise<CatalogSnapshot> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const categories = readStorage<Category[]>(
      STORAGE_KEYS.categories,
      DEMO_CATEGORIES
    ).sort((a, b) => a.display_order - b.display_order);
    const products = readStorage<Product[]>(STORAGE_KEYS.products, DEMO_PRODUCTS);
    const settings = readStorage<StoreSettings>(
      STORAGE_KEYS.settings,
      DEFAULT_STORE_SETTINGS
    );
    return { categories, products, settings };
  }

  const [catRes, prodRes, setRes] = await Promise.all([
    supabase
      .from("categories")
      .select("*")
      .order("display_order", { ascending: true }),
    supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: true }),
    supabase.from("store_settings").select("*").eq("id", 1).maybeSingle(),
  ]);

  if (catRes.error) throw new Error(catRes.error.message);
  if (prodRes.error) throw new Error(prodRes.error.message);
  if (setRes.error) throw new Error(setRes.error.message);

  return {
    categories: (catRes.data ?? []) as Category[],
    products: (prodRes.data ?? []).map((p) => ({
      ...p,
      price: Number(p.price),
    })) as Product[],
    settings: setRes.data
      ? {
          ...DEFAULT_STORE_SETTINGS,
          ...setRes.data,
          delivery_fee: Number(setRes.data.delivery_fee),
        }
      : DEFAULT_STORE_SETTINGS,
  };
}

export async function createOrder(payload: CreateOrderPayload): Promise<Order> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const orders = readStorage<Order[]>(STORAGE_KEYS.orders, DEMO_ORDERS);
    const maxExisting = orders.reduce(
      (max, o) => Math.max(max, o.order_number),
      104
    );
    const storedNext = readStorage<number>(
      STORAGE_KEYS.nextOrderNum,
      maxExisting + 1
    );
    const orderNumber = Math.max(storedNext, maxExisting + 1);
    const newOrder: Order = {
      id: generateId("ord"),
      order_number: orderNumber,
      customer_name: payload.customer_name,
      customer_phone: payload.customer_phone,
      delivery_type: payload.delivery_type,
      address: payload.address,
      payment_method: payload.payment_method,
      delivery_fee: payload.delivery_fee,
      total_amount: payload.total_amount,
      status: "pendiente",
      is_paid: false,
      paid_at: null,
      created_at: new Date().toISOString(),
      items: payload.items.map((item) => ({
        id: generateId("item"),
        product_id: item.product_id,
        product_name: item.product_name,
        quantity: item.quantity,
        unit_price: item.unit_price,
        notes: item.notes,
      })),
    };
    writeStorage(STORAGE_KEYS.orders, [newOrder, ...orders]);
    writeStorage(STORAGE_KEYS.nextOrderNum, orderNumber + 1);
    return newOrder;
  }

  const { data, error } = await supabase.rpc("create_order_with_items", {
    p_customer_name: payload.customer_name,
    p_customer_phone: payload.customer_phone,
    p_delivery_type: payload.delivery_type,
    p_address: payload.address,
    p_payment_method: payload.payment_method,
    p_delivery_fee: payload.delivery_fee,
    p_total_amount: payload.total_amount,
    p_items: payload.items,
  });

  if (error) throw new Error(error.message);

  const result = data as {
    id: string;
    order_number: number;
    created_at: string;
  };

  return {
    id: result.id,
    order_number: result.order_number,
    customer_name: payload.customer_name,
    customer_phone: payload.customer_phone,
    delivery_type: payload.delivery_type,
    address: payload.address,
    payment_method: payload.payment_method,
    delivery_fee: payload.delivery_fee,
    total_amount: payload.total_amount,
    status: "pendiente",
    is_paid: false,
    paid_at: null,
    created_at: result.created_at,
    items: payload.items,
  };
}

// ============================================================================
// AUTENTICACIÓN ADMINISTRADOR (RF-06)
// ============================================================================
export interface AdminUser {
  email: string;
  isDemo: boolean;
}

export async function getAdminSession(): Promise<AdminUser | null> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const email = readStorage<string | null>(STORAGE_KEYS.demoSession, null);
    return email ? { email, isDemo: true } : null;
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { email: data.user.email ?? "admin", isDemo: false };
}

export async function signInAdmin(
  email: string,
  password: string
): Promise<AdminUser> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    if (
      email.trim().toLowerCase() === DEMO_ADMIN_EMAIL &&
      password === DEMO_ADMIN_PASS
    ) {
      writeStorage(STORAGE_KEYS.demoSession, DEMO_ADMIN_EMAIL);
      return { email: DEMO_ADMIN_EMAIL, isDemo: true };
    }
    throw new Error(
      `Credenciales inválidas. En modo demo usa ${DEMO_ADMIN_EMAIL} / ${DEMO_ADMIN_PASS}`
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error || !data.user) {
    throw new Error(error?.message || "No se pudo iniciar sesión");
  }

  return { email: data.user.email ?? email, isDemo: false };
}

export async function signOutAdmin(): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STORAGE_KEYS.demoSession);
    }
    return;
  }
  await supabase.auth.signOut();
}

// ============================================================================
// ADMIN CRUD: CATEGORÍAS (RF-07)
// ============================================================================
export async function saveCategory(
  input: { id?: string; name: string; display_order: number }
): Promise<Category> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const categories = readStorage<Category[]>(
      STORAGE_KEYS.categories,
      DEMO_CATEGORIES
    );
    if (input.id) {
      const updated = categories.map((c) =>
        c.id === input.id
          ? { ...c, name: input.name.trim(), display_order: input.display_order }
          : c
      );
      writeStorage(STORAGE_KEYS.categories, updated);
      const found = updated.find((c) => c.id === input.id)!;
      return found;
    }
    const created: Category = {
      id: generateId("cat"),
      name: input.name.trim(),
      display_order: input.display_order,
      created_at: new Date().toISOString(),
    };
    writeStorage(STORAGE_KEYS.categories, [...categories, created]);
    return created;
  }

  if (input.id) {
    const { data, error } = await supabase
      .from("categories")
      .update({ name: input.name.trim(), display_order: input.display_order })
      .eq("id", input.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as Category;
  }

  const { data, error } = await supabase
    .from("categories")
    .insert({ name: input.name.trim(), display_order: input.display_order })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as Category;
}

export async function deleteCategory(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const categories = readStorage<Category[]>(
      STORAGE_KEYS.categories,
      DEMO_CATEGORIES
    );
    const products = readStorage<Product[]>(STORAGE_KEYS.products, DEMO_PRODUCTS);
    writeStorage(
      STORAGE_KEYS.categories,
      categories.filter((c) => c.id !== id)
    );
    writeStorage(
      STORAGE_KEYS.products,
      products.filter((p) => p.category_id !== id)
    );
    return;
  }

  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ============================================================================
// ADMIN CRUD: PRODUCTOS & IMÁGENES (RF-07, RF-08)
// ============================================================================
export async function saveProduct(input: {
  id?: string;
  category_id: string;
  name: string;
  description: string;
  price: number;
  image_url: string;
  is_available: boolean;
}): Promise<Product> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const products = readStorage<Product[]>(STORAGE_KEYS.products, DEMO_PRODUCTS);
    if (input.id) {
      const updated = products.map((p) =>
        p.id === input.id
          ? {
              ...p,
              category_id: input.category_id,
              name: input.name.trim(),
              description: input.description.trim(),
              price: Number(input.price),
              image_url: input.image_url,
              is_available: input.is_available,
            }
          : p
      );
      writeStorage(STORAGE_KEYS.products, updated);
      return updated.find((p) => p.id === input.id)!;
    }
    const created: Product = {
      id: generateId("prod"),
      category_id: input.category_id,
      name: input.name.trim(),
      description: input.description.trim(),
      price: Number(input.price),
      image_url: input.image_url || "/images/hamburguesa-especial.jpg",
      is_available: input.is_available,
      created_at: new Date().toISOString(),
    };
    writeStorage(STORAGE_KEYS.products, [created, ...products]);
    return created;
  }

  const record = {
    category_id: input.category_id,
    name: input.name.trim(),
    description: input.description.trim(),
    price: Number(input.price),
    image_url: input.image_url,
    is_available: input.is_available,
  };

  if (input.id) {
    const { data, error } = await supabase
      .from("products")
      .update(record)
      .eq("id", input.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { ...data, price: Number(data.price) } as Product;
  }

  const { data, error } = await supabase
    .from("products")
    .insert(record)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return { ...data, price: Number(data.price) } as Product;
}

export async function toggleProductAvailability(
  id: string,
  is_available: boolean
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const products = readStorage<Product[]>(STORAGE_KEYS.products, DEMO_PRODUCTS);
    writeStorage(
      STORAGE_KEYS.products,
      products.map((p) => (p.id === id ? { ...p, is_available } : p))
    );
    return;
  }

  const { error } = await supabase
    .from("products")
    .update({ is_available })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteProduct(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const products = readStorage<Product[]>(STORAGE_KEYS.products, DEMO_PRODUCTS);
    writeStorage(
      STORAGE_KEYS.products,
      products.filter((p) => p.id !== id)
    );
    return;
  }

  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 800;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/webp", 0.8));
      };
      img.onerror = () => reject(new Error("No se pudo leer la imagen"));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error("Error al leer el archivo"));
    reader.readAsDataURL(file);
  });
}

export async function uploadProductImage(file: File): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return compressImageToDataUrl(file);
  }

  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const filePath = `menu/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await supabase.storage
    .from("product-images")
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
    });

  if (error) throw new Error(`Error subiendo imagen: ${error.message}`);

  const { data } = supabase.storage
    .from("product-images")
    .getPublicUrl(filePath);
  return data.publicUrl;
}

// ============================================================================
// ADMIN: PEDIDOS Y CONTROL DE PAGOS (RF-09, RF-11, RF-12)
// ============================================================================
function normalizeOrderRow(row: {
  id: string;
  order_number: number;
  customer_name: string;
  customer_phone: string;
  delivery_type: Order["delivery_type"];
  address: string | null;
  payment_method: PaymentMethod;
  delivery_fee?: number | null;
  total_amount: number;
  status: OrderStatus;
  is_paid?: boolean | null;
  paid_at?: string | null;
  created_at: string;
  order_items?: Array<{
    id: string;
    order_id: string;
    product_id: string | null;
    product_name: string;
    quantity: number;
    unit_price: number;
    notes: string | null;
  }>;
  items?: Order["items"];
}): Order {
  const rawItems = row.order_items ?? row.items ?? [];
  return {
    id: row.id,
    order_number: row.order_number,
    customer_name: row.customer_name,
    customer_phone: row.customer_phone,
    delivery_type: row.delivery_type,
    address: row.address,
    payment_method: row.payment_method,
    delivery_fee: Number(row.delivery_fee ?? 0),
    total_amount: Number(row.total_amount),
    status: row.status,
    is_paid: Boolean(row.is_paid),
    paid_at: row.paid_at ?? null,
    created_at: row.created_at,
    items: rawItems.map((item) => ({
      ...item,
      unit_price: Number(item.unit_price),
    })),
  };
}

function readDemoOrdersWithHistory(): Order[] {
  const existing = readStorage<Order[]>(STORAGE_KEYS.orders, DEMO_ORDERS);
  if (typeof window !== "undefined") {
    const seeded = window.localStorage.getItem(STORAGE_KEYS.historySeeded);
    if (!seeded) {
      const existingIds = new Set(existing.map((o) => o.id));
      const missingHistorical = DEMO_HISTORICAL_ORDERS.filter(
        (h) => !existingIds.has(h.id)
      );
      const merged = [...existing, ...missingHistorical];
      writeStorage(STORAGE_KEYS.orders, merged);
      window.localStorage.setItem(STORAGE_KEYS.historySeeded, "1");
      return merged;
    }
  }
  return existing;
}

export async function fetchOrders(): Promise<Order[]> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const orders = readDemoOrdersWithHistory();
    return orders
      .map((o) => normalizeOrderRow(o))
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  }

  const { data, error } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => normalizeOrderRow(row));
}

export async function fetchPaidOrdersByRange(
  start: Date,
  end: Date
): Promise<Order[]> {
  const supabase = getSupabaseClient();

  if (!supabase) {
    const orders = readDemoOrdersWithHistory().map((o) => normalizeOrderRow(o));
    const startMs = start.getTime();
    const endMs = end.getTime();

    return orders
      .filter((o) => {
        if (!o.is_paid || !o.paid_at) return false;
        const paidMs = new Date(o.paid_at).getTime();
        return paidMs >= startMs && paidMs <= endMs;
      })
      .sort(
        (a, b) =>
          new Date(b.paid_at ?? b.created_at).getTime() -
          new Date(a.paid_at ?? a.created_at).getTime()
      );
  }

  const { data, error } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .eq("is_paid", true)
    .gte("paid_at", start.toISOString())
    .lte("paid_at", end.toISOString())
    .order("paid_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => normalizeOrderRow(row));
}

export async function fetchTodayPaidOrders(): Promise<Order[]> {
  const { start, end } = getTodayLocalBounds();
  return fetchPaidOrdersByRange(start, end);
}

export async function markOrderPaid(
  orderId: string,
  paymentMethod: PaymentMethod
): Promise<{ paid_at: string; payment_method: PaymentMethod }> {
  const paidAt = new Date().toISOString();
  const supabase = getSupabaseClient();

  if (!supabase) {
    const orders = readStorage<Order[]>(STORAGE_KEYS.orders, DEMO_ORDERS);
    writeStorage(
      STORAGE_KEYS.orders,
      orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              is_paid: true,
              paid_at: paidAt,
              payment_method: paymentMethod,
            }
          : o
      )
    );
    return { paid_at: paidAt, payment_method: paymentMethod };
  }

  const { error } = await supabase
    .from("orders")
    .update({
      is_paid: true,
      paid_at: paidAt,
      payment_method: paymentMethod,
    })
    .eq("id", orderId);

  if (error) throw new Error(error.message);
  return { paid_at: paidAt, payment_method: paymentMethod };
}

export async function unmarkOrderPaid(orderId: string): Promise<void> {
  const supabase = getSupabaseClient();

  if (!supabase) {
    const orders = readStorage<Order[]>(STORAGE_KEYS.orders, DEMO_ORDERS);
    writeStorage(
      STORAGE_KEYS.orders,
      orders.map((o) =>
        o.id === orderId ? { ...o, is_paid: false, paid_at: null } : o
      )
    );
    return;
  }

  const { error } = await supabase
    .from("orders")
    .update({
      is_paid: false,
      paid_at: null,
    })
    .eq("id", orderId);

  if (error) throw new Error(error.message);
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const orders = readStorage<Order[]>(STORAGE_KEYS.orders, DEMO_ORDERS);
    writeStorage(
      STORAGE_KEYS.orders,
      orders.map((o) => (o.id === orderId ? { ...o, status } : o))
    );
    return;
  }

  const { error } = await supabase
    .from("orders")
    .update({ status })
    .eq("id", orderId);
  if (error) throw new Error(error.message);
}

// ============================================================================
// ADMIN: CONFIGURACIÓN DEL NEGOCIO (RF-10)
// ============================================================================
export async function updateStoreSettings(
  settings: StoreSettings
): Promise<StoreSettings> {
  const supabase = getSupabaseClient();
  const normalized: StoreSettings = {
    ...settings,
    id: 1,
    delivery_fee: Math.max(0, Number(settings.delivery_fee) || 0),
    whatsapp_number: sanitizeWhatsAppNumber(settings.whatsapp_number),
  };

  if (!supabase) {
    writeStorage(STORAGE_KEYS.settings, normalized);
    return normalized;
  }

  const { data, error } = await supabase
    .from("store_settings")
    .upsert(normalized, { onConflict: "id" })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  return {
    ...normalized,
    ...data,
    delivery_fee: Number(data.delivery_fee),
  };
}
