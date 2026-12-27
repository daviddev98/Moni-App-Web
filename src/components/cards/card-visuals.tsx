"use client";

import * as React from "react";
import type { CardNetwork } from "@/domain/finance/account";
import { cn } from "@/lib/utils";

export interface BankLogoPreset {
  readonly id: string;
  readonly label: string;
  readonly shortText: string;
}

export const BANK_LOGO_PRESETS: readonly BankLogoPreset[] = [
  { id: "preset:bac", label: "BAC", shortText: "BAC" },
  { id: "preset:atlantida", label: "Atlántida", shortText: "ATLÁNTIDA" },
  { id: "preset:banpais", label: "Banpaís", shortText: "BANPAÍS" },
  { id: "preset:ficohsa", label: "Ficohsa", shortText: "FICOHSA" },
  { id: "preset:occidente", label: "Occidente", shortText: "OCCIDENTE" },
  { id: "preset:davivienda", label: "Davivienda", shortText: "DAVIVIENDA" },
];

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
          fillOpacity={monochrome ? 0.72 : 0.92}
        />
        <circle
          cx="30"
          cy="15"
          r="11"
          fill={monochrome ? "currentColor" : "#F79E1B"}
          fillOpacity={monochrome ? 0.45 : 0.88}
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
        fillOpacity={monochrome ? 0.22 : 0.9}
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
 * Renders either a built-in Honduran bank vector mark (`preset:*`) or a user-uploaded
 * vectorized SVG data URI (`data:image/svg+xml;...`).
 */
export function BankLogoSvg({
  logo,
  className,
}: {
  readonly logo: string | null | undefined;
  readonly className?: string;
}) {
  if (!logo) return null;

  if (logo.startsWith("preset:")) {
    const preset = BANK_LOGO_PRESETS.find((p) => p.id === logo);
    if (!preset) return null;

    return (
      <svg
        viewBox="0 0 116 28"
        className={cn("h-6 w-auto shrink-0 text-white", className)}
        aria-label={preset.label}
      >
        {logo === "preset:bac" && (
          <g fill="currentColor">
            <path d="M4 21L10.5 7H15.5L9 21H4Z" opacity="0.95" />
            <path d="M12.5 21L19 7H23L16.5 21H12.5Z" opacity="0.55" />
            <text
              x="29"
              y="19.5"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="800"
              fontSize="15"
              letterSpacing="1.6"
            >
              BAC
            </text>
          </g>
        )}
        {logo === "preset:atlantida" && (
          <g fill="currentColor">
            <path d="M12 5L21 21H16.8L12 12.2L7.2 21H3L12 5Z" />
            <circle cx="12" cy="18.2" r="2.1" opacity="0.7" />
            <text
              x="26"
              y="18.5"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="700"
              fontSize="12"
              letterSpacing="0.8"
            >
              ATLÁNTIDA
            </text>
          </g>
        )}
        {logo === "preset:banpais" && (
          <g fill="currentColor">
            <rect x="3" y="6" width="16" height="16" rx="4" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.8" />
            <path d="M8 18V10H12.2C13.8 10 14.8 10.7 14.8 12C14.8 13.1 14 13.8 12.7 14L15 18H12.7L10.8 14.4H9.8V18H8Z" />
            <text
              x="25"
              y="18.5"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="700"
              fontSize="12.5"
              letterSpacing="0.8"
            >
              BANPAÍS
            </text>
          </g>
        )}
        {logo === "preset:ficohsa" && (
          <g fill="currentColor">
            <path d="M4 14C4 8.8 8.2 5 13.5 5C16.5 5 19 6.3 20.5 8.3L17.4 10.6C16.5 9.4 15.2 8.7 13.5 8.7C10.4 8.7 8.2 10.9 8.2 14C8.2 17.1 10.4 19.3 13.5 19.3C15.2 19.3 16.5 18.6 17.4 17.4L20.5 19.7C19 21.7 16.5 23 13.5 23C8.2 23 4 19.2 4 14Z" />
            <text
              x="25"
              y="18.5"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="700"
              fontSize="12.5"
              letterSpacing="0.8"
            >
              FICOHSA
            </text>
          </g>
        )}
        {logo === "preset:occidente" && (
          <g fill="currentColor">
            <circle cx="12" cy="14" r="8" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <circle cx="12" cy="14" r="3" />
            <text
              x="25"
              y="18.5"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="700"
              fontSize="11.5"
              letterSpacing="0.6"
            >
              OCCIDENTE
            </text>
          </g>
        )}
        {logo === "preset:davivienda" && (
          <g fill="currentColor">
            <path d="M4 13.5L12 6L20 13.5V21H14.5V16H9.5V21H4V13.5Z" />
            <text
              x="25"
              y="18.5"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="700"
              fontSize="11"
              letterSpacing="0.6"
            >
              DAVIVIENDA
            </text>
          </g>
        )}
      </svg>
    );
  }

  if (logo.startsWith("data:image/svg+xml")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logo}
        alt="Logo banco"
        className={cn("h-6 max-w-[120px] w-auto object-contain shrink-0", className)}
      />
    );
  }

  return null;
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

    // Sample the four corners to detect whether the image has a solid background (e.g. white)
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

    // Build compact SVG path using horizontal run-length encoding of foreground pixels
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
