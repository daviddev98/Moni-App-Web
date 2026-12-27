"use client";

import * as React from "react";
import type { CardNetwork } from "@/domain/finance/account";
import { cn } from "@/lib/utils";

export interface HondurasBankLogo {
  readonly slug: string;
  readonly name: string;
  readonly path: string;
  readonly defaultColor: string;
}

/**
 * Official Honduras commercial banks catalog (CNBS / AHIBA) with local PNG resources in /public/banks/.
 */
export const HONDURAS_BANKS: readonly HondurasBankLogo[] = [
  { slug: "bac", name: "BAC Credomatic", path: "/banks/bac.png", defaultColor: "#dc2626" },
  { slug: "atlantida", name: "Banco Atlántida", path: "/banks/atlantida.png", defaultColor: "#e11d48" },
  { slug: "ficohsa", name: "Banco Ficohsa", path: "/banks/ficohsa.png", defaultColor: "#0284c7" },
  { slug: "occidente", name: "Banco de Occidente", path: "/banks/occidente.png", defaultColor: "#15803d" },
  { slug: "banpais", name: "Banpaís", path: "/banks/banpais.png", defaultColor: "#2563eb" },
  { slug: "davivienda", name: "Davivienda", path: "/banks/davivienda.png", defaultColor: "#dc2626" },
  { slug: "lafise", name: "Banco Lafise", path: "/banks/lafise.png", defaultColor: "#059669" },
  { slug: "promerica", name: "Banco Promerica", path: "/banks/promerica.png", defaultColor: "#16a34a" },
  { slug: "cuscatlan", name: "Banco Cuscatlán", path: "/banks/cuscatlan.png", defaultColor: "#eab308" },
  { slug: "banrural", name: "Banrural", path: "/banks/banrural.png", defaultColor: "#15803d" },
  { slug: "banhcafe", name: "Banhcafé", path: "/banks/banhcafe.png", defaultColor: "#92400e" },
  { slug: "popular", name: "Banco Popular", path: "/banks/popular.png", defaultColor: "#1d4ed8" },
  { slug: "azteca", name: "Banco Azteca", path: "/banks/azteca.png", defaultColor: "#16a34a" },
  { slug: "ficensa", name: "Ficensa", path: "/banks/ficensa.png", defaultColor: "#0369a1" },
  { slug: "bancodehonduras", name: "Banco de Honduras", path: "/banks/bancodehonduras.png", defaultColor: "#1e40af" },
];

const LEGACY_PRESET_MAP: Record<string, string> = {
  "preset:bac": "/banks/bac.png",
  "preset:atlantida": "/banks/atlantida.png",
  "preset:banpais": "/banks/banpais.png",
  "preset:ficohsa": "/banks/ficohsa.png",
  "preset:occidente": "/banks/occidente.png",
  "preset:davivienda": "/banks/davivienda.png",
};

export function resolveBankLogoSrc(logo: string | null | undefined): string | null {
  if (!logo) return null;
  if (logo.startsWith("preset:")) {
    return LEGACY_PRESET_MAP[logo] ?? null;
  }
  if (logo.startsWith("/banks/") || logo.startsWith("data:image/")) {
    return logo;
  }
  return null;
}

/**
 * Crisp inline vector logos for VISA, Mastercard, and American Express.
 */
export function CardNetworkLogo({
  network,
  className,
  monochrome = false,
}: {
  readonly network: CardNetwork | null | undefined;
  readonly className?: string;
  readonly monochrome?: boolean;
}) {
  if (!network) return null;

  if (network === "MASTERCARD") {
    return (
      <svg
        viewBox="0 0 48 30"
        className={cn("h-7 w-auto shrink-0", className)}
        aria-label="Mastercard"
      >
        <circle
          cx="18"
          cy="15"
          r="11"
          fill={monochrome ? "currentColor" : "#EB001B"}
          fillOpacity={monochrome ? 0.65 : 0.94}
        />
        <circle
          cx="30"
          cy="15"
          r="11"
          fill={monochrome ? "currentColor" : "#F79E1B"}
          fillOpacity={monochrome ? 0.42 : 0.88}
        />
      </svg>
    );
  }

  if (network === "VISA") {
    return (
      <svg
        viewBox="0 0 72 24"
        className={cn("h-5 w-auto shrink-0", className)}
        aria-label="Visa"
      >
        <text
          x="36"
          y="19"
          textAnchor="middle"
          fill="currentColor"
          fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
          fontWeight="900"
          fontStyle="italic"
          fontSize="21"
          letterSpacing="1.2"
        >
          VISA
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 64 26"
      className={cn("h-6 w-auto shrink-0", className)}
      aria-label="American Express"
    >
      <rect
        x="1"
        y="1"
        width="62"
        height="24"
        rx="4"
        fill={monochrome ? "currentColor" : "#007BC1"}
        fillOpacity={monochrome ? 0.22 : 0.92}
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      <text
        x="32"
        y="17.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
        fontWeight="800"
        fontSize="12"
        letterSpacing="1.4"
      >
        AMEX
      </text>
    </svg>
  );
}

/**
 * Renders either a local real Honduras bank PNG logo (`/banks/*.png`) in a clean
 * badge container, or a custom user-uploaded vectorized SVG data URI.
 */
export function BankLogoSvg({
  logo,
  className,
  size = "md",
}: {
  readonly logo: string | null | undefined;
  readonly className?: string;
  readonly size?: "sm" | "md";
}) {
  const src = resolveBankLogoSrc(logo);
  if (!src) return null;

  if (src.startsWith("/banks/")) {
    const bank = HONDURAS_BANKS.find((b) => b.path === src);
    return (
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-lg bg-white/95 shadow-sm ring-1 ring-black/10 shrink-0",
          size === "sm" ? "h-6 px-1.5" : "h-8 px-2",
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={bank?.name ?? "Logo banco"}
          className={cn(
            "w-auto object-contain",
            size === "sm" ? "h-4 max-w-[64px]" : "h-5 max-w-[92px]"
          )}
        />
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt="Logo banco"
      className={cn(
        "w-auto object-contain shrink-0",
        size === "sm" ? "h-5 max-w-[84px]" : "h-7 max-w-[120px]",
        className
      )}
    />
  );
}

/**
 * Vectorizes a user-uploaded bank logo (SVG, PNG, JPG, or WebP) into a clean monochrome
 * white SVG data URI so it blends seamlessly onto dark or colored digital cards.
 */
export async function vectorizeLogoFile(file: File): Promise<string> {
  if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
    const raw = await file.text();
    const sanitized = raw
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, "")
      .replace(/fill="(?!none)[^"]*"/gi, 'fill="#ffffff"')
      .replace(/stroke="(?!none)[^"]*"/gi, 'stroke="#ffffff"');
    const encoded = encodeURIComponent(sanitized);
    return `data:image/svg+xml;utf8,${encoded}`;
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo leer la imagen."));
      el.src = bitmapUrl;
    });

    const maxW = 128;
    const maxH = 44;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    const w = Math.max(12, Math.round(img.width * scale));
    const h = Math.max(12, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas no disponible.");

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    const cornerIndices = [
      0,
      (w - 1) * 4,
      (h - 1) * w * 4,
      ((h - 1) * w + (w - 1)) * 4,
    ];
    let opaqueCorners = 0;
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    for (const idx of cornerIndices) {
      const a = data[idx + 3] ?? 0;
      if (a > 200) {
        opaqueCorners++;
        bgR += data[idx] ?? 255;
        bgG += data[idx + 1] ?? 255;
        bgB += data[idx + 2] ?? 255;
      }
    }
    const hasSolidBg = opaqueCorners >= 3;
    if (hasSolidBg) {
      bgR /= opaqueCorners;
      bgG /= opaqueCorners;
      bgB /= opaqueCorners;
    }

    const segments: string[] = [];
    for (let y = 0; y < h; y++) {
      let runStart = -1;
      for (let x = 0; x <= w; x++) {
        let isFg = false;
        if (x < w) {
          const idx = (y * w + x) * 4;
          const r = data[idx] ?? 0;
          const g = data[idx + 1] ?? 0;
          const b = data[idx + 2] ?? 0;
          const a = data[idx + 3] ?? 0;
          if (a > 80) {
            if (hasSolidBg) {
              const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
              isFg = dist > 48;
            } else {
              isFg = true;
            }
          }
        }
        if (isFg && runStart === -1) {
          runStart = x;
        } else if (!isFg && runStart !== -1) {
          const runLen = x - runStart;
          segments.push(`M${runStart} ${y}h${runLen}v1h-${runLen}z`);
          runStart = -1;
        }
      }
    }

    const pathData = segments.join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges"><path fill="#ffffff" d="${pathData}"/></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
