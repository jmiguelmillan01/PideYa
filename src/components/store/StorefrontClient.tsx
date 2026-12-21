"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  Flame,
  MapPin,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { fetchCatalog, isDemoMode } from "@/lib/data/repository";
import { DEFAULT_STORE_SETTINGS } from "@/lib/data/demo-seed";
import { formatCOP } from "@/lib/format";
import type {
  Addon,
  Category,
  DeliveryZone,
  Product,
  ProductAddonLink,
  SelectedAddon,
  StoreSettings,
} from "@/types";
import { ProductDetailModal } from "@/components/store/ProductDetailModal";
import { CartCheckoutDrawer } from "@/components/store/CartCheckoutDrawer";

export function StorefrontClient() {
  const { totalItems, subtotal, addItem } = useCart();

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [addons, setAddons] = useState<Addon[]>([]);
  const [productAddonLinks, setProductAddonLinks] = useState<
    ProductAddonLink[]
  >([]);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(
    DEFAULT_STORE_SETTINGS
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tableFromUrl, setTableFromUrl] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Detect ?mesa=X from QR scan (RF-14)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const mesa = params.get("mesa")?.trim();
    if (mesa) {
      setTableFromUrl(mesa);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    fetchCatalog()
      .then((snapshot) => {
        if (!mounted) return;
        setCategories(snapshot.categories);
        setProducts(snapshot.products);
        setAddons(snapshot.addons);
        setProductAddonLinks(snapshot.productAddonLinks);
        setDeliveryZones(snapshot.deliveryZones);
        setSettings(snapshot.settings);
      })
      .catch((err) => {
        if (!mounted) return;
        setLoadError(
          err instanceof Error ? err.message : "Error al cargar el menú"
        );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const addonsByProductId = useMemo(() => {
    const addonMap = new Map<string, Addon>();
    for (const a of addons) addonMap.set(a.id, a);

    const map = new Map<string, Addon[]>();
    for (const link of productAddonLinks) {
      const addon = addonMap.get(link.addon_id);
      if (!addon || !addon.is_available) continue;
      const list = map.get(link.product_id) ?? [];
      list.push(addon);
      map.set(link.product_id, list);
    }
    return map;
  }, [addons, productAddonLinks]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCategory =
        activeCategory === "all" || p.category_id === activeCategory;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [products, activeCategory, searchQuery]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const p of filteredProducts) {
      const list = map.get(p.category_id) ?? [];
      list.push(p);
      map.set(p.category_id, list);
    }
    return categories
      .filter((c) => (map.get(c.id)?.length ?? 0) > 0)
      .map((c) => ({
        category: c,
        items: map.get(c.id) ?? [],
      }));
  }, [categories, filteredProducts]);

  const activeZones = useMemo(
    () => deliveryZones.filter((z) => z.is_active),
    [deliveryZones]
  );

  const deliveryFeeBadgeText = useMemo(() => {
    if (activeZones.length > 0) {
      const minFee = Math.min(...activeZones.map((z) => Number(z.fee)));
      return `Domicilios desde ${formatCOP(minFee)}`;
    }
    return `Domicilio: ${
      settings.delivery_fee > 0 ? formatCOP(settings.delivery_fee) : "Gratis"
    }`;
  }, [activeZones, settings.delivery_fee]);

  const handleAddToCart = (
    product: Product,
    quantity: number,
    notes: string,
    selectedAddons: SelectedAddon[]
  ) => {
    addItem(product, quantity, notes, selectedAddons);
    const extrasSuffix =
      selectedAddons.length > 0 ? ` (+${selectedAddons.length} extra)` : "";
    setToastMessage(`Agregado: ${quantity}x ${product.name}${extrasSuffix}`);
    setTimeout(() => setToastMessage(null), 2200);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-28">
      {/* Top Hero Header (Mobile-First Dark Grill Aesthetic) */}
      <header className="relative overflow-hidden bg-stone-950 text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              "radial-gradient(circle at 80% 10%, rgba(234, 88, 12, 0.55), transparent 55%), radial-gradient(circle at 15% 85%, rgba(245, 158, 11, 0.25), transparent 50%)",
          }}
        />

        <div className="relative mx-auto max-w-5xl px-4 pt-5 pb-7 sm:px-6 sm:pt-7 sm:pb-9">
          {/* Top bar */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-orange-600 shadow-lg shadow-orange-600/30">
                <Flame className="h-5 w-5 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-extrabold tracking-tight text-white">
                    {settings.store_name}
                  </span>
                  {isDemoMode() && (
                    <span className="rounded-full border border-orange-400/40 bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-300">
                      Demo
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-400">Menú Digital PideYa</p>
              </div>
            </div>

            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-800 bg-stone-900/90 px-3 py-2 text-xs font-bold text-stone-300 transition hover:border-stone-700 hover:text-white"
            >
              <ShieldCheck className="h-4 w-4 text-orange-400" />
              <span>Admin</span>
            </Link>
          </div>

          {/* Store Intro & Status Pills */}
          <div className="mt-5 space-y-3">
            <h1 className="max-w-xl text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
              {settings.store_tagline}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold ${
                  settings.is_open
                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                    : "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    settings.is_open
                      ? "animate-pulse bg-emerald-400"
                      : "bg-rose-400"
                  }`}
                />
                {settings.is_open ? "Abierto ahora" : "Cerrado"}
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-900/90 px-3 py-1 font-medium text-stone-300 ring-1 ring-stone-800">
                <Clock className="h-3.5 w-3.5 text-orange-400" />
                {settings.opening_hours}
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-900/90 px-3 py-1 font-medium text-stone-300 ring-1 ring-stone-800">
                <Truck className="h-3.5 w-3.5 text-orange-400" />
                {deliveryFeeBadgeText}
              </span>
            </div>

            <p className="flex items-center gap-1.5 text-xs text-stone-400">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-stone-500" />
              {settings.store_address}
            </p>
          </div>
        </div>
      </header>

      {/* QR Table Banner (RF-14) */}
      {tableFromUrl && (
        <div className="mx-auto mt-4 max-w-5xl px-4 sm:px-6">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-orange-300 bg-orange-50 px-4 py-3 text-orange-950 shadow-xs">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-600 text-white">
                <QrCode className="h-5 w-5" />
              </span>
              <div>
                <p className="font-extrabold">
                  Mesa #{tableFromUrl} seleccionada
                </p>
                <p className="text-xs text-orange-800">
                  Arma tu pedido y te lo llevamos directo a tu mesa.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTableFromUrl(null)}
              aria-label="Quitar mesa"
              className="rounded-lg p-1.5 text-orange-700 hover:bg-orange-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Closed Store Banner (Flowchart 4.1) */}
      {!loading && !settings.is_open && (
        <div className="mx-auto mt-4 max-w-5xl px-4 sm:px-6">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-xs">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-sm">
              <p className="font-extrabold">
                En este momento estamos cerrados
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                Puedes explorar el menú, pero los pedidos se habilitan en
                nuestro horario de atención ({settings.opening_hours}).
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Search & Category Tabs (RF-01) */}
      <div className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#FAF8F5]/95 backdrop-blur-md">
        <div className="mx-auto max-w-5xl space-y-3 px-4 py-3 sm:px-6">
          {/* Search Input */}
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar hamburguesa, perro, salchipapa, bebida..."
              className="w-full rounded-2xl border border-stone-200 bg-white py-2.5 pr-10 pl-10 text-sm font-medium text-stone-900 shadow-xs placeholder:text-stone-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpiar búsqueda"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Horizontal Category Pills */}
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActiveCategory("all")}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-extrabold transition ${
                activeCategory === "all"
                  ? "bg-stone-950 text-white shadow-sm"
                  : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100"
              }`}
            >
              Todo el menú
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-extrabold transition ${
                  activeCategory === cat.id
                    ? "bg-orange-600 text-white shadow-sm shadow-orange-600/25"
                    : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Catalog */}
      <main className="mx-auto max-w-5xl px-4 pt-5 sm:px-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-3xl border border-stone-200/70 bg-white p-3.5 sm:h-72"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
            <p className="font-bold">No se pudo cargar el catálogo</p>
            <p className="mt-1 text-xs">{loadError}</p>
          </div>
        ) : groupedByCategory.length === 0 ? (
          <div className="rounded-3xl border border-stone-200 bg-white px-6 py-14 text-center">
            <p className="text-base font-extrabold text-stone-800">
              No encontramos productos con esa búsqueda
            </p>
            <p className="mt-1 text-sm text-stone-500">
              Prueba con otro nombre o vuelve a ver todas las categorías.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setActiveCategory("all");
              }}
              className="mt-5 rounded-2xl bg-orange-600 px-5 py-2.5 text-xs font-extrabold text-white"
            >
              Ver todo el menú
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {groupedByCategory.map(({ category, items }) => (
              <section key={category.id} className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold tracking-tight text-stone-900 sm:text-xl">
                    {category.name}
                  </h2>
                  <span className="rounded-full bg-stone-200/70 px-2.5 py-0.5 text-xs font-bold text-stone-600">
                    {items.length}
                  </span>
                </div>

                {/* Mobile horizontal cards -> Desktop visual grid */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((product) => {
                    const unavailable = !product.is_available;
                    const productAddonsCount =
                      addonsByProductId.get(product.id)?.length ?? 0;
                    return (
                      <article
                        key={product.id}
                        onClick={() => setSelectedProduct(product)}
                        className={`group flex cursor-pointer flex-row overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md sm:flex-col ${
                          unavailable ? "opacity-65 grayscale-[40%]" : ""
                        }`}
                      >
                        {/* Image */}
                        <div className="relative h-32 w-32 shrink-0 bg-stone-900 sm:h-48 sm:w-full">
                          <img
                            src={
                              product.image_url ||
                              "/images/hamburguesa-especial.jpg"
                            }
                            alt={product.name}
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                          {!unavailable && productAddonsCount > 0 && (
                            <span className="absolute top-2.5 left-2.5 hidden items-center gap-1 rounded-full bg-stone-950/75 px-2.5 py-0.5 text-[10px] font-bold text-orange-300 backdrop-blur-xs sm:inline-flex">
                              <Sparkles className="h-3 w-3" />
                              +{productAddonsCount} extras
                            </span>
                          )}
                          {unavailable && (
                            <div className="absolute inset-0 flex items-center justify-center bg-stone-950/60">
                              <span className="rounded-full bg-stone-900 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white ring-1 ring-white/20">
                                Agotado
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Info */}
                        <div className="flex min-w-0 flex-1 flex-col justify-between p-3.5 sm:p-4">
                          <div>
                            <h3 className="line-clamp-1 text-sm font-extrabold text-stone-900 sm:text-base">
                              {product.name}
                            </h3>
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-500">
                              {product.description}
                            </p>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2">
                            <span className="text-base font-extrabold text-stone-950 sm:text-lg">
                              {formatCOP(product.price)}
                            </span>

                            <button
                              type="button"
                              disabled={unavailable || !settings.is_open}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedProduct(product);
                              }}
                              aria-label={`Personalizar y agregar ${product.name}`}
                              className="inline-flex items-center gap-1 rounded-2xl bg-orange-600 px-3 py-2 text-xs font-extrabold text-white shadow-sm shadow-orange-600/20 transition hover:bg-orange-700 active:scale-95 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:shadow-none"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Agregar</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {/* Subtle Add Toast */}
      {toastMessage && (
        <div className="pointer-events-none fixed right-4 bottom-24 left-4 z-40 mx-auto max-w-sm">
          <div className="rounded-2xl bg-stone-900 px-4 py-3 text-center text-xs font-bold text-white shadow-xl">
            {toastMessage}
          </div>
        </div>
      )}

      {/* Fixed Bottom Cart Bar (RNF-01: Single-Hand Mobile-First) */}
      {totalItems > 0 && (
        <div className="fixed right-0 bottom-0 left-0 z-40 bg-gradient-to-t from-[#FAF8F5] via-[#FAF8F5]/95 to-transparent px-4 pt-3 pb-4 sm:px-6">
          <div className="mx-auto max-w-lg">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-stone-950 px-4 py-3.5 text-white shadow-2xl shadow-stone-950/30 transition hover:bg-stone-900 active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-8 min-w-8 items-center justify-center rounded-xl bg-orange-600 px-2 text-xs font-extrabold text-white">
                  {totalItems}
                </span>
                <div className="text-left">
                  <span className="block text-sm font-extrabold leading-tight">
                    Ver mi pedido
                  </span>
                  <span className="block text-[11px] text-stone-400">
                    {tableFromUrl
                      ? `Para Mesa #${tableFromUrl}`
                      : "Listo para enviar por WhatsApp"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold text-orange-400">
                  {formatCOP(subtotal)}
                </span>
                <ShoppingBag className="h-5 w-5 text-white" />
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Product Detail, Addons & Notes Modal (RF-02, RF-13) */}
      <ProductDetailModal
        product={selectedProduct}
        availableAddons={
          selectedProduct ? addonsByProductId.get(selectedProduct.id) ?? [] : []
        }
        storeIsOpen={settings.is_open}
        onClose={() => setSelectedProduct(null)}
        onAdd={handleAddToCart}
      />

      {/* Cart & WhatsApp Checkout Drawer (RF-03, RF-04, RF-05, RF-14, RF-15, RF-19) */}
      <CartCheckoutDrawer
        isOpen={cartOpen}
        settings={settings}
        deliveryZones={deliveryZones}
        initialTableNumber={tableFromUrl}
        onClose={() => setCartOpen(false)}
      />
    </div>
  );
}
