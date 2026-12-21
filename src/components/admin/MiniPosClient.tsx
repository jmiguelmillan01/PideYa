"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Minus,
  Plus,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  Utensils,
  Zap,
} from "lucide-react";
import {
  createOrder,
  fetchCatalog,
  getAdminSession,
  getOpenCashShift,
  type AdminUser,
} from "@/lib/data/repository";
import { formatCOP, formatOrderCode, PAYMENT_LABELS } from "@/lib/format";
import type {
  Addon,
  CashShift,
  Category,
  PaymentMethod,
  Product,
  ProductAddonLink,
  SelectedAddon,
} from "@/types";
import { AdminLoginView } from "@/components/admin/AdminLoginView";
import { ProductDetailModal } from "@/components/store/ProductDetailModal";

interface PosTicketLine {
  lineId: string;
  product: Product;
  quantity: number;
  notes: string;
  selectedAddons: SelectedAddon[];
}

function getLineUnitPrice(line: PosTicketLine): number {
  const extras = line.selectedAddons.reduce((s, a) => s + Number(a.price), 0);
  return Number(line.product.price) + extras;
}

export function MiniPosClient() {
  const [authChecked, setAuthChecked] = useState(false);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [addons, setAddons] = useState<Addon[]>([]);
  const [links, setLinks] = useState<ProductAddonLink[]>([]);
  const [openShift, setOpenShift] = useState<CashShift | null>(null);

  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [ticket, setTicket] = useState<PosTicketLine[]>([]);
  const [deliveryType, setDeliveryType] = useState<"mesa" | "recoger">("mesa");
  const [tableNumber, setTableNumber] = useState("1");
  const [customerName, setCustomerName] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("efectivo");
  const [markPaidNow, setMarkPaidNow] = useState(true);

  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [lastOrderBanner, setLastOrderBanner] = useState<string | null>(null);

  const loadPosData = useCallback(async () => {
    const [catalog, shift] = await Promise.all([
      fetchCatalog(),
      getOpenCashShift(),
    ]);
    setCategories(catalog.categories);
    setProducts(catalog.products.filter((p) => p.is_available));
    setAddons(catalog.addons);
    setLinks(catalog.productAddonLinks);
    setOpenShift(shift);
  }, []);

  useEffect(() => {
    getAdminSession()
      .then((user) => setAdminUser(user))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (adminUser) {
      loadPosData();
    }
  }, [adminUser, loadPosData]);

  const addonsByProductId = useMemo(() => {
    const addonMap = new Map<string, Addon>();
    for (const a of addons) addonMap.set(a.id, a);
    const map = new Map<string, Addon[]>();
    for (const l of links) {
      const a = addonMap.get(l.addon_id);
      if (!a || !a.is_available) continue;
      const arr = map.get(l.product_id) ?? [];
      arr.push(a);
      map.set(l.product_id, arr);
    }
    return map;
  }, [addons, links]);

  const filteredProducts = useMemo(() => {
    if (activeCategory === "all") return products;
    return products.filter((p) => p.category_id === activeCategory);
  }, [products, activeCategory]);

  const ticketTotal = useMemo(
    () =>
      ticket.reduce(
        (sum, line) => sum + getLineUnitPrice(line) * line.quantity,
        0
      ),
    [ticket]
  );

  const addToTicket = (
    product: Product,
    quantity = 1,
    notes = "",
    selectedAddons: SelectedAddon[] = []
  ) => {
    const sorted = [...selectedAddons].sort((a, b) => a.id.localeCompare(b.id));
    const lineId = `${product.id}::${sorted.map((a) => a.id).join(",")}::${notes.trim().toLowerCase()}`;
    setTicket((prev) => {
      const existing = prev.find((l) => l.lineId === lineId);
      if (existing) {
        return prev.map((l) =>
          l.lineId === lineId ? { ...l, quantity: l.quantity + quantity } : l
        );
      }
      return [
        ...prev,
        {
          lineId,
          product,
          quantity,
          notes: notes.trim(),
          selectedAddons: sorted,
        },
      ];
    });
  };

  const updateLineQty = (lineId: string, qty: number) => {
    setTicket((prev) => {
      if (qty <= 0) return prev.filter((l) => l.lineId !== lineId);
      return prev.map((l) => (l.lineId === lineId ? { ...l, quantity: qty } : l));
    });
  };

  const handleRegisterSale = async () => {
    if (ticket.length === 0) return;
    setSubmitting(true);
    try {
      const resolvedName =
        customerName.trim() ||
        (deliveryType === "mesa"
          ? `Mesa #${tableNumber || "1"}`
          : "Cliente Mostrador");

      const order = await createOrder({
        customer_name: resolvedName,
        customer_phone: "Local",
        delivery_type: deliveryType,
        address: null,
        table_number: deliveryType === "mesa" ? tableNumber.trim() || "1" : null,
        order_source: "pos_local",
        shift_id: markPaidNow ? openShift?.id ?? null : null,
        is_paid: markPaidNow,
        payment_method: paymentMethod,
        delivery_fee: 0,
        total_amount: ticketTotal,
        items: ticket.map((line) => ({
          product_id: line.product.id,
          product_name: line.product.name,
          quantity: line.quantity,
          unit_price: getLineUnitPrice(line),
          notes: line.notes || null,
          selected_addons: line.selectedAddons,
        })),
      });

      setTicket([]);
      setCustomerName("");
      setLastOrderBanner(
        `${formatOrderCode(order.order_number)} enviado a cocina · ${
          markPaidNow
            ? `Cobrado (${PAYMENT_LABELS[paymentMethod]})`
            : "Pendiente de pago"
        }`
      );
      setTimeout(() => setLastOrderBanner(null), 3500);
    } finally {
      setSubmitting(false);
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
    <div className="min-h-screen bg-[#FAF8F5] pb-12">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-stone-800 bg-stone-950 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-800 bg-stone-900 text-stone-300 hover:bg-stone-800 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-600">
                <Zap className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-sm font-extrabold sm:text-base">
                  Mini POS · Ventas Presenciales
                </h1>
                <p className="text-[11px] text-stone-400">
                  {openShift
                    ? "Turno de caja ABIERTO (ventas ligadas al turno)"
                    : "Sin turno abierto (abre uno en /admin → Ventas)"}
                </p>
              </div>
            </div>
          </div>

          <Link
            href="/admin/cocina"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900 px-3.5 py-2 text-xs font-extrabold text-orange-300 hover:bg-stone-800"
          >
            <ChefHat className="h-4 w-4" />
            Ver Pantalla Cocina
          </Link>
        </div>
      </header>

      {lastOrderBanner && (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6">
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-extrabold text-emerald-900 shadow-xs">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{lastOrderBanner}</span>
          </div>
        </div>
      )}

      {/* 2-Column POS Layout */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 pt-5 sm:px-6 lg:grid-cols-12">
        {/* Left: Quick Tap Product Grid */}
        <section className="space-y-4 lg:col-span-7 xl:col-span-8">
          {/* Categories */}
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActiveCategory("all")}
              className={`shrink-0 rounded-2xl px-4 py-2.5 text-xs font-extrabold transition ${
                activeCategory === "all"
                  ? "bg-stone-950 text-white"
                  : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100"
              }`}
            >
              Todos
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 rounded-2xl px-4 py-2.5 text-xs font-extrabold transition ${
                  activeCategory === cat.id
                    ? "bg-orange-600 text-white"
                    : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Big Product Buttons */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {filteredProducts.map((product) => {
              const hasAddons =
                (addonsByProductId.get(product.id)?.length ?? 0) > 0;
              return (
                <div
                  key={product.id}
                  className="flex flex-col overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs transition hover:border-orange-400"
                >
                  <button
                    type="button"
                    onClick={() => addToTicket(product, 1)}
                    className="flex flex-1 flex-col text-left active:scale-[0.98]"
                  >
                    <div className="relative h-28 w-full bg-stone-900">
                      <img
                        src={
                          product.image_url || "/images/hamburguesa-especial.jpg"
                        }
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute right-2 bottom-2 rounded-full bg-stone-950/85 px-2.5 py-0.5 text-xs font-extrabold text-white">
                        {formatCOP(product.price)}
                      </span>
                    </div>
                    <div className="p-3">
                      <p className="line-clamp-2 text-xs font-extrabold text-stone-900 sm:text-sm">
                        {product.name}
                      </p>
                    </div>
                  </button>

                  <div className="border-t border-stone-100 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => setCustomizingProduct(product)}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-stone-100 py-1.5 text-[11px] font-bold text-stone-700 transition hover:bg-orange-50 hover:text-orange-700"
                    >
                      <Sparkles className="h-3 w-3" />
                      {hasAddons ? "+ Extras / Nota" : "+ Nota"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Ticket & Fast Checkout */}
        <aside className="lg:col-span-5 xl:col-span-4">
          <div className="sticky top-20 space-y-4 rounded-3xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-orange-600" />
                <h2 className="text-base font-extrabold text-stone-900">
                  Comanda Actual
                </h2>
              </div>
              {ticket.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTicket([])}
                  className="text-xs font-bold text-rose-600 hover:underline"
                >
                  Vaciar
                </button>
              )}
            </div>

            {/* Mesa vs Para llevar */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeliveryType("mesa")}
                className={`flex items-center justify-center gap-1.5 rounded-2xl border-2 py-2.5 text-xs font-extrabold transition ${
                  deliveryType === "mesa"
                    ? "border-orange-600 bg-orange-50 text-orange-800"
                    : "border-stone-200 text-stone-600"
                }`}
              >
                <Utensils className="h-4 w-4" />
                En Mesa
              </button>
              <button
                type="button"
                onClick={() => setDeliveryType("recoger")}
                className={`flex items-center justify-center gap-1.5 rounded-2xl border-2 py-2.5 text-xs font-extrabold transition ${
                  deliveryType === "recoger"
                    ? "border-orange-600 bg-orange-50 text-orange-800"
                    : "border-stone-200 text-stone-600"
                }`}
              >
                <Store className="h-4 w-4" />
                Para llevar
              </button>
            </div>

            {deliveryType === "mesa" && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-stone-500">
                  Número de mesa
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {["1", "2", "3", "4", "5", "6", "7", "8"].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTableNumber(m)}
                      className={`h-9 w-9 rounded-xl text-xs font-extrabold transition ${
                        tableNumber === m
                          ? "bg-stone-950 text-white"
                          : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                  <input
                    type="text"
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    placeholder="#"
                    className="h-9 w-14 rounded-xl border border-stone-200 bg-stone-50 px-2 text-center text-xs font-extrabold text-stone-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Nombre del cliente (opcional)"
              className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
            />

            {/* Ticket Lines */}
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {ticket.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-200 bg-stone-50 py-8 text-center text-xs text-stone-400">
                  Toca cualquier producto para agregarlo en 1 clic
                </div>
              ) : (
                ticket.map((line) => (
                  <div
                    key={line.lineId}
                    className="rounded-2xl border border-stone-100 bg-stone-50 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-extrabold text-stone-900">
                          {line.product.name}
                        </p>
                        {line.selectedAddons.length > 0 && (
                          <p className="mt-0.5 text-[11px] font-semibold text-orange-700">
                            +{" "}
                            {line.selectedAddons.map((a) => a.name).join(", ")}
                          </p>
                        )}
                        {line.notes && (
                          <p className="mt-0.5 text-[11px] text-stone-500">
                            Nota: {line.notes}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => updateLineQty(line.lineId, 0)}
                        className="text-stone-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <span className="font-extrabold text-stone-900">
                        {formatCOP(getLineUnitPrice(line) * line.quantity)}
                      </span>
                      <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateLineQty(line.lineId, line.quantity - 1)
                          }
                          className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-stone-100"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center font-extrabold">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateLineQty(line.lineId, line.quantity + 1)
                          }
                          className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-stone-100"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Payment Method */}
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: "efectivo", label: "Efectivo", icon: Banknote },
                  { id: "nequi", label: "Nequi", icon: Smartphone },
                  { id: "daviplata", label: "Daviplata", icon: Smartphone },
                  {
                    id: "transferencia",
                    label: "Transf.",
                    icon: CreditCard,
                  },
                ] as const
              ).map((pm) => {
                const Icon = pm.icon;
                const active = paymentMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border-2 py-2 text-xs font-bold transition ${
                      active
                        ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                        : "border-stone-200 text-stone-600"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {pm.label}
                  </button>
                );
              })}
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs">
              <span className="font-bold text-stone-800">
                Marcar como Pagado ahora
              </span>
              <input
                type="checkbox"
                checked={markPaidNow}
                onChange={(e) => setMarkPaidNow(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
            </label>

            {/* Total & Register CTA */}
            <div className="space-y-3 border-t border-stone-100 pt-3">
              <div className="flex items-center justify-between text-lg font-extrabold text-stone-950">
                <span>Total</span>
                <span>{formatCOP(ticketTotal)}</span>
              </div>

              <button
                type="button"
                disabled={ticket.length === 0 || submitting}
                onClick={handleRegisterSale}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-600/25 transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:shadow-none"
              >
                <Zap className="h-4 w-4" />
                {submitting
                  ? "Registrando..."
                  : markPaidNow
                  ? "Cobrar y Enviar a Cocina"
                  : "Enviar Pedido a Cocina"}
              </button>
            </div>
          </div>
        </aside>
      </main>

      <ProductDetailModal
        product={customizingProduct}
        availableAddons={
          customizingProduct
            ? addonsByProductId.get(customizingProduct.id) ?? []
            : []
        }
        storeIsOpen={true}
        onClose={() => setCustomizingProduct(null)}
        onAdd={(prod, qty, notes, selAddons) =>
          addToTicket(prod, qty, notes, selAddons)
        }
      />
    </div>
  );
}
