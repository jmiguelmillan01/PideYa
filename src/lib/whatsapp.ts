import type { Order, StoreSettings } from "@/types";
import { DELIVERY_LABELS, PAYMENT_LABELS, formatCOP } from "@/lib/format";

export function sanitizeWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("3")) {
    return `57${digits}`;
  }
  return digits;
}

export function buildWhatsAppOrderMessage(
  order: Order,
  settings: StoreSettings,
  zoneName?: string | null
): string {
  const subtotal = order.items.reduce(
    (acc, item) => acc + item.unit_price * item.quantity,
    0
  );

  const lines: string[] = [
    `*NUEVO PEDIDO #${order.order_number} - ${settings.store_name}* 🍔🔥`,
    `--------------------------`,
    `*Cliente:* ${order.customer_name}`,
    `*Teléfono:* ${order.customer_phone}`,
    `*Entrega:* ${DELIVERY_LABELS[order.delivery_type]}`,
  ];

  if (order.delivery_type === "mesa" && order.table_number) {
    lines.push(`*Mesa:* #${order.table_number}`);
  }

  if (order.delivery_type === "domicilio") {
    if (zoneName) {
      lines.push(`*Barrio:* ${zoneName}`);
    }
    if (order.address) {
      lines.push(`*Dirección:* ${order.address}`);
    }
  }

  lines.push(`*Pago:* ${PAYMENT_LABELS[order.payment_method]}`);
  lines.push(``);
  lines.push(`*DETALLE DEL PEDIDO:*`);

  for (const item of order.items) {
    lines.push(
      `• ${item.quantity}x ${item.product_name} (${formatCOP(item.unit_price)} c/u)`
    );
    if (item.selected_addons && item.selected_addons.length > 0) {
      for (const addon of item.selected_addons) {
        lines.push(`  + ${addon.name} (${formatCOP(addon.price)})`);
      }
    }
    if (item.notes && item.notes.trim().length > 0) {
      lines.push(`  _Nota: ${item.notes.trim()}_`);
    }
  }

  lines.push(``);
  lines.push(`--------------------------`);
  lines.push(`*Subtotal:* ${formatCOP(subtotal)}`);

  if (order.delivery_type === "domicilio") {
    lines.push(
      `*Domicilio:* ${order.delivery_fee > 0 ? formatCOP(order.delivery_fee) : "Gratis"}`
    );
  }

  lines.push(`*TOTAL A PAGAR: ${formatCOP(order.total_amount)}*`);

  return lines.join("\n");
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const cleanPhone = sanitizeWhatsAppNumber(phone);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}
