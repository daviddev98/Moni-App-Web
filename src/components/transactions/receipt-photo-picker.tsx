"use client";

import * as React from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface ReceiptPhotoPickerProps {
  readonly value: string | null;
  readonly onChange: (next: string | null) => void;
}

/**
 * Compresses a captured/selected receipt photo into a compact JPEG data URI
 * (max 1024px on longest edge, quality 0.72) so it stores cleanly and loads fast.
 */
async function compressReceiptImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo leer la imagen."));
      el.src = objectUrl;
    });

    const maxEdge = 1024;
    const scale = Math.min(maxEdge / img.width, maxEdge / img.height, 1);
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas no disponible.");
    ctx.drawImage(img, 0, 0, w, h);

    const dataUri = canvas.toDataURL("image/jpeg", 0.72);
    if (dataUri.length > 440_000) {
      return canvas.toDataURL("image/jpeg", 0.52);
    }
    return dataUri;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ReceiptPhotoPicker({ value, onChange }: ReceiptPhotoPickerProps) {
  const cameraInputRef = React.useRef<HTMLInputElement | null>(null);
  const galleryInputRef = React.useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast.error("La imagen es demasiado grande (máx. 15 MB).");
      return;
    }
    setBusy(true);
    try {
      const compressed = await compressReceiptImage(file);
      onChange(compressed);
      toast.success("Foto de factura adjuntada");
    } catch {
      toast.error("No se pudo procesar la foto de la factura.");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-medium">Factura (opcional)</Label>
        <div className="flex items-center gap-1.5">
          {/* Rear camera capture on mobile/tablet */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handleFile(e)}
            className="hidden"
          />
          {/* Standard image picker */}
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFile(e)}
            className="hidden"
          />

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => cameraInputRef.current?.click()}
            className="h-8 gap-1.5 text-xs"
          >
            <Camera className="h-3.5 w-3.5" />
            {busy ? "Procesando..." : "Tomar foto"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => galleryInputRef.current?.click()}
            className="h-8 gap-1.5 text-xs"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Galería
          </Button>
        </div>
      </div>

      {value && (
        <div className="relative overflow-hidden rounded-lg border border-border bg-background">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt="Foto de factura"
            className="max-h-40 w-full object-contain bg-muted/40"
          />
          <Button
            type="button"
            size="icon"
            variant="destructive"
            onClick={() => onChange(null)}
            className="absolute right-2 top-2 h-7 w-7 rounded-full shadow"
            aria-label="Quitar foto de factura"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
