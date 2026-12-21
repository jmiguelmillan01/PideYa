import type { Metadata } from "next";
import { MiniPosClient } from "@/components/admin/MiniPosClient";

export const metadata: Metadata = {
  title: "Mini POS Local | PideYa",
  description: "Registro rápido de ventas presenciales y en mesa.",
};

export default function MiniPosPage() {
  return <MiniPosClient />;
}
