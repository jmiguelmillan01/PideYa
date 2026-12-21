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
  Download,
  Lock,
  LockOpen,
  Smartphone,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CashShift, Order, PaymentMethod } from "@/types";
import {
  DELIVERY_LABELS,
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
import {
  closeCashShift,
  fetchCashShifts,
  fetchPaidOrdersByRange,
  fetchPaidOrdersByShift,
  openCashShift,
} from "@/lib/data/repository";

export type SalesPeriod = "shift" | "today" | "yesterday" | "last7" | "custom";

interface TodaySalesViewProps {
  refreshKey: number;
  unpaidActiveCount: number;
  onGoToOrders: () => void;
  onShiftChanged?: () => void;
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

function escapeCsvCell(val: string | number | null | undefined): string {
  const str = String(val ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function TodaySalesView({
  refreshKey,
  unpaidActiveCount,
  onGoToOrders,
  onShiftChanged,
}: TodaySalesViewProps) {
  const [period, setPeriod] = useState<SalesPeriod>("last7");
  const [customDate, setCustomDate] = useState<string>(() =>
    toLocalDateInputValue(new Date())
  );
  const [paidOrders, setPaidOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  // Cash Shifts state (RF-17)
  const [shifts, setShifts] = useState<CashShift[]>([]);
  const [shiftPaidOrders, setShiftPaidOrders] = useState<Order[]>([]);
  const [shiftModalMode, setShiftModalMode] = useState<"open" | "close" | null>(
    null
  );
  const [shiftCashInput, setShiftCashInput] = useState("50000");
  const [savingShift, setSavingShift] = useState(false);

  const openShift = useMemo(
    () => shifts.find((s) => s.status === "abierto") ?? null,
    [shifts]
  );

  // Load shifts
  useEffect(() => {
    let active = true;
    fetchCashShifts().then(async (list) => {
      if (!active) return;
      setShifts(list);
      const current = list.find((s) => s.status === "abierto");
      if (current) {
        const sOrders = await fetchPaidOrdersByShift(current.id);
        if (active) setShiftPaidOrders(sOrders);
      } else {
        setShiftPaidOrders([]);
      }
    });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const rangeInfo = useMemo(() => {
    if (period === "shift" && openShift) {
      return {
        start: new Date(openShift.opened_at),
        end: new Date(),
        title: "Ventas del Turno Actual",
        badge: `Abierto ${formatOrderDate(openShift.opened_at)}`,
        isMultiDay: false,
        fileSuffix: "turno-actual",
      };
    }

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
        fileSuffix: toLocalDateInputValue(bounds.start),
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
        fileSuffix: toLocalDateInputValue(bounds.start),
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
        fileSuffix: customDate,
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
      fileSuffix: "ultimos-7-dias",
    };
  }, [period, customDate, openShift]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const loader =
      period === "shift" && openShift
        ? fetchPaidOrdersByShift(openShift.id)
        : fetchPaidOrdersByRange(rangeInfo.start, rangeInfo.end);

    loader
      .then((rows) => {
        if (active) setPaidOrders(rows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, openShift, rangeInfo.start, rangeInfo.end, refreshKey]);

  const shiftStats = useMemo(() => {
    const total = shiftPaidOrders.reduce(
      (sum, o) => sum + Number(o.total_amount),
      0
    );
    const cashSales = shiftPaidOrders
      .filter((o) => o.payment_method === "efectivo")
      .reduce((sum, o) => sum + Number(o.total_amount), 0);
    const expectedDrawer = (openShift?.opening_cash ?? 0) + cashSales;
    return {
      total,
      cashSales,
      expectedDrawer,
      count: shiftPaidOrders.length,
    };
  }, [shiftPaidOrders, openShift]);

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

    // Peak hours accumulator (RF-18)
    const hourlyMap = new Map<number, { orders: number; revenue: number }>();

    for (const order of paidOrders) {
      const bucket = byMethod[order.payment_method] ?? byMethod.efectivo;
      bucket.amount += Number(order.total_amount);
      bucket.count += 1;

      const hr = new Date(order.paid_at ?? order.created_at).getHours();
      const hrBucket = hourlyMap.get(hr) ?? { orders: 0, revenue: 0 };
      hrBucket.orders += 1;
      hrBucket.revenue += Number(order.total_amount);
      hourlyMap.set(hr, hrBucket);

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

    // Peak hours chart data (show hours with activity or 17h-23h evening window)
    const activeHours = Array.from(hourlyMap.keys());
    const minHour =
      activeHours.length > 0 ? Math.min(17, ...activeHours) : 17;
    const maxHour =
      activeHours.length > 0 ? Math.max(23, ...activeHours) : 23;
    const peakHoursData: Array<{
      hourLabel: string;
      orders: number;
      revenue: number;
    }> = [];
    for (let h = minHour; h <= maxHour; h++) {
      const entry = hourlyMap.get(h) ?? { orders: 0, revenue: 0 };
      const label =
        h === 0 ? "12a" : h < 12 ? `${h}a` : h === 12 ? "12p" : `${h - 12}p`;
      peakHoursData.push({
        hourLabel: label,
        orders: entry.orders,
        revenue: entry.revenue,
      });
    }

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
          shortLabel: key === todayKey ? "Hoy" : shortFmt.format(d),
          fullLabel:
            key === todayKey ? `Hoy (${fullFmt.format(d)})` : fullFmt.format(d),
          isToday: key === todayKey,
          total,
          ordersCount: dayOrders.length,
          byMethod: dayMethods,
        });
      }
    }

    return {
      totalRevenue,
      confirmedCount,
      avgTicket,
      byMethod,
      topProducts,
      dailyRows,
      peakHoursData,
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

  // CSV Export (RF-18)
  const handleExportCsv = () => {
    const headers = [
      "Pedido",
      "Fecha Pago",
      "Cliente",
      "Origen",
      "Tipo Entrega",
      "Mesa / Direccion",
      "Metodo Pago",
      "Detalle Productos",
      "Domicilio",
      "Total",
    ];
    const rows = paidOrders.map((o) => {
      const detail = o.items
        .map((it) => {
          const extras =
            it.selected_addons && it.selected_addons.length > 0
              ? ` [+ ${it.selected_addons.map((a) => a.name).join("; ")}]`
              : "";
          return `${it.quantity}x ${it.product_name}${extras}`;
        })
        .join(" | ");

      return [
        formatOrderCode(o.order_number),
        formatOrderDate(o.paid_at ?? o.created_at),
        o.customer_name,
        o.order_source === "pos_local" ? "POS Local" : "Web",
        DELIVERY_LABELS[o.delivery_type],
        o.delivery_type === "mesa"
          ? `Mesa #${o.table_number ?? ""}`
          : o.address ?? "",
        PAYMENT_LABELS[o.payment_method],
        detail,
        o.delivery_fee,
        o.total_amount,
      ]
        .map(escapeCsvCell)
        .join(",");
    });

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pideya-ventas-${rangeInfo.fileSuffix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmShiftAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingShift(true);
    try {
      const amount = Math.max(0, Number(shiftCashInput) || 0);
      if (shiftModalMode === "open") {
        await openCashShift(amount);
      } else if (shiftModalMode === "close" && openShift) {
        await closeCashShift(openShift.id, amount);
        if (period === "shift") setPeriod("today");
      }
      const updated = await fetchCashShifts();
      setShifts(updated);
      const current = updated.find((s) => s.status === "abierto");
      if (current) {
        setShiftPaidOrders(await fetchPaidOrdersByShift(current.id));
      } else {
        setShiftPaidOrders([]);
      }
      setShiftModalMode(null);
      onShiftChanged?.();
    } finally {
      setSavingShift(false);
    }
  };

  const closedShifts = useMemo(
    () => shifts.filter((s) => s.status === "cerrado").slice(0, 5),
    [shifts]
  );

  return (
    <section className="space-y-5">
      {/* Cash Shift Control Bar (RF-17) */}
      <div
        className={`rounded-3xl border p-4 shadow-xs ${
          openShift
            ? "border-emerald-200 bg-emerald-50/70"
            : "border-stone-200 bg-white"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-2xl ${
                openShift
                  ? "bg-emerald-600 text-white"
                  : "bg-stone-200 text-stone-600"
              }`}
            >
              {openShift ? (
                <LockOpen className="h-5 w-5" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-stone-900">
                  {openShift ? "Turno de Caja ABIERTO" : "Turno de Caja Cerrado"}
                </span>
                {openShift && (
                  <span className="rounded-full bg-emerald-200/80 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-900">
                    {shiftStats.count} pago(s)
                  </span>
                )}
              </div>
              {openShift ? (
                <p className="text-xs text-stone-600">
                  Abierto: {formatOrderDate(openShift.opened_at)} · Base:{" "}
                  <strong>{formatCOP(openShift.opening_cash)}</strong> ·
                  Esperado en efectivo:{" "}
                  <strong className="text-emerald-800">
                    {formatCOP(shiftStats.expectedDrawer)}
                  </strong>
                </p>
              ) : (
                <p className="text-xs text-stone-500">
                  Abre un turno al iniciar la jornada para agrupar tus ventas
                  nocturnas incluso después de medianoche.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {openShift ? (
              <>
                <button
                  type="button"
                  onClick={() => setPeriod("shift")}
                  className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                    period === "shift"
                      ? "bg-stone-950 text-white"
                      : "bg-white text-stone-800 ring-1 ring-emerald-300 hover:bg-emerald-100"
                  }`}
                >
                  Ver ventas del turno
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShiftCashInput(String(shiftStats.expectedDrawer));
                    setShiftModalMode("close");
                  }}
                  className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-rose-700"
                >
                  Cerrar Turno
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setShiftCashInput("50000");
                  setShiftModalMode("open");
                }}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
              >
                Abrir Turno de Caja
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Period Selector & CSV Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-stone-200/80 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {openShift && (
            <button
              type="button"
              onClick={() => setPeriod("shift")}
              className={`rounded-2xl px-3.5 py-2 text-xs font-extrabold transition ${
                period === "shift"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              }`}
            >
              Turno actual
            </button>
          )}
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

        <div className="flex flex-wrap items-center gap-2">
          <input
            id="sales-date-picker"
            type="date"
            aria-label="Elegir fecha"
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

          <button
            type="button"
            disabled={paidOrders.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-stone-950 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-stone-800 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </button>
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

      {/* Recharts Analytics Row (RF-18) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {rangeInfo.isMultiDay && (
          <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
              <BarChart3 className="h-4 w-4 text-orange-600" />
              Ventas por Día (Últimos 7 días)
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Haz clic en cualquier barra para ver el detalle de ese día.
            </p>
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.dailyRows}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#f0ece6"
                  />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 11, fill: "#57534e" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                    tick={{ fontSize: 11, fill: "#78716c" }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <Tooltip
                    formatter={(val) => [formatCOP(Number(val)), "Ventas"]}
                    contentStyle={{
                      borderRadius: "14px",
                      border: "1px solid #e7e5e4",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="total"
                    radius={[10, 10, 4, 4]}
                    className="cursor-pointer"
                    onClick={(data) => {
                      const payload = data as { dateKey?: string };
                      if (payload?.dateKey) handleInspectDay(payload.dateKey);
                    }}
                  >
                    {summary.dailyRows.map((entry) => (
                      <Cell
                        key={entry.dateKey}
                        fill={entry.isToday ? "#ea580c" : "#292524"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Peak Hours Chart (RF-18) */}
        <div
          className={`rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs ${
            rangeInfo.isMultiDay ? "" : "lg:col-span-2"
          }`}
        >
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
            <Clock className="h-4 w-4 text-orange-600" />
            Horas Pico de Ventas
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            Distribución horaria de ventas confirmadas en el período.
          </p>
          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.peakHoursData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#f0ece6"
                />
                <XAxis
                  dataKey="hourLabel"
                  tick={{ fontSize: 11, fill: "#57534e" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                  tick={{ fontSize: 11, fill: "#78716c" }}
                  axisLine={false}
                  tickLine={false}
                  width={46}
                />
                <Tooltip
                  formatter={(val) => [formatCOP(Number(val)), "Facturado"]}
                  contentStyle={{
                    borderRadius: "14px",
                    border: "1px solid #e7e5e4",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="revenue" fill="#f97316" radius={[10, 10, 4, 4]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Day-by-Day Table (when viewing Last 7 Days) */}
      {rangeInfo.isMultiDay && (
        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-extrabold text-stone-900">
            Cuadre Comparativo Día por Día
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            Haz clic en cualquier fila para abrir el detalle exacto de esa
            jornada.
          </p>
          <div className="mt-3 overflow-x-auto">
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

      {/* Closed Shifts History */}
      {closedShifts.length > 0 && (
        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-extrabold text-stone-900">
            Historial de Turnos Cerrados
          </h2>
          <div className="mt-3 divide-y divide-stone-100 text-xs">
            {closedShifts.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <span className="font-bold text-stone-900">
                    {formatOrderDate(s.opened_at)}
                  </span>
                  {s.closed_at && (
                    <span className="text-stone-400">
                      {" "}
                      → {formatOrderDate(s.closed_at)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-stone-500">
                    Base: <strong>{formatCOP(s.opening_cash)}</strong>
                  </span>
                  <span className="font-extrabold text-emerald-700">
                    Cierre: {formatCOP(s.closing_cash ?? 0)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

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
                      {order.order_source === "pos_local" && (
                        <span className="ml-1.5 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800">
                          POS
                        </span>
                      )}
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

      {/* Open / Close Shift Modal */}
      {shiftModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4 backdrop-blur-xs"
          onClick={() => setShiftModalMode(null)}
        >
          <form
            onSubmit={handleConfirmShiftAction}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h3 className="text-base font-extrabold text-stone-900">
              {shiftModalMode === "open"
                ? "Abrir Turno de Caja"
                : "Cerrar Turno de Caja"}
            </h3>

            {shiftModalMode === "close" && openShift && (
              <div className="space-y-1 rounded-2xl bg-stone-50 p-3.5 text-xs text-stone-700">
                <div className="flex justify-between">
                  <span>Base inicial:</span>
                  <strong>{formatCOP(openShift.opening_cash)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Ventas en efectivo:</span>
                  <strong>{formatCOP(shiftStats.cashSales)}</strong>
                </div>
                <div className="flex justify-between border-t border-stone-200 pt-1 text-emerald-800">
                  <span>Efectivo esperado en caja:</span>
                  <strong>{formatCOP(shiftStats.expectedDrawer)}</strong>
                </div>
                <div className="flex justify-between text-stone-500">
                  <span>Total turno (todos los medios):</span>
                  <strong>{formatCOP(shiftStats.total)}</strong>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700">
                {shiftModalMode === "open"
                  ? "Base inicial en efectivo (COP)"
                  : "Efectivo real contado en caja (COP)"}
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                required
                value={shiftCashInput}
                onChange={(e) => setShiftCashInput(e.target.value)}
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base font-extrabold text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShiftModalMode(null)}
                className="flex-1 rounded-2xl border border-stone-200 py-2.5 text-xs font-bold text-stone-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingShift}
                className={`flex-1 rounded-2xl py-2.5 text-xs font-extrabold text-white ${
                  shiftModalMode === "open"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {savingShift
                  ? "Guardando..."
                  : shiftModalMode === "open"
                  ? "Abrir Turno"
                  : "Confirmar Cierre"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
