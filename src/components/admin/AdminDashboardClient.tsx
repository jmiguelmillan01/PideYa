"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  DollarSign,
  ExternalLink,
  Flame,
  LogOut,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Utensils,
  UtensilsCrossed,
  XCircle,
  Zap,
} from "lucide-react";
import {
  deleteAddon,
  deleteCategory,
  deleteDeliveryZone,
  deleteProduct,
  fetchCatalog,
  fetchOrders,
  fetchTodayPaidOrders,
  getAdminSession,
  isDemoMode,
  markOrderPaid,
  saveAddon,
  saveCategory,
  saveDeliveryZone,
  signOutAdmin,
  toggleAddonAvailability,
  toggleDeliveryZone,
  toggleProductAvailability,
  unmarkOrderPaid,
  updateOrderStatus,
  updateStoreSettings,
  type AdminUser,
} from "@/lib/data/repository";
import { DEFAULT_STORE_SETTINGS } from "@/lib/data/demo-seed";
import {
  DELIVERY_LABELS,
  ORDER_STATUS_META,
  PAYMENT_LABELS,
  formatCOP,
  formatOrderCode,
  formatOrderDate,
  formatTimeOnly,
} from "@/lib/format";
import { buildWhatsAppUrl, sanitizeWhatsAppNumber } from "@/lib/whatsapp";
import type {
  Addon,
  Category,
  DeliveryZone,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductAddonLink,
  StoreSettings,
} from "@/types";
import { AdminLoginView } from "@/components/admin/AdminLoginView";
import { ProductFormModal } from "@/components/admin/ProductFormModal";
import { ConfirmPaymentModal } from "@/components/admin/ConfirmPaymentModal";
import { TodaySalesView } from "@/components/admin/TodaySalesView";
import { TableQrGenerator } from "@/components/admin/TableQrGenerator";

type AdminTab = "orders" | "sales" | "menu" | "settings";

export function AdminDashboardClient() {
  const [authChecked, setAuthChecked] = useState(false);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>("orders");
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [addons, setAddons] = useState<Addon[]>([]);
  const [productAddonLinks, setProductAddonLinks] = useState<
    ProductAddonLink[]
  >([]);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [todayPaidOrders, setTodayPaidOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(
    DEFAULT_STORE_SETTINGS
  );

  // New Addon & Delivery Zone form state (v1.2)
  const [newAddonName, setNewAddonName] = useState("");
  const [newAddonPrice, setNewAddonPrice] = useState("");
  const [savingAddon, setSavingAddon] = useState(false);

  const [newZoneName, setNewZoneName] = useState("");
  const [newZoneFee, setNewZoneFee] = useState("");
  const [savingZone, setSavingZone] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Orders filters & payment confirmation modal
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "all">("all");
  const [paymentFilter, setPaymentFilter] = useState<
    "all" | "unpaid" | "paid"
  >("all");
  const [payingOrder, setPayingOrder] = useState<Order | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);
  const [salesRefreshKey, setSalesRefreshKey] = useState(0);

  // Menu management state
  const [menuSearch, setMenuSearch] = useState("");
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);

  // Settings form state
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(
    DEFAULT_STORE_SETTINGS
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const showToast = useCallback((msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  }, []);

  const loadAll = useCallback(async () => {
    setLoadingData(true);
    try {
      const [catalog, orderList, todayPaid] = await Promise.all([
        fetchCatalog(),
        fetchOrders(),
        fetchTodayPaidOrders(),
      ]);
      setCategories(catalog.categories);
      setProducts(catalog.products);
      setAddons(catalog.addons);
      setProductAddonLinks(catalog.productAddonLinks);
      setDeliveryZones(catalog.deliveryZones);
      setSettings(catalog.settings);
      setSettingsForm(catalog.settings);
      setOrders(orderList);
      setTodayPaidOrders(todayPaid);
      setSalesRefreshKey((k) => k + 1);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Error cargando datos del panel"
      );
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  useEffect(() => {
    getAdminSession()
      .then((user) => {
        setAdminUser(user);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (adminUser) {
      loadAll();
    }
  }, [adminUser, loadAll]);

  const handleSignOut = async () => {
    await signOutAdmin();
    setAdminUser(null);
  };

  // KPI metrics
  const stats = useMemo(() => {
    const activeOrders = orders.filter(
      (o) => o.status === "pendiente" || o.status === "preparando"
    ).length;
    const unpaidActiveOrders = orders.filter(
      (o) => !o.is_paid && o.status !== "cancelado"
    ).length;
    const todayPaidSales = todayPaidOrders.reduce(
      (acc, o) => acc + Number(o.total_amount),
      0
    );
    const availableProducts = products.filter((p) => p.is_available).length;
    return {
      activeOrders,
      unpaidActiveOrders,
      todayPaidSales,
      todayPaidCount: todayPaidOrders.length,
      availableProducts,
      totalProducts: products.length,
    };
  }, [orders, todayPaidOrders, products]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchesStatus = statusFilter === "all" || o.status === statusFilter;
      const matchesPayment =
        paymentFilter === "all" ||
        (paymentFilter === "paid" && o.is_paid) ||
        (paymentFilter === "unpaid" && !o.is_paid);
      return matchesStatus && matchesPayment;
    });
  }, [orders, statusFilter, paymentFilter]);

  const filteredProducts = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [products, menuSearch]);

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  // Handlers
  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    try {
      await updateOrderStatus(orderId, nextStatus);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
      );
      showToast(`Estado actualizado a "${ORDER_STATUS_META[nextStatus].label}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error actualizando pedido");
    }
  };

  const handleConfirmPayment = async (
    orderId: string,
    paymentMethod: PaymentMethod
  ) => {
    setSavingPayment(true);
    try {
      const { paid_at } = await markOrderPaid(orderId, paymentMethod);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? { ...o, is_paid: true, paid_at, payment_method: paymentMethod }
            : o
        )
      );
      const updatedToday = await fetchTodayPaidOrders();
      setTodayPaidOrders(updatedToday);
      setSalesRefreshKey((k) => k + 1);
      setPayingOrder(null);
      showToast(
        `Pago confirmado (${PAYMENT_LABELS[paymentMethod]}) · Sumado a Ventas de Hoy`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "No se pudo confirmar el pago"
      );
    } finally {
      setSavingPayment(false);
    }
  };

  const handleUnmarkPayment = async (order: Order) => {
    if (
      !window.confirm(
        `¿Desmarcar el pago del pedido ${formatOrderCode(order.order_number)}? Se restará de las ventas de hoy.`
      )
    ) {
      return;
    }
    try {
      await unmarkOrderPaid(order.id);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, is_paid: false, paid_at: null } : o
        )
      );
      const updatedToday = await fetchTodayPaidOrders();
      setTodayPaidOrders(updatedToday);
      setSalesRefreshKey((k) => k + 1);
      showToast("Pago desmarcado correctamente");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "No se pudo revertir el pago"
      );
    }
  };

  const handleToggleProduct = async (product: Product) => {
    const nextVal = !product.is_available;
    setProducts((prev) =>
      prev.map((p) =>
        p.id === product.id ? { ...p, is_available: nextVal } : p
      )
    );
    try {
      await toggleProductAvailability(product.id, nextVal);
      showToast(
        nextVal
          ? `"${product.name}" disponible nuevamente`
          : `"${product.name}" marcado como Agotado`
      );
    } catch (err) {
      loadAll();
      showToast(err instanceof Error ? err.message : "No se pudo actualizar");
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!window.confirm(`¿Eliminar "${product.name}" del menú?`)) return;
    try {
      await deleteProduct(product.id);
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      showToast("Producto eliminado");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "No se pudo eliminar");
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setSavingCategory(true);
    try {
      const nextOrder =
        categories.reduce((max, c) => Math.max(max, c.display_order), 0) + 1;
      await saveCategory({
        name: newCategoryName.trim(),
        display_order: nextOrder,
      });
      setNewCategoryName("");
      await loadAll();
      showToast("Categoría creada");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Error creando categoría"
      );
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    const count = products.filter((p) => p.category_id === cat.id).length;
    const msg =
      count > 0
        ? `¿Eliminar la categoría "${cat.name}" y sus ${count} producto(s)?`
        : `¿Eliminar la categoría "${cat.name}"?`;
    if (!window.confirm(msg)) return;
    try {
      await deleteCategory(cat.id);
      await loadAll();
      showToast("Categoría eliminada");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error eliminando categoría");
    }
  };

  const handleQuickToggleOpen = async () => {
    const updated = { ...settings, is_open: !settings.is_open };
    setSettings(updated);
    setSettingsForm(updated);
    try {
      await updateStoreSettings(updated);
      showToast(
        updated.is_open
          ? "Local ABIERTO para recibir pedidos"
          : "Local CERRADO temporalmente"
      );
    } catch (err) {
      loadAll();
      showToast(
        err instanceof Error ? err.message : "Error cambiando estado del local"
      );
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const saved = await updateStoreSettings(settingsForm);
      setSettings(saved);
      setSettingsForm(saved);
      showToast("Configuración guardada correctamente");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Error guardando configuración"
      );
    } finally {
      setSavingSettings(false);
    }
  };

  // Addons handlers (RF-13)
  const handleAddAddon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddonName.trim()) return;
    setSavingAddon(true);
    try {
      await saveAddon({
        name: newAddonName.trim(),
        price: Number(newAddonPrice) || 0,
      });
      setNewAddonName("");
      setNewAddonPrice("");
      await loadAll();
      showToast("Adición creada");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error creando adición");
    } finally {
      setSavingAddon(false);
    }
  };

  const handleToggleAddon = async (addon: Addon) => {
    const next = !addon.is_available;
    setAddons((prev) =>
      prev.map((a) => (a.id === addon.id ? { ...a, is_available: next } : a))
    );
    try {
      await toggleAddonAvailability(addon.id, next);
    } catch {
      loadAll();
    }
  };

  const handleDeleteAddon = async (addon: Addon) => {
    if (!window.confirm(`¿Eliminar la adición "${addon.name}"?`)) return;
    try {
      await deleteAddon(addon.id);
      await loadAll();
      showToast("Adición eliminada");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error eliminando");
    }
  };

  // Delivery Zones handlers (RF-15)
  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newZoneName.trim()) return;
    setSavingZone(true);
    try {
      await saveDeliveryZone({
        neighborhood: newZoneName.trim(),
        fee: Number(newZoneFee) || 0,
      });
      setNewZoneName("");
      setNewZoneFee("");
      await loadAll();
      showToast("Barrio agregado");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error agregando barrio");
    } finally {
      setSavingZone(false);
    }
  };

  const handleToggleZone = async (zone: DeliveryZone) => {
    const next = !zone.is_active;
    setDeliveryZones((prev) =>
      prev.map((z) => (z.id === zone.id ? { ...z, is_active: next } : z))
    );
    try {
      await toggleDeliveryZone(zone.id, next);
    } catch {
      loadAll();
    }
  };

  const handleDeleteZone = async (zone: DeliveryZone) => {
    if (!window.confirm(`¿Eliminar el barrio "${zone.neighborhood}"?`)) return;
    try {
      await deleteDeliveryZone(zone.id);
      await loadAll();
      showToast("Barrio eliminado");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error eliminando barrio");
    }
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
      </div>
    );
  }

  if (!adminUser) {
    return <AdminLoginView onSuccess={(user) => setAdminUser(user)} />;
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-16">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-stone-800 bg-stone-950 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-600">
              <Flame className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold tracking-tight sm:text-base">
                  PideYa Admin
                </span>
                {isDemoMode() && (
                  <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-orange-300">
                    Modo Demo
                  </span>
                )}
              </div>
              <p className="hidden text-[11px] text-stone-400 sm:block">
                {adminUser.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Quick Open/Closed Switch (RF-10) */}
            <button
              type="button"
              onClick={handleQuickToggleOpen}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                settings.is_open
                  ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35 hover:bg-emerald-500/25"
                  : "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/35 hover:bg-rose-500/25"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  settings.is_open ? "bg-emerald-400" : "bg-rose-400"
                }`}
              />
              <span>{settings.is_open ? "Local Abierto" : "Local Cerrado"}</span>
            </button>

            <Link
              href="/admin/cocina"
              className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/40 bg-orange-500/15 px-3 py-2 text-xs font-extrabold text-orange-300 transition hover:bg-orange-500/25"
            >
              <ChefHat className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Cocina</span>
            </Link>

            <Link
              href="/admin/pos"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-extrabold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Zap className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Mini POS</span>
            </Link>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-800 bg-stone-900 px-3 py-2 text-xs font-bold text-stone-200 transition hover:bg-stone-800"
            >
              <Store className="h-3.5 w-3.5 text-orange-400" />
              <span className="hidden sm:inline">Ver tienda</span>
              <ExternalLink className="h-3 w-3 opacity-60" />
            </Link>

            <button
              type="button"
              onClick={handleSignOut}
              title="Cerrar sesión"
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-800 bg-stone-900 px-3 py-2 text-xs font-bold text-stone-400 transition hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-6 sm:px-6">
        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-stone-400">
              <span className="text-xs font-bold">Pedidos activos</span>
              <ClipboardList className="h-4 w-4 text-orange-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-stone-900">
              {stats.activeOrders}
            </p>
            <p className="text-[11px] text-stone-500">
              Pendientes o en plancha
            </p>
          </div>

          <div
            onClick={() => setActiveTab("sales")}
            className="cursor-pointer rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-xs transition hover:border-emerald-400"
          >
            <div className="flex items-center justify-between text-stone-400">
              <span className="text-xs font-bold">Ventas de hoy</span>
              <DollarSign className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-emerald-700">
              {formatCOP(stats.todayPaidSales)}
            </p>
            <p className="text-[11px] text-stone-500">
              {stats.todayPaidCount} pagado(s) confirmados hoy
            </p>
          </div>

          <div className="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-stone-400">
              <span className="text-xs font-bold">Menú disponible</span>
              <UtensilsCrossed className="h-4 w-4 text-orange-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-stone-900">
              {stats.availableProducts} / {stats.totalProducts}
            </p>
            <p className="text-[11px] text-stone-500">
              {categories.length} categorías activas
            </p>
          </div>

          <div className="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-stone-400">
              <span className="text-xs font-bold">Domicilio base</span>
              <Settings className="h-4 w-4 text-stone-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-stone-900">
              {formatCOP(settings.delivery_fee)}
            </p>
            <p className="truncate text-[11px] text-stone-500">
              WA: +{settings.whatsapp_number}
            </p>
          </div>
        </section>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl border border-stone-200 bg-white p-1 shadow-xs">
            {[
              {
                id: "orders" as AdminTab,
                label: "Pedidos",
                icon: ClipboardList,
                badge: stats.activeOrders,
              },
              {
                id: "sales" as AdminTab,
                label: "Ventas",
                icon: BarChart3,
                badge: stats.todayPaidCount,
              },
              {
                id: "menu" as AdminTab,
                label: "Menú y Stock",
                icon: UtensilsCrossed,
              },
              {
                id: "settings" as AdminTab,
                label: "Configuración",
                icon: Settings,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                    active
                      ? "bg-stone-950 text-white shadow-xs"
                      : "text-stone-600 hover:text-stone-950"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === "number" && tab.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                        active
                          ? "bg-orange-500 text-white"
                          : "bg-orange-100 text-orange-700"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={loadAll}
            disabled={loadingData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-stone-700 shadow-xs transition hover:bg-stone-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingData ? "animate-spin" : ""}`}
            />
            Actualizar
          </button>
        </div>

        {/* ================================================================ */}
        {/* TAB 1: PEDIDOS (RF-09)                                           */}
        {/* ================================================================ */}
        {activeTab === "orders" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {(
                  [
                    { id: "all", label: `Todos (${orders.length})` },
                    {
                      id: "pendiente",
                      label: `Pendientes (${orders.filter((o) => o.status === "pendiente").length})`,
                    },
                    {
                      id: "preparando",
                      label: `En preparación (${orders.filter((o) => o.status === "preparando").length})`,
                    },
                    {
                      id: "entregado",
                      label: `Entregados (${orders.filter((o) => o.status === "entregado").length})`,
                    },
                    {
                      id: "cancelado",
                      label: `Cancelados (${orders.filter((o) => o.status === "cancelado").length})`,
                    },
                  ] as Array<{ id: OrderStatus | "all"; label: string }>
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      statusFilter === f.id
                        ? "bg-orange-600 text-white"
                        : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Payment Filter */}
              <div className="inline-flex rounded-full border border-stone-200 bg-white p-0.5 text-[11px] font-bold">
                {(
                  [
                    { id: "all", label: "Todos" },
                    { id: "unpaid", label: "Sin pagar" },
                    { id: "paid", label: "Pagados" },
                  ] as const
                ).map((pf) => (
                  <button
                    key={pf.id}
                    type="button"
                    onClick={() => setPaymentFilter(pf.id)}
                    className={`rounded-full px-3 py-1 transition ${
                      paymentFilter === pf.id
                        ? "bg-stone-900 text-white"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    {pf.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-3xl border border-stone-200 bg-white p-12 text-center">
                <p className="text-sm font-bold text-stone-700">
                  No hay pedidos en este filtro
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Cuando los clientes confirmen desde el menú, aparecerán aquí al
                  instante.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {filteredOrders.map((order) => {
                  const meta = ORDER_STATUS_META[order.status];
                  const customerWaUrl = buildWhatsAppUrl(
                    order.customer_phone.startsWith("57")
                      ? order.customer_phone
                      : `57${order.customer_phone}`,
                    `Hola ${order.customer_name}, te escribimos de ${settings.store_name} sobre tu pedido ${formatOrderCode(order.order_number)}.`
                  );

                  return (
                    <article
                      key={order.id}
                      className="flex flex-col justify-between rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs"
                    >
                      <div className="space-y-3.5">
                        {/* Order header */}
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-base font-extrabold text-stone-950">
                                {formatOrderCode(order.order_number)}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.colorClass}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                                />
                                {meta.label}
                              </span>

                              {/* Payment status badge (RF-11) */}
                              {order.is_paid ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                  Pagado
                                  {order.paid_at
                                    ? ` · ${formatTimeOnly(order.paid_at)}`
                                    : ""}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                  Pendiente de pago
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-stone-400">
                              {formatOrderDate(order.created_at)}
                            </p>
                          </div>

                          <span className="text-lg font-extrabold text-stone-950">
                            {formatCOP(order.total_amount)}
                          </span>
                        </div>

                        {/* Customer details */}
                        <div className="rounded-2xl bg-stone-50 p-3 text-xs text-stone-700">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-extrabold text-stone-900">
                              {order.customer_name}
                            </span>
                            <a
                              href={customerWaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
                            >
                              <Phone className="h-3 w-3" />
                              {order.customer_phone}
                            </a>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-stone-500">
                            <span>
                              <strong className="text-stone-700">Entrega:</strong>{" "}
                              {DELIVERY_LABELS[order.delivery_type]}
                              {order.delivery_type === "mesa" &&
                              order.table_number
                                ? ` (#${order.table_number})`
                                : ""}
                            </span>
                            <span>
                              <strong className="text-stone-700">Pago:</strong>{" "}
                              {PAYMENT_LABELS[order.payment_method]}
                            </span>
                            {order.order_source === "pos_local" && (
                              <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-extrabold text-orange-800">
                                POS Local
                              </span>
                            )}
                          </div>
                          {order.delivery_type === "mesa" &&
                            order.table_number && (
                              <p className="mt-1.5 flex items-center gap-1 font-bold text-orange-700">
                                <Utensils className="h-3.5 w-3.5 shrink-0" />
                                Mesa #{order.table_number}
                              </p>
                            )}
                          {order.address && (
                            <p className="mt-1.5 flex items-start gap-1 text-stone-600">
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600" />
                              <span>{order.address}</span>
                            </p>
                          )}
                        </div>

                        {/* Items */}
                        <ul className="space-y-2 text-xs">
                          {order.items.map((item, idx) => (
                            <li
                              key={item.id ?? idx}
                              className="flex items-start justify-between gap-2 border-b border-stone-100 pb-2 last:border-none last:pb-0"
                            >
                              <div>
                                <span className="font-extrabold text-stone-900">
                                  {item.quantity}x {item.product_name}
                                </span>
                                {item.selected_addons &&
                                  item.selected_addons.length > 0 && (
                                    <div className="mt-0.5 flex flex-wrap gap-1">
                                      {item.selected_addons.map((a) => (
                                        <span
                                          key={a.id}
                                          className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-bold text-stone-700"
                                        >
                                          +{a.name} ({formatCOP(a.price)})
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                {item.notes && (
                                  <p className="mt-0.5 rounded-lg bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
                                    Nota: {item.notes}
                                  </p>
                                )}
                              </div>
                              <span className="shrink-0 font-bold text-stone-700">
                                {formatCOP(item.unit_price * item.quantity)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Payment & Status transition actions (RF-09, RF-11) */}
                      <div className="mt-4 space-y-2 border-t border-stone-100 pt-4">
                        {/* Payment Action Row */}
                        {(order.is_paid || order.status !== "cancelado") && (
                          <div className="flex items-center gap-2">
                            {!order.is_paid ? (
                              <button
                                type="button"
                                onClick={() => setPayingOrder(order)}
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-extrabold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700"
                              >
                                <DollarSign className="h-4 w-4" />
                                Marcar como Pagado ({formatCOP(order.total_amount)})
                              </button>
                            ) : (
                              <div className="flex w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
                                <span className="font-extrabold text-emerald-800">
                                  Cobrado por {PAYMENT_LABELS[order.payment_method]}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleUnmarkPayment(order)}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-stone-500 transition hover:bg-white hover:text-rose-700"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Desmarcar pago
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Kitchen / Delivery Status Row */}
                        <div className="flex flex-wrap gap-2">
                          {order.status === "pendiente" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleStatusChange(order.id, "preparando")
                              }
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-blue-700"
                            >
                              <ChefHat className="h-3.5 w-3.5" />
                              Pasar a plancha
                            </button>
                          )}

                          {(order.status === "pendiente" ||
                            order.status === "preparando") && (
                            <button
                              type="button"
                              onClick={() =>
                                handleStatusChange(order.id, "entregado")
                              }
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-stone-800"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Marcar entregado
                            </button>
                          )}

                          {order.status !== "cancelado" &&
                            order.status !== "entregado" && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleStatusChange(order.id, "cancelado")
                                }
                                className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancelar
                              </button>
                            )}

                          {(order.status === "entregado" ||
                            order.status === "cancelado") && (
                            <button
                              type="button"
                              onClick={() =>
                                handleStatusChange(order.id, "pendiente")
                              }
                              className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-bold text-stone-600 hover:bg-stone-50"
                            >
                              Reabrir como pendiente
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ================================================================ */}
        {/* TAB 2: VENTAS (HOY / AYER / 7 DÍAS / FECHA) (RF-12)              */}
        {/* ================================================================ */}
        {activeTab === "sales" && (
          <TodaySalesView
            refreshKey={salesRefreshKey}
            unpaidActiveCount={stats.unpaidActiveOrders}
            onGoToOrders={() => {
              setPaymentFilter("unpaid");
              setStatusFilter("all");
              setActiveTab("orders");
            }}
            onShiftChanged={() => showToast("Turno de caja actualizado")}
          />
        )}

        {/* ================================================================ */}
        {/* TAB 3: MENÚ, CATEGORÍAS Y STOCK RÁPIDO (RF-07, RF-08)            */}
        {/* ================================================================ */}
        {activeTab === "menu" && (
          <section className="space-y-6">
            {/* Categories Bar */}
            <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-extrabold text-stone-900">
                Categorías del menú
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Organiza cómo ven los clientes tu catálogo.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <span
                    key={cat.id}
                    className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-stone-50 py-1.5 pr-2 pl-3.5 text-xs font-bold text-stone-800"
                  >
                    <span>{cat.name}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat)}
                      aria-label={`Eliminar categoría ${cat.name}`}
                      className="rounded-full p-0.5 text-stone-400 transition hover:bg-rose-100 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>

              <form
                onSubmit={handleAddCategory}
                className="mt-4 flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Nueva categoría (ej: Combos, Malteadas...)"
                  className="flex-1 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingCategory || !newCategoryName.trim()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-stone-950 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-stone-800 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  Agregar categoría
                </button>
              </form>
            </div>

            {/* Addons / Extras CRUD (RF-13) */}
            <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-orange-600" />
                <h2 className="text-sm font-extrabold text-stone-900">
                  Adiciones y Extras con Precio
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-stone-500">
                Crea extras (tocineta, queso, papas, salsas) y asígnalos al
                editar cada producto.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {addons.map((addon) => (
                  <span
                    key={addon.id}
                    className={`inline-flex items-center gap-2 rounded-full border py-1.5 pr-2 pl-3 text-xs font-bold ${
                      addon.is_available
                        ? "border-orange-200 bg-orange-50/70 text-stone-900"
                        : "border-stone-200 bg-stone-100 text-stone-400 line-through"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleAddon(addon)}
                      title="Activar / desactivar"
                      className="hover:underline"
                    >
                      {addon.name} (+{formatCOP(addon.price)})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddon(addon)}
                      aria-label={`Eliminar adición ${addon.name}`}
                      className="rounded-full p-0.5 text-stone-400 transition hover:bg-rose-100 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>

              <form
                onSubmit={handleAddAddon}
                className="mt-4 flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="text"
                  value={newAddonName}
                  onChange={(e) => setNewAddonName(e.target.value)}
                  placeholder="Nombre del extra (ej: Tocineta extra)"
                  className="flex-1 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={newAddonPrice}
                  onChange={(e) => setNewAddonPrice(e.target.value)}
                  placeholder="Precio (ej: 3500)"
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none sm:w-40"
                />
                <button
                  type="submit"
                  disabled={savingAddon || !newAddonName.trim()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-orange-600 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-orange-700 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  Agregar extra
                </button>
              </form>
            </div>

            {/* Products Toolbar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Filtrar productos..."
                  className="w-full rounded-2xl border border-stone-200 bg-white py-2.5 pr-4 pl-10 text-xs font-medium text-stone-900 shadow-xs focus:border-orange-500 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
                disabled={categories.length === 0}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-orange-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md shadow-orange-600/20 transition hover:bg-orange-700 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Nuevo Producto
              </button>
            </div>

            {/* Products Grid with Fast Availability Switch (RF-08) */}
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {filteredProducts.map((product) => (
                <div
                  key={product.id}
                  className={`flex items-center gap-3.5 rounded-3xl border bg-white p-3.5 shadow-xs transition ${
                    product.is_available
                      ? "border-stone-200/80"
                      : "border-amber-200 bg-amber-50/40"
                  }`}
                >
                  <img
                    src={product.image_url || "/images/hamburguesa-especial.jpg"}
                    alt={product.name}
                    className={`h-20 w-20 shrink-0 rounded-2xl object-cover ${
                      product.is_available ? "" : "opacity-55 grayscale"
                    }`}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600">
                          {categoryNameById.get(product.category_id) ?? "Menú"}
                        </span>
                        <h3 className="truncate text-sm font-extrabold text-stone-900">
                          {product.name}
                        </h3>
                      </div>
                      <span className="shrink-0 text-sm font-extrabold text-stone-950">
                        {formatCOP(product.price)}
                      </span>
                    </div>

                    <p className="mt-0.5 line-clamp-1 text-xs text-stone-500">
                      {product.description}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      {/* Instant Availability Toggle (RF-08) */}
                      <button
                        type="button"
                        onClick={() => handleToggleProduct(product)}
                        className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-extrabold transition ${
                          product.is_available
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            : "bg-rose-100 text-rose-800 hover:bg-rose-200"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            product.is_available
                              ? "bg-emerald-500"
                              : "bg-rose-500"
                          }`}
                        />
                        {product.is_available ? "Disponible" : "Agotado"}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(product);
                            setProductModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(product)}
                          aria-label={`Eliminar ${product.name}`}
                          className="rounded-xl border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ================================================================ */}
        {/* TAB 4: CONFIGURACIÓN, BARRIOS Y QR MESAS (RF-10, RF-14, RF-15)   */}
        {/* ================================================================ */}
        {activeTab === "settings" && (
          <div className="space-y-6">
            <section className="max-w-3xl rounded-3xl border border-stone-200/80 bg-white p-6 shadow-xs">
              <h2 className="text-base font-extrabold text-stone-900">
                Configuración del Local
              </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Ajusta el WhatsApp donde llegan los pedidos, el valor del
              domicilio y si el negocio está abierto.
            </p>

            <form onSubmit={handleSaveSettings} className="mt-5 space-y-4">
              {/* Big Open/Closed Switch */}
              <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 p-4">
                <div>
                  <span className="block text-sm font-extrabold text-stone-900">
                    Estado del local:{" "}
                    <span
                      className={
                        settingsForm.is_open
                          ? "text-emerald-600"
                          : "text-rose-600"
                      }
                    >
                      {settingsForm.is_open ? "ABIERTO" : "CERRADO"}
                    </span>
                  </span>
                  <span className="text-xs text-stone-500">
                    Si lo desactivas, los clientes verán el aviso de horario y
                    no podrán enviar pedidos.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={settingsForm.is_open}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, is_open: e.target.checked }))
                  }
                  className="h-5 w-5 accent-orange-600"
                />
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-700">
                    Nombre del negocio
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.store_name}
                    onChange={(e) =>
                      setSettingsForm((s) => ({
                        ...s,
                        store_name: e.target.value,
                      }))
                    }
                    className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-700">
                    WhatsApp receptor (con indicativo, ej: 57300...)
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.whatsapp_number}
                    onChange={(e) =>
                      setSettingsForm((s) => ({
                        ...s,
                        whatsapp_number: e.target.value,
                      }))
                    }
                    placeholder="573001234567"
                    className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
                  />
                  <p className="text-[11px] text-stone-500">
                    Destino de pedidos:{" "}
                    <span className="font-mono font-semibold text-stone-700">
                      wa.me/{sanitizeWhatsAppNumber(settingsForm.whatsapp_number) || "..."}
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-700">
                    Costo base del domicilio (COP)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    required
                    value={settingsForm.delivery_fee}
                    onChange={(e) =>
                      setSettingsForm((s) => ({
                        ...s,
                        delivery_fee: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-700">
                    Horario de atención
                  </label>
                  <input
                    type="text"
                    value={settingsForm.opening_hours}
                    onChange={(e) =>
                      setSettingsForm((s) => ({
                        ...s,
                        opening_hours: e.target.value,
                      }))
                    }
                    placeholder="Lun - Dom: 5:00 PM - 11:30 PM"
                    className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-700">
                  Frase principal del menú
                </label>
                <input
                  type="text"
                  value={settingsForm.store_tagline}
                  onChange={(e) =>
                    setSettingsForm((s) => ({
                      ...s,
                      store_tagline: e.target.value,
                    }))
                  }
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-700">
                  Dirección del local (para recoger en sitio)
                </label>
                <input
                  type="text"
                  value={settingsForm.store_address}
                  onChange={(e) =>
                    setSettingsForm((s) => ({
                      ...s,
                      store_address: e.target.value,
                    }))
                  }
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-2 rounded-2xl bg-orange-600 px-6 py-3 text-sm font-extrabold text-white shadow-md shadow-orange-600/20 transition hover:bg-orange-700 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {savingSettings ? "Guardando..." : "Guardar Configuración"}
                </button>
              </div>
            </form>
          </section>

          {/* Delivery Zones CRUD (RF-15) */}
          <section className="max-w-3xl rounded-3xl border border-stone-200/80 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2">
              <Truck className="h-5 w-5 text-orange-600" />
              <h2 className="text-base font-extrabold text-stone-900">
                Barrios y Tarifas de Domicilio
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-stone-500">
              Si agregas barrios aquí, el cliente seleccionará su barrio en el
              checkout y se aplicará la tarifa exacta automáticamente.
            </p>

            <div className="mt-4 divide-y divide-stone-100">
              {deliveryZones.map((zone) => (
                <div
                  key={zone.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleToggleZone(zone)}
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        zone.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-stone-200 text-stone-500"
                      }`}
                    >
                      {zone.is_active ? "Activo" : "Inactivo"}
                    </button>
                    <span className="font-bold text-stone-900">
                      {zone.neighborhood}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-extrabold text-stone-900">
                      {zone.fee > 0 ? formatCOP(zone.fee) : "Gratis"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteZone(zone)}
                      aria-label={`Eliminar barrio ${zone.neighborhood}`}
                      className="rounded-lg p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddZone}
              className="mt-4 flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                value={newZoneName}
                onChange={(e) => setNewZoneName(e.target.value)}
                placeholder="Nombre del barrio (ej: Floridablanca)"
                className="flex-1 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
              <input
                type="number"
                min={0}
                step={500}
                value={newZoneFee}
                onChange={(e) => setNewZoneFee(e.target.value)}
                placeholder="Tarifa COP (ej: 5000)"
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none sm:w-44"
              />
              <button
                type="submit"
                disabled={savingZone || !newZoneName.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-stone-950 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-stone-800 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Agregar barrio
              </button>
            </form>
          </section>

          {/* QR Table Generator (RF-14) */}
          <div className="max-w-3xl">
            <TableQrGenerator storeName={settings.store_name} />
          </div>
        </div>
        )}
      </main>

      {/* Confirm Payment Modal (RF-11) */}
      <ConfirmPaymentModal
        order={payingOrder}
        saving={savingPayment}
        onClose={() => setPayingOrder(null)}
        onConfirm={handleConfirmPayment}
      />

      {/* Product Create/Edit Modal */}
      <ProductFormModal
        isOpen={productModalOpen}
        categories={categories}
        addons={addons}
        initialAddonIds={
          editingProduct
            ? productAddonLinks
                .filter((l) => l.product_id === editingProduct.id)
                .map((l) => l.addon_id)
            : []
        }
        editingProduct={editingProduct}
        onClose={() => setProductModalOpen(false)}
        onSaved={() => {
          loadAll();
          showToast(editingProduct ? "Producto actualizado" : "Producto creado");
        }}
      />

      {/* Toast Feedback */}
      {feedback && (
        <div className="fixed right-4 bottom-5 left-4 z-50 mx-auto max-w-sm">
          <div className="rounded-2xl bg-stone-950 px-4 py-3 text-center text-xs font-bold text-white shadow-xl">
            {feedback}
          </div>
        </div>
      )}
    </div>
  );
}
