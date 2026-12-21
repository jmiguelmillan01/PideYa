"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, ExternalLink, Printer, QrCode } from "lucide-react";

interface TableQrGeneratorProps {
  storeName: string;
}

export function TableQrGenerator({ storeName }: TableQrGeneratorProps) {
  const [tableNumber, setTableNumber] = useState("1");
  const [origin, setOrigin] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const targetUrl = origin
    ? `${origin}/?mesa=${encodeURIComponent(tableNumber.trim() || "1")}`
    : "";

  useEffect(() => {
    if (!targetUrl) return;
    QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: "#1c1917",
        light: "#ffffff",
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(""));
  }, [targetUrl]);

  const handlePrintCard = () => {
    if (!qrDataUrl) return;
    const win = window.open("", "_blank", "width=460,height=620");
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html lang="es">
        <head>
          <title>QR Mesa ${tableNumber} - ${storeName}</title>
          <style>
            body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #faf8f5; }
            .card { text-align: center; background: white; border: 3px solid #1c1917; border-radius: 24px; padding: 32px; max-width: 340px; }
            h1 { margin: 0; font-size: 26px; color: #1c1917; }
            .mesa { display: inline-block; margin-top: 10px; background: #ea580c; color: white; font-weight: 800; padding: 6px 18px; border-radius: 999px; font-size: 18px; }
            img { margin: 20px auto; display: block; width: 240px; height: 240px; }
            p { color: #57534e; font-size: 14px; margin: 0; }
          </style>
        </head>
        <body>
          <div class="card">
            <h1>${storeName}</h1>
            <div class="mesa">MESA #${tableNumber || "1"}</div>
            <img src="${qrDataUrl}" alt="QR Mesa" />
            <p><strong>Escanea con tu cámara</strong> para ver el menú y pedir directo desde tu mesa.</p>
          </div>
          <script>window.onload = () => window.print();</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div className="rounded-3xl border border-stone-200/80 bg-white p-6 shadow-xs">
      <div className="flex items-center gap-2">
        <QrCode className="h-5 w-5 text-orange-600" />
        <h2 className="text-base font-extrabold text-stone-900">
          Generador de QR para Mesas
        </h2>
      </div>
      <p className="mt-0.5 text-xs text-stone-500">
        Imprime y pega cada QR en tus mesas. Al escanearlo, el cliente entra al
        menú con su número de mesa prellenado automáticamente.
      </p>

      <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-stone-200 bg-stone-50 p-4">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Código QR Mesa ${tableNumber}`}
              className="h-44 w-44 rounded-2xl bg-white p-2 shadow-xs"
            />
          ) : (
            <div className="h-44 w-44 animate-pulse rounded-2xl bg-stone-200" />
          )}
          <span className="mt-2.5 rounded-full bg-orange-600 px-3 py-0.5 text-xs font-extrabold text-white">
            MESA #{tableNumber || "1"}
          </span>
        </div>

        <div className="flex-1 space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="qr-table-number"
              className="text-xs font-bold text-stone-700"
            >
              Número o nombre de mesa
            </label>
            <input
              id="qr-table-number"
              type="text"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder="Ej: 4"
              className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-extrabold text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {["1", "2", "3", "4", "5", "6", "Barra"].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTableNumber(preset)}
                className={`rounded-xl px-3 py-1 text-xs font-bold transition ${
                  tableNumber === preset
                    ? "bg-stone-950 text-white"
                    : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          {targetUrl && (
            <p className="break-all rounded-xl bg-stone-100 px-3 py-2 font-mono text-[11px] text-stone-600">
              {targetUrl}
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`pideya-mesa-${tableNumber || "1"}.png`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-stone-950 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-stone-800"
              >
                <Download className="h-3.5 w-3.5" />
                Descargar PNG
              </a>
            )}
            <button
              type="button"
              onClick={handlePrintCard}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-orange-700"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir tarjeta
            </button>
            {targetUrl && (
              <a
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Probar link
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
