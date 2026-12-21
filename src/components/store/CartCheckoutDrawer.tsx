"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  MapPin,
  Minus,
  Plus,
  Send,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Utensils,
  X,
} from "lucide-react";
import { getCartItemUnitPrice, useCart } from "@/context/CartContext";
import {
  clearCustomerProfile,
  createOrder,
  readCustomerProfile,
  saveCustomerProfile,
} from "@/lib/data/repository";
import { formatCOP, formatOrderCode } from "@/lib/format";
import { buildWhatsAppOrderMessage, buildWhatsAppUrl } from "@/lib/whatsapp";
import type {
  DeliveryType,
  DeliveryZone,
  Order,
  PaymentMethod,
  StoreSettings,
} from "@/types";

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  settings: StoreSettings;
  deliveryZones: DeliveryZone[];
  initialTableNumber: string | null;
  onClose: () => void;
}

type DrawerStep = "cart" | "checkout" | "success";

export function CartCheckoutDrawer({
  isOpen,
  settings,
  deliveryZones,
  initialTableNumber,
  onClose,
}: CartCheckoutDrawerProps) {
  const { items, subtotal, updateQuantity, removeItem, clearCart } = useCart();

  const activeZones = useMemo(
    () => deliveryZones.filter((z) => z.is_active),
    [deliveryZones]
  );

  const [step, setStep] = useState<DrawerStep>("cart");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryType, setDeliveryType] = useState<DeliveryType>("domicilio");
  const [selectedZoneId, setSelectedZoneId] = useState("");
  const [address, setAddress] = useState("");
  const [tableNumber, setTableNumber] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("nequi");
  const [hasAutofill, setHasAutofill] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [whatsappMessage, setWhatsappMessage] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [copied, setCopied] = useState(false);

  // Autofill returning customer profile from localStorage (RF-19)
  useEffect(() => {
    const saved = readCustomerProfile();
    if (saved) {
      setCustomerName(saved.customer_name || "");
      setCustomerPhone(saved.customer_phone || "");
      setAddress(saved.address || "");
      setSelectedZoneId(saved.delivery_zone_id || "");
      if (saved.payment_method) setPaymentMethod(saved.payment_method);
      if (!initialTableNumber && saved.delivery_type) {
        setDeliveryType(saved.delivery_type);
      }
      setHasAutofill(true);
    }
  }, [initialTableNumber]);

  // Pre-fill table number when arriving from QR code (?mesa=X) (RF-14)
  useEffect(() => {
    if (initialTableNumber) {
      setDeliveryType("mesa");
      setTableNumber(initialTableNumber);
    }
  }, [initialTableNumber]);

  // Default first active zone if none selected
  useEffect(() => {
    if (
      activeZones.length > 0 &&
      !activeZones.some((z) => z.id === selectedZoneId)
    ) {
      setSelectedZoneId(activeZones[0].id);
    }
  }, [activeZones, selectedZoneId]);

  const selectedZone = useMemo(
    () => activeZones.find((z) => z.id === selectedZoneId) ?? null,
    [activeZones, selectedZoneId]
  );

  const deliveryFee = useMemo(() => {
    if (deliveryType !== "domicilio") return 0;
    if (selectedZone) return Number(selectedZone.fee);
    return Number(settings.delivery_fee);
  }, [deliveryType, selectedZone, settings.delivery_fee]);

  const grandTotal = useMemo(
    () => subtotal + deliveryFee,
    [subtotal, deliveryFee]
  );

  if (!isOpen) return null;

  const handleClose = () => {
    if (step === "success") {
      setStep("cart");
      setConfirmedOrder(null);
    }
    setError(null);
    onClose();
  };

  const handleClearSavedProfile = () => {
    clearCustomerProfile();
    setCustomerName("");
    setCustomerPhone("");
    setAddress("");
    setHasAutofill(false);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!settings.is_open) {
      setError("El local está cerrado en este momento.");
      return;
    }
    if (items.length === 0) {
      setError("Tu carrito está vacío.");
      return;
    }
    if (customerName.trim().length < 2) {
      setError("Por favor ingresa tu nombre completo.");
      return;
    }
    const cleanPhone = customerPhone.replace(/\D/g, "");
    if (cleanPhone.length < 7) {
      setError("Por favor ingresa un número de teléfono válido.");
      return;
    }
    if (deliveryType === "domicilio") {
      if (activeZones.length > 0 && !selectedZone) {
        setError("Selecciona tu barrio para calcular el domicilio.");
        return;
      }
      if (address.trim().length < 5) {
        setError("Ingresa tu dirección exacta para el domicilio.");
        return;
      }
    }
    if (deliveryType === "mesa" && tableNumber.trim().length === 0) {
      setError("Ingresa el número de tu mesa.");
      return;
    }

    setSubmitting(true);
    try {
      const fullAddress =
        deliveryType === "domicilio"
          ? selectedZone
            ? `${address.trim()} (${selectedZone.neighborhood})`
            : address.trim()
          : null;

      const order = await createOrder({
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        delivery_type: deliveryType,
        address: fullAddress,
        table_number: deliveryType === "mesa" ? tableNumber.trim() : null,
        order_source: "web",
        delivery_zone_id:
          deliveryType === "domicilio" && selectedZone ? selectedZone.id : null,
        payment_method: paymentMethod,
        delivery_fee: deliveryFee,
        total_amount: grandTotal,
        items: items.map((ci) => ({
          product_id: ci.product.id,
          product_name: ci.product.name,
          quantity: ci.quantity,
          unit_price: getCartItemUnitPrice(ci),
          notes: ci.notes || null,
          selected_addons: ci.selectedAddons ?? [],
        })),
      });

      // Save customer profile for future fast checkouts (RF-19)
      saveCustomerProfile({
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        delivery_type: deliveryType,
        delivery_zone_id: selectedZoneId,
        address: address.trim(),
        payment_method: paymentMethod,
      });
      setHasAutofill(true);

      const msg = buildWhatsAppOrderMessage(
        order,
        settings,
        selectedZone?.neighborhood ?? null
      );
      const url = buildWhatsAppUrl(settings.whatsapp_number, msg);

      setConfirmedOrder(order);
      setWhatsappMessage(msg);
      setWhatsappUrl(url);
      clearCart();
      setStep("success");

      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No pudimos registrar el pedido. Intenta nuevamente."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stone-950/65 backdrop-blur-xs"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Carrito y finalización de pedido"
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
              {step === "success" ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              ) : (
                <ShoppingBag className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-stone-900">
                {step === "cart" && "Tu Pedido"}
                {step === "checkout" && "Datos de Entrega"}
                {step === "success" && "¡Pedido Registrado!"}
              </h2>
              <p className="text-xs text-stone-500">
                {step === "cart" && `${items.length} línea(s) en tu carrito`}
                {step === "checkout" && "Paso final antes de abrir WhatsApp"}
                {step === "success" &&
                  confirmedOrder &&
                  `Código ${formatOrderCode(confirmedOrder.order_number)}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar carrito"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-stone-100 text-stone-600 transition hover:bg-stone-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {step === "cart" && (
            <>
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-stone-100 text-stone-400">
                    <ShoppingBag className="h-8 w-8" />
                  </div>
                  <p className="text-base font-bold text-stone-800">
                    Tu carrito está vacío
                  </p>
                  <p className="mt-1 max-w-xs text-sm text-stone-500">
                    Agrega hamburguesas, perros, salchipapas o bebidas del menú
                    para armar tu pedido.
                  </p>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="mt-6 rounded-2xl bg-stone-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-stone-800"
                  >
                    Explorar menú
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {items.map((item) => {
                    const unitPrice = getCartItemUnitPrice(item);
                    return (
                      <div
                        key={item.cartItemId}
                        className="flex gap-3 rounded-2xl border border-stone-100 bg-stone-50/70 p-3"
                      >
                        <img
                          src={
                            item.product.image_url ||
                            "/images/hamburguesa-especial.jpg"
                          }
                          alt={item.product.name}
                          className="h-18 w-18 shrink-0 rounded-xl object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="truncate text-sm font-bold text-stone-900">
                              {item.product.name}
                            </h3>
                            <button
                              type="button"
                              onClick={() => removeItem(item.cartItemId)}
                              aria-label="Eliminar producto"
                              className="text-stone-400 transition hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          {item.selectedAddons &&
                            item.selectedAddons.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {item.selectedAddons.map((addon) => (
                                  <span
                                    key={addon.id}
                                    className="rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800"
                                  >
                                    +{addon.name} ({formatCOP(addon.price)})
                                  </span>
                                ))}
                              </div>
                            )}

                          {item.notes && (
                            <p className="mt-1 line-clamp-2 text-xs font-medium text-stone-600">
                              Nota: {item.notes}
                            </p>
                          )}

                          <div className="mt-2.5 flex items-center justify-between">
                            <span className="text-sm font-extrabold text-stone-900">
                              {formatCOP(unitPrice * item.quantity)}
                            </span>

                            <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-white p-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuantity(
                                    item.cartItemId,
                                    item.quantity - 1
                                  )
                                }
                                aria-label="Quitar uno"
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-700 hover:bg-stone-100"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-6 text-center text-xs font-extrabold text-stone-900">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuantity(
                                    item.cartItemId,
                                    item.quantity + 1
                                  )
                                }
                                aria-label="Agregar uno"
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-700 hover:bg-stone-100"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {step === "checkout" && (
            <form
              id="pideya-checkout-form"
              onSubmit={handleSubmitOrder}
              className="space-y-4"
            >
              {hasAutofill && (
                <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-[11px] font-semibold text-emerald-800">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" />
                    Datos autocompletados de tu último pedido
                  </span>
                  <button
                    type="button"
                    onClick={handleClearSavedProfile}
                    className="font-extrabold underline hover:text-emerald-950"
                  >
                    Limpiar
                  </button>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Delivery Type Toggle (RF-04, RF-14) */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  ¿Cómo recibes tu pedido?
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryType("domicilio")}
                    className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-3 text-center transition ${
                      deliveryType === "domicilio"
                        ? "border-orange-600 bg-orange-50 text-orange-800"
                        : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"
                    }`}
                  >
                    <Truck className="h-4 w-4" />
                    <span className="text-[11px] font-extrabold">Domicilio</span>
                    <span className="text-[10px] font-medium opacity-80">
                      {selectedZone
                        ? `+${formatCOP(selectedZone.fee)}`
                        : settings.delivery_fee > 0
                        ? `+${formatCOP(settings.delivery_fee)}`
                        : "Gratis"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryType("recoger")}
                    className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-3 text-center transition ${
                      deliveryType === "recoger"
                        ? "border-orange-600 bg-orange-50 text-orange-800"
                        : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"
                    }`}
                  >
                    <Store className="h-4 w-4" />
                    <span className="text-[11px] font-extrabold">Recoger</span>
                    <span className="text-[10px] font-medium opacity-80">
                      Sin costo
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryType("mesa")}
                    className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-3 text-center transition ${
                      deliveryType === "mesa"
                        ? "border-orange-600 bg-orange-50 text-orange-800"
                        : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"
                    }`}
                  >
                    <Utensils className="h-4 w-4" />
                    <span className="text-[11px] font-extrabold">En Mesa</span>
                    <span className="text-[10px] font-medium opacity-80">
                      Local / QR
                    </span>
                  </button>
                </div>
              </div>

              {/* Customer Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="customer-name"
                  className="text-xs font-bold text-stone-700"
                >
                  Tu nombre *
                </label>
                <input
                  id="customer-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ej: Carlos Pérez"
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                />
              </div>

              {/* Customer Phone */}
              <div className="space-y-1.5">
                <label
                  htmlFor="customer-phone"
                  className="text-xs font-bold text-stone-700"
                >
                  WhatsApp / Teléfono *
                </label>
                <input
                  id="customer-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Ej: 300 123 4567"
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                />
              </div>

              {/* Conditional Delivery Fields */}
              {deliveryType === "domicilio" && (
                <>
                  {/* Delivery Zone Selector (RF-15) */}
                  {activeZones.length > 0 && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="customer-zone"
                        className="flex items-center gap-1 text-xs font-bold text-stone-700"
                      >
                        <Truck className="h-3.5 w-3.5 text-orange-600" />
                        Barrio / Zona de entrega *
                      </label>
                      <select
                        id="customer-zone"
                        required
                        value={selectedZoneId}
                        onChange={(e) => setSelectedZoneId(e.target.value)}
                        className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm font-semibold text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                      >
                        {activeZones.map((zone) => (
                          <option key={zone.id} value={zone.id}>
                            {zone.neighborhood} —{" "}
                            {zone.fee > 0 ? formatCOP(zone.fee) : "Gratis"}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="customer-address"
                      className="flex items-center gap-1 text-xs font-bold text-stone-700"
                    >
                      <MapPin className="h-3.5 w-3.5 text-orange-600" />
                      Dirección exacta *
                    </label>
                    <input
                      id="customer-address"
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Ej: Calle 100 # 45-20 Apto 301"
                      className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                    />
                  </div>
                </>
              )}

              {deliveryType === "mesa" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="customer-table"
                    className="flex items-center gap-1 text-xs font-bold text-stone-700"
                  >
                    <Utensils className="h-3.5 w-3.5 text-orange-600" />
                    Número de Mesa *
                  </label>
                  <input
                    id="customer-table"
                    type="text"
                    required
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    placeholder="Ej: 4"
                    className="w-full rounded-2xl border border-orange-300 bg-orange-50/50 px-4 py-3 text-sm font-extrabold text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                  />
                </div>
              )}

              {deliveryType === "recoger" && (
                <div className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs text-stone-600">
                  <span className="font-bold text-stone-800">
                    Punto de recogida:
                  </span>{" "}
                  {settings.store_address}
                </div>
              )}

              {/* Payment Method (RF-04) */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Método de pago
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      id: "efectivo" as PaymentMethod,
                      label: "Efectivo",
                      icon: Banknote,
                    },
                    {
                      id: "nequi" as PaymentMethod,
                      label: "Nequi",
                      icon: Smartphone,
                    },
                    {
                      id: "daviplata" as PaymentMethod,
                      label: "Daviplata",
                      icon: Smartphone,
                    },
                    {
                      id: "transferencia" as PaymentMethod,
                      label: "Transferencia",
                      icon: CreditCard,
                    },
                  ].map((pm) => {
                    const Icon = pm.icon;
                    const active = paymentMethod === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`flex items-center justify-center gap-2 rounded-2xl border-2 px-3 py-2.5 text-center transition ${
                          active
                            ? "border-orange-600 bg-orange-50 text-orange-800"
                            : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="text-xs font-bold">{pm.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mini Summary */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 text-xs">
                <p className="mb-2 font-bold text-stone-800">
                  Resumen ({items.reduce((a, b) => a + b.quantity, 0)} prod.)
                </p>
                <div className="space-y-1 text-stone-600">
                  {items.map((item) => (
                    <div
                      key={item.cartItemId}
                      className="flex justify-between gap-2"
                    >
                      <span className="truncate">
                        {item.quantity}x {item.product.name}
                        {item.selectedAddons.length > 0
                          ? ` (+${item.selectedAddons.length} extra)`
                          : ""}
                      </span>
                      <span className="shrink-0 font-semibold text-stone-800">
                        {formatCOP(getCartItemUnitPrice(item) * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </form>
          )}

          {step === "success" && confirmedOrder && (
            <div className="space-y-4 py-2">
              <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/25">
                  <Check className="h-7 w-7" />
                </div>
                <span className="inline-block rounded-full bg-emerald-200/70 px-3 py-1 text-xs font-extrabold text-emerald-900">
                  Pedido {formatOrderCode(confirmedOrder.order_number)}
                </span>
                <h3 className="mt-2 text-lg font-extrabold text-stone-900">
                  ¡Tu pedido está listo para WhatsApp!
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  Ya enviamos tu orden a cocina. Si WhatsApp no se abrió
                  automáticamente, pulsa el botón verde de abajo para confirmar.
                </p>
              </div>

              {/* Message Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    Vista previa del mensaje
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1 text-xs font-bold text-stone-700 transition hover:bg-stone-200"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar texto
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-2xl border border-stone-200 bg-stone-950 p-4 font-mono text-xs leading-relaxed text-stone-100">
                  {whatsappMessage}
                </pre>
              </div>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-5 py-4 text-sm font-extrabold text-stone-950 shadow-lg shadow-emerald-600/20 transition hover:bg-[#1ebe5d]"
              >
                <Send className="h-4 w-4" />
                Abrir WhatsApp y Enviar Pedido
                <ExternalLink className="h-4 w-4" />
              </a>

              <button
                type="button"
                onClick={handleClose}
                className="w-full rounded-2xl border border-stone-200 py-3 text-xs font-bold text-stone-700 transition hover:bg-stone-50"
              >
                Volver al menú
              </button>
            </div>
          )}
        </div>

        {/* Footer Totals & Action */}
        {step !== "success" && items.length > 0 && (
          <div className="border-t border-stone-100 bg-white px-5 py-4">
            <div className="mb-3 space-y-1 text-sm">
              <div className="flex justify-between text-stone-500">
                <span>Subtotal</span>
                <span className="font-semibold text-stone-800">
                  {formatCOP(subtotal)}
                </span>
              </div>
              {step === "checkout" && (
                <div className="flex justify-between text-stone-500">
                  <span>
                    {deliveryType === "domicilio"
                      ? selectedZone
                        ? `Domicilio (${selectedZone.neighborhood})`
                        : "Domicilio"
                      : deliveryType === "mesa"
                      ? `Mesa #${tableNumber || "?"}`
                      : "Recoger en local"}
                  </span>
                  <span className="font-semibold text-stone-800">
                    {deliveryType === "domicilio"
                      ? deliveryFee > 0
                        ? formatCOP(deliveryFee)
                        : "Gratis"
                      : "$0"}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-base font-extrabold text-stone-950">
                <span>Total</span>
                <span>
                  {formatCOP(step === "checkout" ? grandTotal : subtotal)}
                </span>
              </div>
            </div>

            {step === "cart" ? (
              <button
                type="button"
                disabled={!settings.is_open}
                onClick={() => setStep("checkout")}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-600/25 transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:shadow-none"
              >
                {settings.is_open
                  ? "Continuar con mis datos"
                  : "Local cerrado actualmente"}
              </button>
            ) : (
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep("cart");
                  }}
                  className="rounded-2xl border border-stone-200 px-4 py-3.5 text-sm font-bold text-stone-700 transition hover:bg-stone-50"
                >
                  Atrás
                </button>
                <button
                  type="submit"
                  form="pideya-checkout-form"
                  disabled={submitting || !settings.is_open}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#16A34A] px-4 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-[#15803D] disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {submitting
                    ? "Registrando..."
                    : "Enviar Pedido por WhatsApp"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
