import type { Metadata } from "next";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export const metadata: Metadata = {
  title: "Panel Administrativo | PideYa",
  description: "Gestión de menú, disponibilidad, pedidos y configuración de PideYa.",
};

export default function AdminPage() {
  return <AdminDashboardClient />;
}
