"use client";

import React, { useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Smartphone,
  X,
} from "lucide-react";
import type { Order, PaymentMethod } from "@/types";
import { formatCOP, formatOrderCode, PAYMENT_LABELS } from "@/lib/format";

interface ConfirmPaymentModalProps {
  order: Order | null;
  saving: boolean;
  onClose: () => void;
  onConfirm: (orderId: string, paymentMethod: PaymentMethod) => void;
}

const PAYMENT_OPTIONS: Array<{
  id: PaymentMethod;
  label: string;
  icon: typeof Banknote;
}> = [
  { id: "efectivo", label: "Efectivo", icon: Banknote },
  { id: "nequi", label: "Nequi", icon: Smartphone },
  { id: "daviplata", label: "Daviplata", icon: Smartphone },
  { id: "transferencia", label: "Transferencia", icon: CreditCard },
];

export function ConfirmPaymentModal({
  order,
  saving,
  onClose,
  onConfirm,
}: ConfirmPaymentModalProps) {
  const [selectedMethod, setSelectedMethod] =
    useState<PaymentMethod>("efectivo");

  useEffect(() => {
    if (order) {
      setSelectedMethod(order.payment_method);
    }
  }, [order]);

  if (!order) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-payment-title"
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="confirm-payment-title"
                className="text-sm font-extrabold text-stone-900"
              >
                Confirmar Pago {formatOrderCode(order.order_number)}
              </h2>
              <p className="text-xs text-stone-500">{order.customer_name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-600 hover:bg-stone-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-center">
            <span className="text-xs font-bold text-emerald-800">
              Monto que sumará a la caja de hoy
            </span>
            <p className="mt-0.5 text-2xl font-extrabold text-emerald-950">
              {formatCOP(order.total_amount)}
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-stone-700">
              ¿Con qué método pagó finalmente el cliente?
            </label>
            <p className="text-[11px] text-stone-500">
              Seleccionado originalmente:{" "}
              <strong className="text-stone-700">
                {PAYMENT_LABELS[order.payment_method]}
              </strong>
              . Puedes cambiarlo si pagó diferente.
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {PAYMENT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = selectedMethod === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedMethod(opt.id)}
                    className={`flex items-center justify-center gap-2 rounded-2xl border-2 px-3 py-3 text-xs font-extrabold transition ${
                      active
                        ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                        : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex gap-2.5 border-t border-stone-100 bg-white px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-2xl border border-stone-200 px-4 py-3 text-xs font-bold text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onConfirm(order.id, selectedMethod)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            {saving ? "Guardando..." : "Confirmar Pago"}
          </button>
        </div>
      </div>
    </div>
  );
}
