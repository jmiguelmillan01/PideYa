import type { Metadata } from "next";
import { KitchenDisplayClient } from "@/components/admin/KitchenDisplayClient";

export const metadata: Metadata = {
  title: "Pantalla de Cocina (KDS) | PideYa",
  description: "Comandas en tiempo real para la plancha con alerta sonora.",
};

export default function KitchenDisplayPage() {
  return <KitchenDisplayClient />;
}
