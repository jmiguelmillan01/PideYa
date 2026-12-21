"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  BellOff,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  RefreshCw,
  Store,
  Truck,
  Utensils,
  Volume2,
} from "lucide-react";
import {
  fetchOrders,
  getAdminSession,
  subscribeToOrders,
  updateOrderStatus,
  type AdminUser,
} from "@/lib/data/repository";
import { formatOrderCode, formatTimeOnly } from "@/lib/format";
import { playKitchenBell } from "@/lib/sound";
import type { Order } from "@/types";
import { AdminLoginView } from "@/components/admin/AdminLoginView";

function getMinutesAgo(iso: string, nowMs: number): number {
  const diff = Math.max(0, nowMs - new Date(iso).getTime());
  return Math.floor(diff / 60000);
}

export function KitchenDisplayClient() {
  const [authChecked, setAuthChecked] = useState(false);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [flashAlert, setFlashAlert] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const knownOrderIdsRef = useRef<Set<string>>(new Set());

  const loadKitchenOrders = useCallback(async (playOnNew: boolean) => {
    setLoading(true);
    try {
      const all = await fetchOrders();
      const active = all
        .filter((o) => o.status === "pendiente" || o.status === "preparando")
        .sort(
          (a, b) =>
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );

      if (playOnNew) {
        const hasBrandNew = active.some(
          (o) => !knownOrderIdsRef.current.has(o.id)
        );
        if (hasBrandNew) {
          setFlashAlert(true);
          setTimeout(() => setFlashAlert(false), 3000);
          if (soundEnabledRef.current) {
            playKitchenBell();
          }
        }
      }

      knownOrderIdsRef.current = new Set(active.map((o) => o.id));
      setOrders(active);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    getAdminSession()
      .then((user) => setAdminUser(user))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!adminUser) return;
    loadKitchenOrders(false);

    const unsubscribe = subscribeToOrders((eventType) => {
      loadKitchenOrders(eventType === "INSERT");
    });

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);

    const poll = window.setInterval(() => {
      loadKitchenOrders(true);
    }, 30000);

    return () => {
      unsubscribe();
      window.clearInterval(timer);
      window.clearInterval(poll);
    };
  }, [adminUser, loadKitchenOrders]);

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      playKitchenBell();
    }
  };

  const handleStatusUpdate = async (
    orderId: string,
    status: "preparando" | "entregado"
  ) => {
    setBusyId(orderId);
    try {
      await updateOrderStatus(orderId, status);
      if (status === "entregado") {
        setOrders((prev) => prev.filter((o) => o.id !== orderId));
      } else {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status } : o))
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const counts = useMemo(
    () => ({
      pending: orders.filter((o) => o.status === "pendiente").length,
      preparing: orders.filter((o) => o.status === "preparando").length,
    }),
    [orders]
  );

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-950">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
      </div>
    );
  }

  if (!adminUser) {
    return <AdminLoginView onSuccess={(user) => setAdminUser(user)} />;
  }

  return (
    <div className="min-h-screen bg-stone-950 text-white">
      {/* Top KDS Bar */}
      <header
        className={`sticky top-0 z-30 border-b transition-colors ${
          flashAlert
            ? "border-orange-400 bg-orange-950"
            : "border-stone-800 bg-stone-950/95 backdrop-blur-md"
        }`}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-800 bg-stone-900 text-stone-300 transition hover:bg-stone-800 hover:text-white"
              title="Volver al Panel Admin"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600 shadow-lg shadow-orange-600/30">
                <ChefHat className="h-6 w-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-extrabold tracking-tight sm:text-lg">
                    Pantalla de Cocina (KDS)
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-500/30">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    En vivo
                  </span>
                </div>
                <p className="text-xs text-stone-400">
                  {counts.pending} pendiente(s) · {counts.preparing} en plancha
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Sound Toggle (required by browser autoplay policies) */}
            <button
              type="button"
              onClick={handleToggleSound}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                soundEnabled
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-500"
                  : "animate-pulse bg-orange-600 text-white shadow-md shadow-orange-600/30 hover:bg-orange-500"
              }`}
            >
              {soundEnabled ? (
                <>
                  <Bell className="h-4 w-4" />
                  Sonido activo
                </>
              ) : (
                <>
                  <BellOff className="h-4 w-4" />
                  Activar sonido
                </>
              )}
            </button>

            {soundEnabled && (
              <button
                type="button"
                onClick={() => playKitchenBell()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900 px-3 py-2.5 text-xs font-bold text-stone-200 hover:bg-stone-800"
              >
                <Volume2 className="h-4 w-4 text-orange-400" />
                Probar
              </button>
            )}

            <button
              type="button"
              onClick={() => loadKitchenOrders(false)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-800 bg-stone-900 px-3 py-2.5 text-xs font-bold text-stone-300 hover:bg-stone-800"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Actualizar
            </button>
          </div>
        </div>
      </header>

      {/* Main KDS Grid */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {orders.length === 0 ? (
          <div className="flex min-h-[65vh] flex-col items-center justify-center rounded-3xl border border-stone-800 bg-stone-900/50 p-10 text-center">
            <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-stone-900 text-emerald-400 ring-1 ring-stone-800">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <h2 className="text-2xl font-extrabold text-white">
              ¡Plancha al día!
            </h2>
            <p className="mt-2 max-w-md text-sm text-stone-400">
              No hay comandas pendientes ni en preparación. Los nuevos pedidos
              desde la web o el Mini POS aparecerán aquí al instante.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {orders.map((order) => {
              const mins = getMinutesAgo(order.created_at, nowMs);
              const isLate = mins >= 15;
              const isWarning = mins >= 8 && mins < 15;
              const isPending = order.status === "pendiente";

              return (
                <article
                  key={order.id}
                  className={`flex flex-col justify-between overflow-hidden rounded-3xl border-2 bg-stone-900 shadow-xl transition ${
                    isLate
                      ? "border-rose-500 shadow-rose-950/50"
                      : isPending
                      ? "border-amber-500 shadow-amber-950/30"
                      : "border-blue-500 shadow-blue-950/30"
                  }`}
                >
                  <div>
                    {/* Card Header */}
                    <div
                      className={`flex items-center justify-between gap-2 px-5 py-4 ${
                        isLate
                          ? "bg-rose-600/25"
                          : isPending
                          ? "bg-amber-500/15"
                          : "bg-blue-500/15"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-2xl font-black tracking-tight text-white">
                            {formatOrderCode(order.order_number)}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${
                              isPending
                                ? "bg-amber-400 text-stone-950"
                                : "bg-blue-400 text-stone-950"
                            }`}
                          >
                            {isPending ? "Nuevo" : "En plancha"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm font-bold text-stone-200">
                          {order.customer_name}
                        </p>
                      </div>

                      <div
                        className={`flex flex-col items-end rounded-2xl px-3 py-1.5 text-right ${
                          isLate
                            ? "animate-pulse bg-rose-600 text-white"
                            : isWarning
                            ? "bg-amber-500/25 text-amber-300"
                            : "bg-stone-800 text-stone-200"
                        }`}
                      >
                        <span className="flex items-center gap-1 text-base font-black">
                          <Clock className="h-4 w-4" />
                          {mins} min
                        </span>
                        <span className="text-[10px] font-semibold opacity-80">
                          {formatTimeOnly(order.created_at)}
                        </span>
                      </div>
                    </div>

                    {/* Fulfillment strip */}
                    <div className="flex flex-wrap items-center gap-2 border-y border-stone-800 bg-stone-950/60 px-5 py-2.5 text-xs font-extrabold">
                      {order.delivery_type === "mesa" && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-2.5 py-1 text-white">
                          <Utensils className="h-3.5 w-3.5" />
                          MESA #{order.table_number || "?"}
                        </span>
                      )}
                      {order.delivery_type === "domicilio" && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-2.5 py-1 text-white">
                          <Truck className="h-3.5 w-3.5" />
                          DOMICILIO
                        </span>
                      )}
                      {order.delivery_type === "recoger" && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-2.5 py-1 text-white">
                          <Store className="h-3.5 w-3.5" />
                          PARA LLEVAR / RECOGER
                        </span>
                      )}

                      {order.order_source === "pos_local" && (
                        <span className="rounded-lg bg-stone-800 px-2 py-1 text-[10px] uppercase tracking-wider text-stone-300">
                          POS Local
                        </span>
                      )}
                    </div>

                    {/* Items list (huge, high-contrast for grill) */}
                    <ul className="divide-y divide-stone-800 px-5 py-3">
                      {order.items.map((item, idx) => (
                        <li key={item.id ?? idx} className="py-3 first:pt-1 last:pb-1">
                          <div className="flex items-start gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-600 text-lg font-black text-white">
                              {item.quantity}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-lg font-extrabold leading-snug text-white">
                                {item.product_name}
                              </p>

                              {item.selected_addons &&
                                item.selected_addons.length > 0 && (
                                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {item.selected_addons.map((addon) => (
                                      <span
                                        key={addon.id}
                                        className="rounded-lg border border-orange-500/40 bg-orange-500/20 px-2 py-0.5 text-xs font-extrabold text-orange-200"
                                      >
                                        + {addon.name}
                                      </span>
                                    ))}
                                  </div>
                                )}

                              {item.notes && (
                                <div className="mt-2 rounded-xl border border-amber-400/50 bg-amber-400/20 px-3 py-2 text-sm font-extrabold text-amber-200">
                                  ⚠️ {item.notes}
                                </div>
                              )}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-2.5 border-t border-stone-800 bg-stone-950/70 p-4">
                    {isPending && (
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() =>
                          handleStatusUpdate(order.id, "preparando")
                        }
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-4 text-sm font-extrabold text-white transition hover:bg-blue-500 active:scale-[0.98] disabled:opacity-60"
                      >
                        <Flame className="h-5 w-5" />
                        En plancha
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleStatusUpdate(order.id, "entregado")}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-4 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      LISTO
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
