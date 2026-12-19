"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Flame,
  Lock,
  Mail,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import { DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASS } from "@/lib/data/demo-seed";
import { isDemoMode, signInAdmin, type AdminUser } from "@/lib/data/repository";

interface AdminLoginViewProps {
  onSuccess: (user: AdminUser) => void;
}

export function AdminLoginView({ onSuccess }: AdminLoginViewProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const demo = isDemoMode();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await signInAdmin(email, password);
      onSuccess(user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al iniciar sesión"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoQuickAccess = async () => {
    setError(null);
    setEmail(DEMO_ADMIN_EMAIL);
    setPassword(DEMO_ADMIN_PASS);
    setLoading(true);
    try {
      const user = await signInAdmin(DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASS);
      onSuccess(user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error en acceso demo"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF8F5] px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 transition hover:text-stone-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al catálogo público
        </Link>

        <div className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xl shadow-stone-900/5">
          {/* Header */}
          <div className="bg-stone-950 px-6 py-7 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-orange-600 shadow-lg shadow-orange-600/30">
                <Flame className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight">
                  Panel Administrativo
                </h1>
                <p className="text-xs text-stone-400">
                  PideYa · Control de menú, stock y pedidos
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-5 p-6">
            {demo && (
              <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                  <div className="space-y-2 text-xs">
                    <p className="font-extrabold text-orange-950">
                      Modo Demo Local Activo
                    </p>
                    <p className="leading-relaxed text-orange-900/80">
                      Aún no hay variables de Supabase configuradas. Puedes
                      entrar al panel completo con un clic o usando:
                      <br />
                      <span className="font-mono font-bold">
                        {DEMO_ADMIN_EMAIL}
                      </span>{" "}
                      /{" "}
                      <span className="font-mono font-bold">
                        {DEMO_ADMIN_PASS}
                      </span>
                    </p>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleDemoQuickAccess}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-orange-700"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Acceso Demo Admin (1 clic)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-email"
                  className="text-xs font-bold text-stone-700"
                >
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                  <input
                    id="admin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@pideya.co"
                    className="w-full rounded-2xl border border-stone-200 bg-stone-50 py-3 pr-4 pl-10 text-sm font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password"
                  className="text-xs font-bold text-stone-700"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                  <input
                    id="admin-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-2xl border border-stone-200 bg-stone-50 py-3 pr-4 pl-10 text-sm font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-2xl bg-stone-950 py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-stone-800 disabled:opacity-60"
              >
                {loading ? "Verificando..." : "Iniciar Sesión"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
