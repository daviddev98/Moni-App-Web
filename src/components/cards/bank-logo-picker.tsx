"use client";

import * as React from "react";
import { Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  CARD_NETWORKS,
  CARD_STYLE_LABELS,
  CARD_STYLES,
  type CardNetwork,
  type CardStyle,
} from "@/domain/finance/account";
import { cn } from "@/lib/utils";
import {
  BankLogoSvg,
  CardNetworkLogo,
  HONDURAS_BANKS,
  resolveBankLogoSrc,
  vectorizeLogoFile,
} from "./card-visuals";

interface BankLogoAndNetworkPickerProps {
  readonly cardNetwork: CardNetwork | null;
  readonly onCardNetworkChange: (next: CardNetwork | null) => void;
  readonly bankLogo: string | null;
  readonly onBankLogoChange: (next: string | null) => void;
  readonly onSelectBankColor?: (hex: string) => void;
}

export function BankLogoAndNetworkPicker({
  cardNetwork,
  onCardNetworkChange,
  bankLogo,
  onBankLogoChange,
  onSelectBankColor,
}: BankLogoAndNetworkPickerProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [vectorizing, setVectorizing] = React.useState(false);
  const resolvedLogo = resolveBankLogoSrc(bankLogo);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("El archivo del logo no debe superar 2 MB.");
      return;
    }
    setVectorizing(true);
    try {
      const svgUri = await vectorizeLogoFile(file);
      onBankLogoChange(svgUri);
      toast.success("Logo vectorizado listo");
    } catch {
      toast.error("No se pudo procesar la imagen del logo.");
    } finally {
      setVectorizing(false);
      e.target.value = "";
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-3.5">
      {/* Card Network Selector */}
      <div className="space-y-2">
        <Label className="text-xs font-medium">Red de tarjeta</Label>
        <div className="grid grid-cols-4 gap-2">
          {CARD_NETWORKS.map((net) => {
            const active = cardNetwork === net;
            return (
              <button
                key={net}
                type="button"
                onClick={() => onCardNetworkChange(active ? null : net)}
                className={cn(
                  "flex h-11 items-center justify-center rounded-xl border px-2 transition-all",
                  active
                    ? "border-primary bg-neutral-950 text-white ring-1 ring-primary"
                    : "border-border bg-card text-foreground hover:bg-muted"
                )}
                aria-pressed={active}
                aria-label={net}
              >
                <CardNetworkLogo network={net} className="h-5" />
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onCardNetworkChange(null)}
            className={cn(
              "flex h-11 items-center justify-center rounded-xl border px-2 text-xs font-medium transition-all",
              cardNetwork === null
                ? "border-primary bg-accent text-accent-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-muted"
            )}
          >
            Ninguna
          </button>
        </div>
      </div>

      {/* Honduras Banks Catalog + Custom Upload */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs font-medium">Logo del banco (Honduras)</Label>
          <div className="flex items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/svg+xml,image/png,image/jpeg,image/webp"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={vectorizing}
              onClick={() => fileInputRef.current?.click()}
              className="h-7 gap-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              {vectorizing ? "Vectorizando..." : "Subir otro"}
            </Button>
            {bankLogo && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => onBankLogoChange(null)}
                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                aria-label="Quitar logo"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        {/* Custom uploaded preview */}
        {resolvedLogo && resolvedLogo.startsWith("data:image/") && (
          <div className="flex items-center justify-between rounded-xl bg-neutral-950 px-3.5 py-2 text-white border border-white/10">
            <BankLogoSvg logo={resolvedLogo} size="sm" />
            <span className="text-[11px] text-white/60">Logo personalizado</span>
          </div>
        )}

        {/* Real Honduras bank PNG catalog grid */}
        <div className="grid grid-cols-3 gap-1.5 max-h-44 overflow-y-auto pr-1">
          {HONDURAS_BANKS.map((bank) => {
            const active = resolvedLogo === bank.path;
            return (
              <button
                key={bank.slug}
                type="button"
                onClick={() => {
                  if (active) {
                    onBankLogoChange(null);
                  } else {
                    onBankLogoChange(bank.path);
                    onSelectBankColor?.(bank.defaultColor);
                  }
                }}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-all",
                  active
                    ? "border-primary bg-primary/10 ring-1 ring-primary"
                    : "border-border bg-card hover:bg-muted/60"
                )}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-white p-0.5 ring-1 ring-black/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={bank.path}
                    alt={bank.name}
                    className="h-full w-full object-contain"
                  />
                </span>
                <span className="truncate text-[11px] font-medium">{bank.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export const CARD_COLOR_SWATCHES = [
  "#0ea5e9",
  "#2563eb",
  "#dc2626",
  "#e11d48",
  "#059669",
  "#2dd4bf",
  "#facc15",
  "#d97706",
  "#7c3aed",
  "#111827",
] as const;

export function CardStylePicker({
  cardStyle,
  onCardStyleChange,
  color,
  onColorChange,
}: {
  readonly cardStyle: CardStyle;
  readonly onCardStyleChange: (next: CardStyle) => void;
  readonly color: string;
  readonly onColorChange: (next: string) => void;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3.5">
      <div className="space-y-2">
        <Label className="text-xs font-medium">Diseño de tarjeta</Label>
        <div className="grid grid-cols-3 gap-1.5">
          {CARD_STYLES.map((style) => {
            const active = cardStyle === style;
            return (
              <button
                key={style}
                type="button"
                onClick={() => onCardStyleChange(style)}
                className={cn(
                  "rounded-lg border px-2.5 py-2 text-xs font-medium transition-all text-center",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {CARD_STYLE_LABELS[style]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs font-medium">Color base</Label>
        <div className="flex flex-wrap items-center gap-2">
          {CARD_COLOR_SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => onColorChange(swatch)}
              className={cn(
                "h-7 w-7 rounded-full border-2 transition-transform",
                color.toLowerCase() === swatch.toLowerCase()
                  ? "scale-110 border-foreground ring-2 ring-ring"
                  : "border-black/15 dark:border-white/15"
              )}
              style={{ backgroundColor: swatch }}
              aria-label={`Color ${swatch}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
