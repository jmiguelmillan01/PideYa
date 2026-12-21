import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { sanitizeWhatsAppNumber } from "@/lib/whatsapp";
import { getTodayLocalBounds } from "@/lib/format";
import {
  DEFAULT_STORE_SETTINGS,
  DEMO_ADDONS,
  DEMO_ADMIN_EMAIL,
  DEMO_ADMIN_PASS,
  DEMO_CASH_SHIFTS,
  DEMO_CATEGORIES,
  DEMO_DELIVERY_ZONES,
  DEMO_HISTORICAL_ORDERS,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_PRODUCT_ADDONS,
} from "@/lib/data/demo-seed";
import type {
  Addon,
  CashShift,
  Category,
  CreateOrderPayload,
  CustomerProfile,
  DeliveryZone,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductAddonLink,
  SelectedAddon,
  StoreSettings,
} from "@/types";

const STORAGE_KEYS = {
  categories: "pideya_demo_categories_v1",
  products: "pideya_demo_products_v1",
  addons: "pideya_demo_addons_v1_2",
  productAddons: "pideya_demo_product_addons_v1_2",
  deliveryZones: "pideya_demo_delivery_zones_v1_2",
  cashShifts: "pideya_demo_cash_shifts_v1_2",
  orders: "pideya_demo_orders_v1",
  settings: "pideya_demo_settings_v1",
  demoSession: "pideya_demo_admin_session_v1",
  nextOrderNum: "pideya_demo_next_order_num_v1",
  historySeeded: "pideya_demo_history_seeded_v1_1",
  customerProfile: "pideya_customer_profile_v1",
} as const;

const RT_CHANNEL_NAME = "pideya-orders-rt";

function broadcastOrdersEvent(type: "INSERT" | "UPDATE", orderId?: string) {
  if (typeof window === "undefined") return;
  try {
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(RT_CHANNEL_NAME);
      ch.postMessage({ type, orderId, at: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore broadcast failures
  }
}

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

// ============================================================================
// AUTOCOMPLETADO DE CLIENTE EN LOCALSTORAGE (RF-19)
// ============================================================================
export function readCustomerProfile(): CustomerProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.customerProfile);
    if (!raw) return null;
    return JSON.parse(raw) as CustomerProfile;
  } catch {
    return null;
  }
}

export function saveCustomerProfile(profile: CustomerProfile): void {
  writeStorage(STORAGE_KEYS.customerProfile, profile);
}

export function clearCustomerProfile(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEYS.customerProfile);
  } catch {
    // Ignore
  }
}

// ============================================================================
// CATÁLOGO COMPLETO (RF-01, RF-13, RF-15)
// ============================================================================
export interface CatalogSnapshot {
  categories: Category[];
  products: Product[];
  addons: Addon[];
  productAddonLinks: ProductAddonLink[];
  deliveryZones: DeliveryZone[];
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
    const addons = readStorage<Addon[]>(STORAGE_KEYS.addons, DEMO_ADDONS);
    const productAddonLinks = readStorage<ProductAddonLink[]>(
      STORAGE_KEYS.productAddons,
      DEMO_PRODUCT_ADDONS
    );
    const deliveryZones = readStorage<DeliveryZone[]>(
      STORAGE_KEYS.deliveryZones,
      DEMO_DELIVERY_ZONES
    );
    const settings = readStorage<StoreSettings>(
      STORAGE_KEYS.settings,
      DEFAULT_STORE_SETTINGS
    );
    return {
      categories,
      products,
      addons,
      productAddonLinks,
      deliveryZones,
      settings,
    };
  }

  const [catRes, prodRes, setRes, addonRes, linkRes, zoneRes] =
    await Promise.all([
      supabase
        .from("categories")
        .select("*")
        .order("display_order", { ascending: true }),
      supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: true }),
      supabase.from("store_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("addons").select("*").order("created_at", { ascending: true }),
      supabase.from("product_addons").select("*"),
      supabase
        .from("delivery_zones")
        .select("*")
        .order("neighborhood", { ascending: true }),
    ]);

  if (catRes.error) throw new Error(catRes.error.message);
  if (prodRes.error) throw new Error(prodRes.error.message);
  if (setRes.error) throw new Error(setRes.error.message);

  // Gracefully support Supabase projects before v1.2 migration is run
  const addons = addonRes.error
    ? []
    : ((addonRes.data ?? []).map((a) => ({
        ...a,
        price: Number(a.price),
      })) as Addon[]);

  const productAddonLinks = linkRes.error
    ? []
    : ((linkRes.data ?? []) as ProductAddonLink[]);

  const deliveryZones = zoneRes.error
    ? []
    : ((zoneRes.data ?? []).map((z) => ({
        ...z,
        fee: Number(z.fee),
      })) as DeliveryZone[]);

  return {
    categories: (catRes.data ?? []) as Category[],
    products: (prodRes.data ?? []).map((p) => ({
      ...p,
      price: Number(p.price),
    })) as Product[],
    addons,
    productAddonLinks,
    deliveryZones,
    settings: setRes.data
      ? {
          ...DEFAULT_STORE_SETTINGS,
          ...setRes.data,
          delivery_fee: Number(setRes.data.delivery_fee),
        }
      : DEFAULT_STORE_SETTINGS,
  };
}

// ============================================================================
// CREAR PEDIDO (WEB & POS LOCAL)
// ============================================================================
export async function createOrder(payload: CreateOrderPayload): Promise<Order> {
  const supabase = getSupabaseClient();
  const isPaid = Boolean(payload.is_paid);
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const orders = readDemoOrdersWithHistory();
    const maxExisting = orders.reduce(
      (max, o) => Math.max(max, o.order_number),
      104
    );
    const storedNext = readStorage<number>(
      STORAGE_KEYS.nextOrderNum,
      maxExisting + 1
    );
    const orderNumber = Math.max(storedNext, maxExisting + 1);

    let shiftId = payload.shift_id ?? null;
    if (isPaid && !shiftId) {
      const openShift = readStorage<CashShift[]>(
        STORAGE_KEYS.cashShifts,
        DEMO_CASH_SHIFTS
      ).find((s) => s.status === "abierto");
      shiftId = openShift?.id ?? null;
    }

    const newOrder: Order = {
      id: generateId("ord"),
      order_number: orderNumber,
      customer_name: payload.customer_name,
      customer_phone: payload.customer_phone,
      delivery_type: payload.delivery_type,
      address: payload.address,
      table_number: payload.table_number ?? null,
      order_source: payload.order_source ?? "web",
      shift_id: shiftId,
      delivery_zone_id: payload.delivery_zone_id ?? null,
      payment_method: payload.payment_method,
      delivery_fee: payload.delivery_fee,
      total_amount: payload.total_amount,
      status: "pendiente",
      is_paid: isPaid,
      paid_at: isPaid ? nowIso : null,
      created_at: nowIso,
      items: payload.items.map((item) => ({
        id: generateId("item"),
        product_id: item.product_id,
        product_name: item.product_name,
        quantity: item.quantity,
        unit_price: item.unit_price,
        notes: item.notes,
        selected_addons: item.selected_addons ?? [],
      })),
    };
    writeStorage(STORAGE_KEYS.orders, [newOrder, ...orders]);
    writeStorage(STORAGE_KEYS.nextOrderNum, orderNumber + 1);
    broadcastOrdersEvent("INSERT", newOrder.id);
    return newOrder;
  }

  let shiftId = payload.shift_id ?? null;
  if (isPaid && !shiftId) {
    const openShift = await getOpenCashShift();
    shiftId = openShift?.id ?? null;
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
    p_table_number: payload.table_number ?? null,
    p_order_source: payload.order_source ?? "web",
    p_shift_id: shiftId,
    p_delivery_zone_id: payload.delivery_zone_id ?? null,
    p_is_paid: isPaid,
  });

  if (error) throw new Error(error.message);

  const result = data as {
    id: string;
    order_number: number;
    created_at: string;
    paid_at?: string | null;
  };

  return {
    id: result.id,
    order_number: result.order_number,
    customer_name: payload.customer_name,
    customer_phone: payload.customer_phone,
    delivery_type: payload.delivery_type,
    address: payload.address,
    table_number: payload.table_number ?? null,
    order_source: payload.order_source ?? "web",
    shift_id: shiftId,
    delivery_zone_id: payload.delivery_zone_id ?? null,
    payment_method: payload.payment_method,
    delivery_fee: payload.delivery_fee,
    total_amount: payload.total_amount,
    status: "pendiente",
    is_paid: isPaid,
    paid_at: result.paid_at ?? (isPaid ? result.created_at : null),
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
export async function saveCategory(input: {
  id?: string;
  name: string;
  display_order: number;
}): Promise<Category> {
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
      return updated.find((c) => c.id === input.id)!;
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
// ADMIN CRUD: ADICIONES Y ASOCIACIÓN A PRODUCTOS (RF-13)
// ============================================================================
export async function saveAddon(input: {
  id?: string;
  name: string;
  price: number;
  is_available?: boolean;
}): Promise<Addon> {
  const supabase = getSupabaseClient();
  const normalizedPrice = Math.max(0, Number(input.price) || 0);
  const available = input.is_available ?? true;

  if (!supabase) {
    const addons = readStorage<Addon[]>(STORAGE_KEYS.addons, DEMO_ADDONS);
    if (input.id) {
      const updated = addons.map((a) =>
        a.id === input.id
          ? { ...a, name: input.name.trim(), price: normalizedPrice, is_available: available }
          : a
      );
      writeStorage(STORAGE_KEYS.addons, updated);
      return updated.find((a) => a.id === input.id)!;
    }
    const created: Addon = {
      id: generateId("addon"),
      name: input.name.trim(),
      price: normalizedPrice,
      is_available: available,
      created_at: new Date().toISOString(),
    };
    writeStorage(STORAGE_KEYS.addons, [...addons, created]);
    return created;
  }

  if (input.id) {
    const { data, error } = await supabase
      .from("addons")
      .update({
        name: input.name.trim(),
        price: normalizedPrice,
        is_available: available,
      })
      .eq("id", input.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { ...data, price: Number(data.price) } as Addon;
  }

  const { data, error } = await supabase
    .from("addons")
    .insert({
      name: input.name.trim(),
      price: normalizedPrice,
      is_available: available,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return { ...data, price: Number(data.price) } as Addon;
}

export async function toggleAddonAvailability(
  id: string,
  is_available: boolean
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const addons = readStorage<Addon[]>(STORAGE_KEYS.addons, DEMO_ADDONS);
    writeStorage(
      STORAGE_KEYS.addons,
      addons.map((a) => (a.id === id ? { ...a, is_available } : a))
    );
    return;
  }
  const { error } = await supabase
    .from("addons")
    .update({ is_available })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteAddon(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const addons = readStorage<Addon[]>(STORAGE_KEYS.addons, DEMO_ADDONS);
    const links = readStorage<ProductAddonLink[]>(
      STORAGE_KEYS.productAddons,
      DEMO_PRODUCT_ADDONS
    );
    writeStorage(
      STORAGE_KEYS.addons,
      addons.filter((a) => a.id !== id)
    );
    writeStorage(
      STORAGE_KEYS.productAddons,
      links.filter((l) => l.addon_id !== id)
    );
    return;
  }
  const { error } = await supabase.from("addons").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function setProductAddons(
  productId: string,
  addonIds: string[]
): Promise<void> {
  const uniqueIds = Array.from(new Set(addonIds));
  const supabase = getSupabaseClient();

  if (!supabase) {
    const links = readStorage<ProductAddonLink[]>(
      STORAGE_KEYS.productAddons,
      DEMO_PRODUCT_ADDONS
    );
    const filtered = links.filter((l) => l.product_id !== productId);
    const added = uniqueIds.map((addon_id) => ({
      product_id: productId,
      addon_id,
    }));
    writeStorage(STORAGE_KEYS.productAddons, [...filtered, ...added]);
    return;
  }

  const delRes = await supabase
    .from("product_addons")
    .delete()
    .eq("product_id", productId);
  if (delRes.error) throw new Error(delRes.error.message);

  if (uniqueIds.length > 0) {
    const insRes = await supabase
      .from("product_addons")
      .insert(uniqueIds.map((addon_id) => ({ product_id: productId, addon_id })));
    if (insRes.error) throw new Error(insRes.error.message);
  }
}

// ============================================================================
// ADMIN CRUD: BARRIOS Y TARIFAS DE DOMICILIO (RF-15)
// ============================================================================
export async function saveDeliveryZone(input: {
  id?: string;
  neighborhood: string;
  fee: number;
  is_active?: boolean;
}): Promise<DeliveryZone> {
  const supabase = getSupabaseClient();
  const normalizedFee = Math.max(0, Number(input.fee) || 0);
  const active = input.is_active ?? true;

  if (!supabase) {
    const zones = readStorage<DeliveryZone[]>(
      STORAGE_KEYS.deliveryZones,
      DEMO_DELIVERY_ZONES
    );
    if (input.id) {
      const updated = zones.map((z) =>
        z.id === input.id
          ? { ...z, neighborhood: input.neighborhood.trim(), fee: normalizedFee, is_active: active }
          : z
      );
      writeStorage(STORAGE_KEYS.deliveryZones, updated);
      return updated.find((z) => z.id === input.id)!;
    }
    const created: DeliveryZone = {
      id: generateId("zone"),
      neighborhood: input.neighborhood.trim(),
      fee: normalizedFee,
      is_active: active,
    };
    writeStorage(STORAGE_KEYS.deliveryZones, [...zones, created]);
    return created;
  }

  if (input.id) {
    const { data, error } = await supabase
      .from("delivery_zones")
      .update({
        neighborhood: input.neighborhood.trim(),
        fee: normalizedFee,
        is_active: active,
      })
      .eq("id", input.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { ...data, fee: Number(data.fee) } as DeliveryZone;
  }

  const { data, error } = await supabase
    .from("delivery_zones")
    .insert({
      neighborhood: input.neighborhood.trim(),
      fee: normalizedFee,
      is_active: active,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return { ...data, fee: Number(data.fee) } as DeliveryZone;
}

export async function toggleDeliveryZone(
  id: string,
  is_active: boolean
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const zones = readStorage<DeliveryZone[]>(
      STORAGE_KEYS.deliveryZones,
      DEMO_DELIVERY_ZONES
    );
    writeStorage(
      STORAGE_KEYS.deliveryZones,
      zones.map((z) => (z.id === id ? { ...z, is_active } : z))
    );
    return;
  }
  const { error } = await supabase
    .from("delivery_zones")
    .update({ is_active })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteDeliveryZone(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const zones = readStorage<DeliveryZone[]>(
      STORAGE_KEYS.deliveryZones,
      DEMO_DELIVERY_ZONES
    );
    writeStorage(
      STORAGE_KEYS.deliveryZones,
      zones.filter((z) => z.id !== id)
    );
    return;
  }
  const { error } = await supabase.from("delivery_zones").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ============================================================================
// ADMIN: TURNOS DE CAJA (RF-17)
// ============================================================================
export async function fetchCashShifts(): Promise<CashShift[]> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const shifts = readStorage<CashShift[]>(
      STORAGE_KEYS.cashShifts,
      DEMO_CASH_SHIFTS
    );
    return [...shifts].sort(
      (a, b) => new Date(b.opened_at).getTime() - new Date(a.opened_at).getTime()
    );
  }

  const { data, error } = await supabase
    .from("cash_shifts")
    .select("*")
    .order("opened_at", { ascending: false })
    .limit(30);

  if (error) return [];
  return (data ?? []).map((s) => ({
    ...s,
    opening_cash: Number(s.opening_cash ?? 0),
    closing_cash: s.closing_cash !== null ? Number(s.closing_cash) : null,
  })) as CashShift[];
}

export async function getOpenCashShift(): Promise<CashShift | null> {
  const shifts = await fetchCashShifts();
  return shifts.find((s) => s.status === "abierto") ?? null;
}

export async function openCashShift(openingCash: number): Promise<CashShift> {
  const normalizedCash = Math.max(0, Number(openingCash) || 0);
  const supabase = getSupabaseClient();

  if (!supabase) {
    const shifts = readStorage<CashShift[]>(
      STORAGE_KEYS.cashShifts,
      DEMO_CASH_SHIFTS
    );
    const existingOpen = shifts.find((s) => s.status === "abierto");
    if (existingOpen) return existingOpen;

    const created: CashShift = {
      id: generateId("shift"),
      opened_at: new Date().toISOString(),
      closed_at: null,
      opening_cash: normalizedCash,
      closing_cash: null,
      status: "abierto",
    };
    writeStorage(STORAGE_KEYS.cashShifts, [created, ...shifts]);
    return created;
  }

  const existing = await getOpenCashShift();
  if (existing) return existing;

  const { data, error } = await supabase
    .from("cash_shifts")
    .insert({
      opening_cash: normalizedCash,
      status: "abierto",
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  return {
    ...data,
    opening_cash: Number(data.opening_cash ?? 0),
    closing_cash: data.closing_cash !== null ? Number(data.closing_cash) : null,
  } as CashShift;
}

export async function closeCashShift(
  shiftId: string,
  closingCash: number
): Promise<CashShift> {
  const normalizedCash = Math.max(0, Number(closingCash) || 0);
  const closedAt = new Date().toISOString();
  const supabase = getSupabaseClient();

  if (!supabase) {
    const shifts = readStorage<CashShift[]>(
      STORAGE_KEYS.cashShifts,
      DEMO_CASH_SHIFTS
    );
    const updated = shifts.map((s) =>
      s.id === shiftId
        ? {
            ...s,
            status: "cerrado" as const,
            closed_at: closedAt,
            closing_cash: normalizedCash,
          }
        : s
    );
    writeStorage(STORAGE_KEYS.cashShifts, updated);
    return updated.find((s) => s.id === shiftId)!;
  }

  const { data, error } = await supabase
    .from("cash_shifts")
    .update({
      status: "cerrado",
      closed_at: closedAt,
      closing_cash: normalizedCash,
    })
    .eq("id", shiftId)
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  return {
    ...data,
    opening_cash: Number(data.opening_cash ?? 0),
    closing_cash: data.closing_cash !== null ? Number(data.closing_cash) : null,
  } as CashShift;
}

export async function fetchPaidOrdersByShift(shiftId: string): Promise<Order[]> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const orders = readDemoOrdersWithHistory().map((o) => normalizeOrderRow(o));
    return orders
      .filter((o) => o.is_paid && o.shift_id === shiftId)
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
    .eq("shift_id", shiftId)
    .order("paid_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => normalizeOrderRow(row));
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
  addon_ids?: string[];
}): Promise<Product> {
  const supabase = getSupabaseClient();
  let saved: Product;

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
      saved = updated.find((p) => p.id === input.id)!;
    } else {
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
      saved = created;
    }
  } else {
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
      saved = { ...data, price: Number(data.price) } as Product;
    } else {
      const { data, error } = await supabase
        .from("products")
        .insert(record)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      saved = { ...data, price: Number(data.price) } as Product;
    }
  }

  if (input.addon_ids !== undefined) {
    await setProductAddons(saved.id, input.addon_ids);
  }

  return saved;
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
    const links = readStorage<ProductAddonLink[]>(
      STORAGE_KEYS.productAddons,
      DEMO_PRODUCT_ADDONS
    );
    writeStorage(
      STORAGE_KEYS.products,
      products.filter((p) => p.id !== id)
    );
    writeStorage(
      STORAGE_KEYS.productAddons,
      links.filter((l) => l.product_id !== id)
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
// ADMIN: PEDIDOS, PAGOS Y REALTIME KDS (RF-09, RF-11, RF-12, RF-16)
// ============================================================================
function normalizeOrderRow(row: {
  id: string;
  order_number: number;
  customer_name: string;
  customer_phone: string;
  delivery_type: Order["delivery_type"];
  address: string | null;
  table_number?: string | null;
  order_source?: Order["order_source"] | null;
  shift_id?: string | null;
  delivery_zone_id?: string | null;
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
    selected_addons?: SelectedAddon[] | null;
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
    table_number: row.table_number ?? null,
    order_source: row.order_source ?? "web",
    shift_id: row.shift_id ?? null,
    delivery_zone_id: row.delivery_zone_id ?? null,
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
      selected_addons: Array.isArray(item.selected_addons)
        ? item.selected_addons.map((a) => ({
            id: String(a.id),
            name: String(a.name),
            price: Number(a.price),
          }))
        : [],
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
): Promise<{
  paid_at: string;
  payment_method: PaymentMethod;
  shift_id: string | null;
}> {
  const paidAt = new Date().toISOString();
  const supabase = getSupabaseClient();
  const openShift = await getOpenCashShift();
  const shiftId = openShift?.id ?? null;

  if (!supabase) {
    const orders = readDemoOrdersWithHistory();
    writeStorage(
      STORAGE_KEYS.orders,
      orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              is_paid: true,
              paid_at: paidAt,
              payment_method: paymentMethod,
              shift_id: o.shift_id ?? shiftId,
            }
          : o
      )
    );
    broadcastOrdersEvent("UPDATE", orderId);
    return { paid_at: paidAt, payment_method: paymentMethod, shift_id: shiftId };
  }

  const updatePayload: Record<string, unknown> = {
    is_paid: true,
    paid_at: paidAt,
    payment_method: paymentMethod,
  };
  if (shiftId) {
    updatePayload.shift_id = shiftId;
  }

  const { error } = await supabase
    .from("orders")
    .update(updatePayload)
    .eq("id", orderId);

  if (error) throw new Error(error.message);
  return { paid_at: paidAt, payment_method: paymentMethod, shift_id: shiftId };
}

export async function unmarkOrderPaid(orderId: string): Promise<void> {
  const supabase = getSupabaseClient();

  if (!supabase) {
    const orders = readDemoOrdersWithHistory();
    writeStorage(
      STORAGE_KEYS.orders,
      orders.map((o) =>
        o.id === orderId
          ? { ...o, is_paid: false, paid_at: null, shift_id: null }
          : o
      )
    );
    broadcastOrdersEvent("UPDATE", orderId);
    return;
  }

  const { error } = await supabase
    .from("orders")
    .update({
      is_paid: false,
      paid_at: null,
      shift_id: null,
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
    const orders = readDemoOrdersWithHistory();
    writeStorage(
      STORAGE_KEYS.orders,
      orders.map((o) => (o.id === orderId ? { ...o, status } : o))
    );
    broadcastOrdersEvent("UPDATE", orderId);
    return;
  }

  const { error } = await supabase
    .from("orders")
    .update({ status })
    .eq("id", orderId);
  if (error) throw new Error(error.message);
}

export function subscribeToOrders(
  onChange: (eventType: "INSERT" | "UPDATE") => void
): () => void {
  const supabase = getSupabaseClient();

  if (!supabase) {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.orders) {
        onChange("INSERT");
      }
    };
    window.addEventListener("storage", handleStorage);

    let bc: BroadcastChannel | null = null;
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      bc = new BroadcastChannel(RT_CHANNEL_NAME);
      bc.onmessage = (ev: MessageEvent<{ type?: "INSERT" | "UPDATE" }>) => {
        onChange(ev.data?.type === "INSERT" ? "INSERT" : "UPDATE");
      };
    }

    return () => {
      window.removeEventListener("storage", handleStorage);
      if (bc) bc.close();
    };
  }

  const channel = supabase
    .channel("kitchen-orders")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "orders" },
      () => onChange("INSERT")
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "orders" },
      () => onChange("UPDATE")
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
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
