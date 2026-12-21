import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { OrderStatus, PaymentMethod, DeliveryType } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCOP(amount: number): string {
  const rounded = Math.round(Number(amount) || 0);
  return `$${rounded.toLocaleString("es-CO")}`;
}

export function formatOrderCode(orderNumber: number): string {
  return `#PED-${orderNumber}`;
}

export function formatOrderDate(isoDate: string): string {
  try {
    const date = new Date(isoDate);
    return new Intl.DateTimeFormat("es-CO", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  } catch {
    return isoDate;
  }
}

export function formatTimeOnly(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat("es-CO", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export function getLocalDayBounds(baseDate: Date = new Date()): {
  start: Date;
  end: Date;
} {
  const start = new Date(baseDate);
  start.setHours(0, 0, 0, 0);

  const end = new Date(baseDate);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

export function getTodayLocalBounds(): { start: Date; end: Date } {
  return getLocalDayBounds(new Date());
}

export function getLastNDaysLocalBounds(days: number): {
  start: Date;
  end: Date;
} {
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);

  const end = new Date();
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

export function toLocalDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLocalDateKey(isoDate: string): string {
  const d = new Date(isoDate);
  return toLocalDateInputValue(d);
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  efectivo: "Efectivo",
  nequi: "Nequi",
  daviplata: "Daviplata",
  transferencia: "Transferencia",
};

export const DELIVERY_LABELS: Record<DeliveryType, string> = {
  domicilio: "Domicilio",
  recoger: "Recoger en local",
  mesa: "Consumo en mesa",
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; colorClass: string; dotClass: string }
> = {
  pendiente: {
    label: "Pendiente",
    colorClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  preparando: {
    label: "En preparación",
    colorClass: "bg-blue-50 text-blue-800 border-blue-200",
    dotClass: "bg-blue-500",
  },
  entregado: {
    label: "Entregado",
    colorClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  cancelado: {
    label: "Cancelado",
    colorClass: "bg-rose-50 text-rose-800 border-rose-200",
    dotClass: "bg-rose-500",
  },
};
