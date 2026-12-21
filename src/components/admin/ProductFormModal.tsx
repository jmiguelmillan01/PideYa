"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, Check, ImageIcon, Sparkles, Upload, X } from "lucide-react";
import type { Addon, Category, Product } from "@/types";
import { saveProduct, uploadProductImage } from "@/lib/data/repository";
import { formatCOP } from "@/lib/format";

interface ProductFormModalProps {
  isOpen: boolean;
  categories: Category[];
  addons: Addon[];
  initialAddonIds: string[];
  editingProduct: Product | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ProductFormModal({
  isOpen,
  categories,
  addons,
  initialAddonIds,
  editingProduct,
  onClose,
  onSaved,
}: ProductFormModalProps) {
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingProduct) {
      setName(editingProduct.name);
      setCategoryId(editingProduct.category_id);
      setPrice(String(editingProduct.price));
      setDescription(editingProduct.description);
      setImageUrl(editingProduct.image_url);
      setIsAvailable(editingProduct.is_available);
      setSelectedAddonIds(initialAddonIds);
    } else {
      setName("");
      setCategoryId(categories[0]?.id ?? "");
      setPrice("");
      setDescription("");
      setImageUrl("/images/hamburguesa-especial.jpg");
      setIsAvailable(true);
      setSelectedAddonIds([]);
    }
    setError(null);
  }, [isOpen, editingProduct, categories, initialAddonIds]);

  if (!isOpen) return null;

  const toggleAddon = (id: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Por favor selecciona un archivo de imagen válido.");
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const url = await uploadProductImage(file);
      setImageUrl(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo subir la imagen."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedPrice = Number(price);
    if (!name.trim()) {
      setError("El nombre del producto es obligatorio.");
      return;
    }
    if (!categoryId) {
      setError("Selecciona una categoría.");
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setError("Ingresa un precio válido.");
      return;
    }

    setSaving(true);
    try {
      await saveProduct({
        id: editingProduct?.id,
        category_id: categoryId,
        name: name.trim(),
        description: description.trim(),
        price: parsedPrice,
        image_url: imageUrl.trim() || "/images/hamburguesa-especial.jpg",
        is_available: isAvailable,
        addon_ids: selectedAddonIds,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar el producto."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
          <h2 className="text-base font-extrabold text-stone-900">
            {editingProduct ? "Editar Producto" : "Nuevo Producto"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-stone-100 text-stone-600 hover:bg-stone-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          id="admin-product-form"
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto p-5"
        >
          {error && (
            <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Photo upload & preview */}
          <div className="flex items-center gap-4">
            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt="Vista previa"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-stone-400">
                  <ImageIcon className="h-7 w-7" />
                </div>
              )}
            </div>

            <div className="flex-1 space-y-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-100">
                <Upload className="h-4 w-4 text-orange-600" />
                <span>{uploading ? "Subiendo..." : "Subir foto"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="O pega la URL de la imagen"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-stone-700 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700">
                Nombre del producto *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Hamburguesa Especial"
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700">
                Categoría *
              </label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700">
                Precio (COP) *
              </label>
              <input
                type="number"
                required
                min={0}
                step={500}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="18000"
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-end">
              <label className="flex w-full cursor-pointer items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5">
                <span className="text-xs font-bold text-stone-700">
                  Disponible ahora
                </span>
                <input
                  type="checkbox"
                  checked={isAvailable}
                  onChange={(e) => setIsAvailable(e.target.checked)}
                  className="h-4 w-4 accent-orange-600"
                />
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700">
              Descripción / ingredientes
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe los ingredientes para abrir el apetito..."
              className="w-full resize-none rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-800 focus:border-orange-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Associated Addons (RF-13) */}
          {addons.length > 0 && (
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-bold text-stone-700">
                <Sparkles className="h-3.5 w-3.5 text-orange-600" />
                Adiciones disponibles para este producto
              </label>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {addons.map((addon) => {
                  const checked = selectedAddonIds.includes(addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => toggleAddon(addon.id)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                        checked
                          ? "border-orange-500 bg-orange-50 text-orange-950"
                          : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate font-semibold">
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            checked
                              ? "border-orange-600 bg-orange-600 text-white"
                              : "border-stone-300 bg-white"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <span className="truncate">{addon.name}</span>
                      </span>
                      <span className="ml-1.5 shrink-0 font-bold text-orange-700">
                        +{formatCOP(addon.price)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </form>

        <div className="flex justify-end gap-2.5 border-t border-stone-100 bg-white px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-stone-200 px-4 py-2.5 text-xs font-bold text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="admin-product-form"
            disabled={saving || uploading}
            className="rounded-2xl bg-orange-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-orange-700 disabled:opacity-60"
          >
            {saving
              ? "Guardando..."
              : editingProduct
              ? "Guardar Cambios"
              : "Crear Producto"}
          </button>
        </div>
      </div>
    </div>
  );
}
