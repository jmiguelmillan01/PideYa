"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  Banknote,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Smartphone,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { Order, PaymentMethod } from "@/types";
import {
  PAYMENT_LABELS,
  formatCOP,
  formatOrderCode,
  formatOrderDate,
  formatTimeOnly,
  getLastNDaysLocalBounds,
  getLocalDateKey,
  getLocalDayBounds,
  toLocalDateInputValue,
} from "@/lib/format";
import { fetchPaidOrdersByRange } from "@/lib/data/repository";

export type SalesPeriod = "today" | "yesterday" | "last7" | "custom";

interface TodaySalesViewProps {
  refreshKey: number;
  unpaidActiveCount: number;
  onGoToOrders: () => void;
}

const PAYMENT_BREAKDOWN_META: Array<{
  method: PaymentMethod;
  label: string;
  icon: typeof Banknote;
  accentBg: string;
  accentText: string;
  barColor: string;
}> = [
  {
    method: "efectivo",
    label: "Efectivo",
    icon: Banknote,
    accentBg: "bg-emerald-50",
    accentText: "text-emerald-700",
    barColor: "bg-emerald-500",
  },
  {
    method: "nequi",
    label: "Nequi",
    icon: Smartphone,
    accentBg: "bg-fuchsia-50",
    accentText: "text-fuchsia-700",
    barColor: "bg-fuchsia-500",
  },
  {
    method: "daviplata",
    label: "Daviplata",
    icon: Smartphone,
    accentBg: "bg-rose-50",
    accentText: "text-rose-700",
    barColor: "bg-rose-500",
  },
  {
    method: "transferencia",
    label: "Transferencia",
    icon: CreditCard,
    accentBg: "bg-blue-50",
    accentText: "text-blue-700",
    barColor: "bg-blue-500",
  },
];

function parseLocalDateInput(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function TodaySalesView({
  refreshKey,
  unpaidActiveCount,
  onGoToOrders,
}: TodaySalesViewProps) {
  const [period, setPeriod] = useState<SalesPeriod>("last7");
  const [customDate, setCustomDate] = useState<string>(() =>
    toLocalDateInputValue(new Date())
  );
  const [paidOrders, setPaidOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const rangeInfo = useMemo(() => {
    if (period === "today") {
      const bounds = getLocalDayBounds(new Date());
      const label = new Intl.DateTimeFormat("es-CO", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(bounds.start);
      return {
        ...bounds,
        title: "Total Vendido Hoy",
        badge: label,
        isMultiDay: false,
      };
    }

    if (period === "yesterday") {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const bounds = getLocalDayBounds(y);
      const label = new Intl.DateTimeFormat("es-CO", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(bounds.start);
      return {
        ...bounds,
        title: "Total Vendido Ayer",
        badge: label,
        isMultiDay: false,
      };
    }

    if (period === "custom") {
      const target = parseLocalDateInput(customDate);
      const bounds = getLocalDayBounds(target);
      const label = new Intl.DateTimeFormat("es-CO", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(bounds.start);
      return {
        ...bounds,
        title: "Ventas del Día Seleccionado",
        badge: label,
        isMultiDay: false,
      };
    }

    const bounds = getLastNDaysLocalBounds(7);
    const fmt = new Intl.DateTimeFormat("es-CO", {
      day: "numeric",
      month: "short",
    });
    return {
      ...bounds,
      title: "Ventas de los Últimos 7 Días",
      badge: `${fmt.format(bounds.start)} – ${fmt.format(bounds.end)}`,
      isMultiDay: true,
    };
  }, [period, customDate]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPaidOrdersByRange(rangeInfo.start, rangeInfo.end)
      .then((rows) => {
        if (active) setPaidOrders(rows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rangeInfo.start, rangeInfo.end, refreshKey]);

  const summary = useMemo(() => {
    const totalRevenue = paidOrders.reduce(
      (acc, order) => acc + Number(order.total_amount),
      0
    );
    const confirmedCount = paidOrders.length;
    const avgTicket =
      confirmedCount > 0 ? Math.round(totalRevenue / confirmedCount) : 0;

    const byMethod: Record<PaymentMethod, { amount: number; count: number }> = {
      efectivo: { amount: 0, count: 0 },
      nequi: { amount: 0, count: 0 },
      daviplata: { amount: 0, count: 0 },
      transferencia: { amount: 0, count: 0 },
    };

    const productMap = new Map<
      string,
      { name: string; quantity: number; revenue: number }
    >();

    for (const order of paidOrders) {
      const bucket = byMethod[order.payment_method] ?? byMethod.efectivo;
      bucket.amount += Number(order.total_amount);
      bucket.count += 1;

      for (const item of order.items) {
        const key = item.product_name.trim();
        const existing = productMap.get(key) ?? {
          name: key,
          quantity: 0,
          revenue: 0,
        };
        existing.quantity += Number(item.quantity);
        existing.revenue += Number(item.unit_price) * Number(item.quantity);
        productMap.set(key, existing);
      }
    }

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
      .slice(0, 3);

    // Build 7-day daily series (chronological left-to-right for chart)
    const dailyRows: Array<{
      dateKey: string;
      shortLabel: string;
      fullLabel: string;
      isToday: boolean;
      total: number;
      ordersCount: number;
      byMethod: Record<PaymentMethod, number>;
    }> = [];

    if (rangeInfo.isMultiDay) {
      const todayKey = toLocalDateInputValue(new Date());
      const byDayMap = new Map<string, Order[]>();

      for (const o of paidOrders) {
        const key = getLocalDateKey(o.paid_at ?? o.created_at);
        const list = byDayMap.get(key) ?? [];
        list.push(o);
        byDayMap.set(key, list);
      }

      const shortFmt = new Intl.DateTimeFormat("es-CO", {
        weekday: "short",
        day: "numeric",
      });
      const fullFmt = new Intl.DateTimeFormat("es-CO", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });

      for (let offset = 6; offset >= 0; offset--) {
        const d = new Date();
        d.setDate(d.getDate() - offset);
        const key = toLocalDateInputValue(d);
        const dayOrders = byDayMap.get(key) ?? [];

        const dayMethods: Record<PaymentMethod, number> = {
          efectivo: 0,
          nequi: 0,
          daviplata: 0,
          transferencia: 0,
        };
        let total = 0;
        for (const ord of dayOrders) {
          total += Number(ord.total_amount);
          dayMethods[ord.payment_method] =
            (dayMethods[ord.payment_method] ?? 0) + Number(ord.total_amount);
        }

        dailyRows.push({
          dateKey: key,
          shortLabel: shortFmt.format(d),
          fullLabel: key === todayKey ? `Hoy (${fullFmt.format(d)})` : fullFmt.format(d),
          isToday: key === todayKey,
          total,
          ordersCount: dayOrders.length,
          byMethod: dayMethods,
        });
      }
    }

    const maxDayTotal = dailyRows.reduce(
      (max, r) => Math.max(max, r.total),
      0
    );

    return {
      totalRevenue,
      confirmedCount,
      avgTicket,
      byMethod,
      topProducts,
      dailyRows,
      maxDayTotal,
    };
  }, [paidOrders, rangeInfo.isMultiDay]);

  const handleInspectDay = (dateKey: string) => {
    const todayKey = toLocalDateInputValue(new Date());
    if (dateKey === todayKey) {
      setPeriod("today");
      return;
    }
    setCustomDate(dateKey);
    setPeriod("custom");
  };

  return (
    <section className="space-y-5">
      {/* Period Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-stone-200/80 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "today", label: "Hoy" },
              { id: "yesterday", label: "Ayer" },
              { id: "last7", label: "Últimos 7 días" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              className={`rounded-2xl px-3.5 py-2 text-xs font-extrabold transition ${
                period === opt.id
                  ? "bg-orange-600 text-white shadow-xs"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="sales-date-picker"
            className="text-xs font-bold text-stone-500"
          >
            Elegir día:
          </label>
          <input
            id="sales-date-picker"
            type="date"
            value={customDate}
            max={toLocalDateInputValue(new Date())}
            onChange={(e) => {
              if (!e.target.value) return;
              setCustomDate(e.target.value);
              setPeriod("custom");
            }}
            className={`rounded-2xl border px-3 py-1.5 text-xs font-bold focus:border-orange-500 focus:outline-none ${
              period === "custom"
                ? "border-orange-500 bg-orange-50 text-orange-900"
                : "border-stone-200 bg-stone-50 text-stone-700"
            }`}
          />
        </div>
      </div>

      {/* Header Banner */}
      <div className="overflow-hidden rounded-3xl bg-stone-950 p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-extrabold text-emerald-300 ring-1 ring-emerald-500/30">
              <CalendarDays className="h-3.5 w-3.5" />
              <span className="capitalize">{rangeInfo.badge}</span>
            </span>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-stone-400">
              {rangeInfo.title} (solo pagos confirmados)
            </p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {loading ? "Cargando..." : formatCOP(summary.totalRevenue)}
            </p>
          </div>

          <div className="flex gap-3">
            <div className="rounded-2xl border border-stone-800 bg-stone-900/80 px-4 py-3">
              <span className="flex items-center gap-1 text-[11px] font-semibold text-stone-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                Confirmados
              </span>
              <p className="mt-1 text-xl font-extrabold text-white">
                {summary.confirmedCount}
              </p>
            </div>

            <div className="rounded-2xl border border-stone-800 bg-stone-900/80 px-4 py-3">
              <span className="flex items-center gap-1 text-[11px] font-semibold text-stone-400">
                <TrendingUp className="h-3.5 w-3.5 text-orange-400" />
                Ticket prom.
              </span>
              <p className="mt-1 text-xl font-extrabold text-white">
                {formatCOP(summary.avgTicket)}
              </p>
            </div>
          </div>
        </div>

        {unpaidActiveCount > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            <span>
              Tienes <strong>{unpaidActiveCount} pedido(s)</strong> pendiente(s)
              de pago que no suman a caja hasta confirmarlos.
            </span>
            <button
              type="button"
              onClick={onGoToOrders}
              className="rounded-xl bg-amber-400/20 px-3 py-1 font-extrabold text-amber-100 transition hover:bg-amber-400/30"
            >
              Ir a confirmar pagos
            </button>
          </div>
        )}
      </div>

      {/* Multi-Day Bar Chart & Day-by-Day Table (only when viewing Last 7 Days) */}
      {rangeInfo.isMultiDay && (
        <div className="space-y-5 rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
                <BarChart3 className="h-4 w-4 text-orange-600" />
                Comparativa Día por Día (Últimos 7 días)
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Haz clic en cualquier barra o fila para ver el detalle exacto de
                ese día.
              </p>
            </div>
          </div>

          {/* Visual Bar Chart */}
          <div className="grid grid-cols-7 items-end gap-2 pt-4 sm:gap-3">
            {summary.dailyRows.map((row) => {
              const heightPct =
                summary.maxDayTotal > 0
                  ? Math.max(row.total > 0 ? 12 : 4, Math.round((row.total / summary.maxDayTotal) * 100))
                  : 4;
              return (
                <button
                  key={row.dateKey}
                  type="button"
                  onClick={() => handleInspectDay(row.dateKey)}
                  className="group flex flex-col items-center gap-1.5 text-center focus:outline-none"
                >
                  <span className="text-[10px] font-extrabold text-stone-700 group-hover:text-orange-600 sm:text-[11px]">
                    {row.total > 0 ? `$${Math.round(row.total / 1000)}k` : "$0"}
                  </span>
                  <div className="flex h-36 w-full items-end justify-center rounded-2xl bg-stone-100 p-1.5 transition group-hover:bg-orange-50">
                    <div
                      className={`w-full rounded-xl transition-all ${
                        row.isToday
                          ? "bg-orange-600 group-hover:bg-orange-500"
                          : row.total > 0
                          ? "bg-stone-800 group-hover:bg-orange-500"
                          : "bg-stone-300"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span
                    className={`text-[10px] font-bold capitalize sm:text-xs ${
                      row.isToday ? "text-orange-700" : "text-stone-500"
                    }`}
                  >
                    {row.isToday ? "Hoy" : row.shortLabel}
                  </span>
                  <span className="text-[10px] text-stone-400">
                    {row.ordersCount} ped.
                  </span>
                </button>
              );
            })}
          </div>

          {/* Day-by-Day Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-400">
                  <th className="py-2.5 pr-3 font-bold">Día</th>
                  <th className="px-2 py-2.5 text-center font-bold">Pedidos</th>
                  <th className="px-2 py-2.5 text-right font-bold">Efectivo</th>
                  <th className="px-2 py-2.5 text-right font-bold">Nequi</th>
                  <th className="px-2 py-2.5 text-right font-bold">Daviplata</th>
                  <th className="px-2 py-2.5 text-right font-bold">Transf.</th>
                  <th className="py-2.5 pl-3 text-right font-bold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {[...summary.dailyRows].reverse().map((row) => (
                  <tr
                    key={row.dateKey}
                    onClick={() => handleInspectDay(row.dateKey)}
                    className="cursor-pointer transition hover:bg-orange-50/50"
                  >
                    <td className="py-3 pr-3 font-bold capitalize text-stone-900">
                      {row.fullLabel}
                    </td>
                    <td className="px-2 py-3 text-center font-semibold text-stone-600">
                      {row.ordersCount}
                    </td>
                    <td className="px-2 py-3 text-right text-stone-600">
                      {row.byMethod.efectivo > 0
                        ? formatCOP(row.byMethod.efectivo)
                        : "—"}
                    </td>
                    <td className="px-2 py-3 text-right text-stone-600">
                      {row.byMethod.nequi > 0
                        ? formatCOP(row.byMethod.nequi)
                        : "—"}
                    </td>
                    <td className="px-2 py-3 text-right text-stone-600">
                      {row.byMethod.daviplata > 0
                        ? formatCOP(row.byMethod.daviplata)
                        : "—"}
                    </td>
                    <td className="px-2 py-3 text-right text-stone-600">
                      {row.byMethod.transferencia > 0
                        ? formatCOP(row.byMethod.transferencia)
                        : "—"}
                    </td>
                    <td className="py-3 pl-3 text-right font-extrabold text-emerald-700">
                      {formatCOP(row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Payment Breakdown + Top 3 Products */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs lg:col-span-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
              <Wallet className="h-4 w-4 text-orange-600" />
              Desglose por Método de Pago
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Cuadre discriminado por medio de cobro para el período elegido.
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PAYMENT_BREAKDOWN_META.map((item) => {
              const Icon = item.icon;
              const stats = summary.byMethod[item.method];
              const pct =
                summary.totalRevenue > 0
                  ? Math.round((stats.amount / summary.totalRevenue) * 100)
                  : 0;

              return (
                <div
                  key={item.method}
                  className="rounded-2xl border border-stone-100 bg-stone-50/70 p-4"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-extrabold ${item.accentBg} ${item.accentText}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </span>
                    <span className="text-xs font-bold text-stone-400">
                      {pct}%
                    </span>
                  </div>

                  <p className="mt-3 text-xl font-extrabold text-stone-950">
                    {formatCOP(stats.amount)}
                  </p>
                  <p className="text-[11px] font-medium text-stone-500">
                    {stats.count} pedido(s) confirmado(s)
                  </p>

                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                    <div
                      className={`h-full rounded-full transition-all ${item.barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top 3 Products */}
        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs lg:col-span-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
            <Award className="h-4 w-4 text-orange-600" />
            Top 3 Productos
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            Más vendidos en los pedidos pagados del período.
          </p>

          {summary.topProducts.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-stone-200 bg-stone-50 p-6 text-center">
              <p className="text-xs font-bold text-stone-600">
                Sin ventas confirmadas en este período
              </p>
              <p className="mt-1 text-[11px] text-stone-400">
                Cuando marques pedidos como pagados verás el ranking aquí.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {summary.topProducts.map((prod, idx) => {
                const medalColors = [
                  "bg-amber-400 text-amber-950",
                  "bg-stone-300 text-stone-800",
                  "bg-orange-300 text-orange-950",
                ];
                return (
                  <div
                    key={prod.name}
                    className="flex items-center gap-3 rounded-2xl border border-stone-100 bg-stone-50/70 p-3.5"
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                        medalColors[idx] ?? "bg-stone-200 text-stone-700"
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold text-stone-900">
                        {prod.name}
                      </p>
                      <p className="text-[11px] font-medium text-stone-500">
                        {prod.quantity} unidad(es) vendida(s)
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-extrabold text-stone-900">
                      {formatCOP(prod.revenue)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Paid Orders Audit List */}
      <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-stone-900">
              Pagos Confirmados en el Período
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Detalle de cada pedido incluido en este cierre de caja.
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">
            {paidOrders.length} registro(s)
          </span>
        </div>

        {paidOrders.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-stone-200 bg-stone-50 py-10 text-center">
            <p className="text-sm font-bold text-stone-700">
              No hay pagos confirmados en esta fecha
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Prueba seleccionando &ldquo;Últimos 7 días&rdquo; o marca un
              pedido como pagado en la pestaña Pedidos.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-stone-100">
            {paidOrders.map((order) => (
              <div
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="rounded-xl bg-stone-100 px-2.5 py-1 font-extrabold text-stone-900">
                    {formatOrderCode(order.order_number)}
                  </span>
                  <div>
                    <p className="font-bold text-stone-900">
                      {order.customer_name}
                    </p>
                    <p className="flex items-center gap-1 text-[11px] text-stone-400">
                      <Clock className="h-3 w-3" />
                      {rangeInfo.isMultiDay
                        ? formatOrderDate(order.paid_at ?? order.created_at)
                        : `Pagado a las ${formatTimeOnly(
                            order.paid_at ?? order.created_at
                          )}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-[11px] font-bold text-stone-700">
                    {PAYMENT_LABELS[order.payment_method]}
                  </span>
                  <span className="text-sm font-extrabold text-emerald-700">
                    {formatCOP(order.total_amount)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
