"use client";

import React, { useEffect, useState } from "react";
import { Minus, Plus, X, MessageSquarePlus, Flame } from "lucide-react";
import type { Product } from "@/types";
import { formatCOP } from "@/lib/format";

const QUICK_NOTES = [
  "Sin cebolla",
  "Sin salsas",
  "Salsa aparte",
  "Bien asado",
  "Sin tomate",
  "Con todo",
];

interface ProductDetailModalProps {
  product: Product | null;
  storeIsOpen: boolean;
  onClose: () => void;
  onAdd: (product: Product, quantity: number, notes: string) => void;
}

export function ProductDetailModal({
  product,
  storeIsOpen,
  onClose,
  onAdd,
}: ProductDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (product) {
      setQuantity(1);
      setNotes("");
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [product, onClose]);

  if (!product) return null;

  const toggleQuickNote = (chip: string) => {
    setNotes((prev) => {
      const parts = prev
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      const exists = parts.some((p) => p.toLowerCase() === chip.toLowerCase());
      if (exists) {
        return parts
          .filter((p) => p.toLowerCase() !== chip.toLowerCase())
          .join(", ");
      }
      return [...parts, chip].join(", ");
    });
  };

  const handleConfirm = () => {
    if (!storeIsOpen || !product.is_available) return;
    onAdd(product, quantity, notes);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/65 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header image */}
        <div className="relative h-60 w-full shrink-0 bg-stone-900 sm:h-64">
          <img
            src={product.image_url || "/images/hamburguesa-especial.jpg"}
            alt={product.name}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/75 via-transparent to-stone-950/30" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="absolute top-3.5 right-3.5 flex h-10 w-10 items-center justify-center rounded-full bg-stone-950/60 text-white backdrop-blur-md transition hover:bg-stone-950/85"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="absolute right-4 bottom-3.5 left-4 flex items-end justify-between gap-3">
            <h2
              id="product-modal-title"
              className="text-xl font-extrabold tracking-tight text-white drop-shadow-xs sm:text-2xl"
            >
              {product.name}
            </h2>
            <span className="shrink-0 rounded-full bg-orange-600 px-3 py-1 text-base font-extrabold text-white shadow-md">
              {formatCOP(product.price)}
            </span>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <p className="text-sm leading-relaxed text-stone-600">
            {product.description || "Preparado al instante en nuestra plancha."}
          </p>

          {/* Notes section (RF-02) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="product-notes"
                className="flex items-center gap-1.5 text-sm font-bold text-stone-800"
              >
                <MessageSquarePlus className="h-4 w-4 text-orange-600" />
                Notas para la plancha
              </label>
              <span className="text-xs font-medium text-stone-400">
                Opcional
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {QUICK_NOTES.map((chip) => {
                const active = notes
                  .toLowerCase()
                  .includes(chip.toLowerCase());
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => toggleQuickNote(chip)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-orange-600 bg-orange-50 text-orange-700"
                        : "border-stone-200 bg-stone-50 text-stone-600 hover:border-stone-300"
                    }`}
                  >
                    {active ? `✓ ${chip}` : `+ ${chip}`}
                  </button>
                );
              })}
            </div>

            <textarea
              id="product-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={160}
              placeholder="Ej: Sin cebolla, salsa aparte, carne término bien asado..."
              className="w-full resize-none rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-800 placeholder:text-stone-400 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>
        </div>

        {/* Sticky Footer CTA */}
        <div className="border-t border-stone-100 bg-white px-5 py-4">
          {!product.is_available ? (
            <div className="rounded-2xl bg-stone-100 py-3.5 text-center text-sm font-bold text-stone-500">
              Producto agotado por el momento
            </div>
          ) : !storeIsOpen ? (
            <div className="rounded-2xl bg-amber-50 py-3.5 text-center text-sm font-bold text-amber-800">
              El local está cerrado en este momento
            </div>
          ) : (
            <div className="flex items-center gap-3">
              {/* Stepper */}
              <div className="flex items-center rounded-2xl border border-stone-200 bg-stone-50 p-1">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Disminuir cantidad"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-stone-700 transition hover:bg-white active:scale-95"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center text-base font-extrabold text-stone-900">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  aria-label="Aumentar cantidad"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-stone-700 transition hover:bg-white active:scale-95"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              {/* Add button */}
              <button
                type="button"
                onClick={handleConfirm}
                className="flex flex-1 items-center justify-between rounded-2xl bg-orange-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-600/25 transition hover:bg-orange-700 active:scale-[0.98]"
              >
                <span className="flex items-center gap-1.5">
                  <Flame className="h-4 w-4" />
                  Agregar
                </span>
                <span>{formatCOP(product.price * quantity)}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
