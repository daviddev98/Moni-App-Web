"use client";

import * as React from "react";
import Link from "next/link";
import { BankLogoSvg, CardNetworkLogo } from "@/components/cards/card-visuals";
import { ACCOUNT_TYPE_LABELS, type Account, type CardStyle } from "@/domain/finance/account";
import { convertUsdToHnlCents } from "@/domain/shared/exchange-rate";
import { cn, fmtMoney } from "@/lib/utils";

interface AccountCardSvgProps {
  readonly account: Account;
  readonly balanceCents: number;
  readonly exchangeRateScaled: number;
  readonly href?: string;
  readonly onClick?: () => void;
  readonly compact?: boolean;
}

/**
 * Returns true if a hex color is bright (e.g. yellow, mint, light sky) so text
 * on a SOLID card switches to crisp dark ink for high readability.
 */
function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

function getCardVisualConfig(style: CardStyle, accent: string) {
  switch (style) {
    case "SOLID": {
      const darkText = isLightHex(accent);
      return {
        darkText,
        background: accent,
        boxShadow: `0 16px 34px -16px ${accent}99`,
      };
    }
    case "GRADIENT": {
      return {
        darkText: false,
        background: `linear-gradient(135deg, ${accent} 0%, #0f172a 115%)`,
        boxShadow: `0 16px 34px -16px ${accent}88`,
      };
    }
    case "MINIMAL_LIGHT": {
      return {
        darkText: true,
        background: "linear-gradient(135deg, #ffffff 0%, #f1f5f9 65%, #e2e8f0 100%)",
        boxShadow: "0 14px 30px -18px rgba(15, 23, 42, 0.25)",
      };
    }
    case "METALLIC": {
      return {
        darkText: false,
        background: `linear-gradient(125deg, #09090b 0%, #27272a 38%, #18181b 62%, ${accent}88 135%)`,
        boxShadow: "0 16px 34px -16px rgba(0, 0, 0, 0.6)",
      };
    }
    case "WAVES": {
      return {
        darkText: false,
        background: `linear-gradient(145deg, #090d16 0%, ${accent}dd 125%)`,
        boxShadow: `0 16px 34px -18px ${accent}88`,
      };
    }
    case "GLASS_DARK":
    default: {
      return {
        darkText: false,
        background: `linear-gradient(135deg, #0b0f17 0%, #141923 55%, ${accent}cc 155%)`,
        boxShadow: `0 16px 34px -18px ${accent}88`,
      };
    }
  }
}

/**
 * Sleek SVG digital bank card (with 6 visual presets) or SVG stitched wallet for cash accounts.
 */
export function AccountCardSvg({
  account,
  balanceCents,
  exchangeRateScaled,
  href,
  onClick,
  compact = false,
}: AccountCardSvgProps) {
  const isCash = account.type === "EFECTIVO";
  const style: CardStyle = account.cardStyle ?? "GLASS_DARK";
  const accent = account.color || "#0ea5e9";
  const usdConv =
    account.currency === "USD"
      ? convertUsdToHnlCents(balanceCents, exchangeRateScaled)
      : null;

  const interactive = Boolean(href || onClick);

  const wrapperClass = cn(
    "group relative block w-full aspect-[1.586/1] rounded-2xl overflow-hidden text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    interactive && "cursor-pointer hover:-translate-y-0.5 hover:shadow-xl",
    account.archived && "opacity-60 grayscale"
  );

  const innerContent = isCash ? (
    <>
      {/* Vector Wallet SVG Layer */}
      <svg
        viewBox="0 0 380 240"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <path
          d="M0 44 C110 28, 250 28, 380 44 L380 0 L0 0 Z"
          fill="#ffffff"
          fillOpacity="0.04"
        />
        <rect
          x="10"
          y="10"
          width="360"
          height="220"
          rx="16"
          fill="none"
          stroke="#34d399"
          strokeOpacity="0.22"
          strokeWidth="1.2"
          strokeDasharray="5 5"
        />
        <circle cx="310" cy="40" r="110" fill="#10b981" fillOpacity="0.14" />
        <path
          d="M380 86 L316 86 C296 86 286 98 286 118 L286 122 C286 142 296 154 316 154 L380 154 Z"
          fill="#022c22"
          fillOpacity="0.88"
          stroke="#34d399"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />
        <circle
          cx="316"
          cy="120"
          r="10"
          fill="#10b981"
          fillOpacity="0.3"
          stroke="#6ee7b7"
          strokeOpacity="0.7"
          strokeWidth="1.5"
        />
        <circle cx="316" cy="120" r="4" fill="#a7f3d0" />
      </svg>

      <div
        className={cn(
          "relative z-10 flex h-full flex-col justify-between text-white",
          compact ? "p-4" : "p-5"
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 text-emerald-300 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
                <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
              </svg>
              <p className="font-semibold text-base tracking-tight truncate">{account.name}</p>
            </div>
            <p className="text-[11px] text-emerald-200/75 mt-0.5">Billetera · Efectivo</p>
          </div>

          <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase backdrop-blur-sm">
            {account.currency}
          </span>
        </div>

        <div className="space-y-1 pr-20">
          <p
            className={cn(
              "font-bold tabular-nums tracking-tight",
              compact ? "text-2xl" : "text-[26px]"
            )}
          >
            {fmtMoney(balanceCents, account.currency)}
          </p>
          <div className="flex items-center gap-2 text-[11px] text-white/60">
            {!account.includeInLiquidity && <span>Excluida de liquidez</span>}
            {account.archived && <span>Archivada</span>}
            {account.includeInLiquidity && !account.archived && <span>Efectivo disponible</span>}
          </div>
        </div>
      </div>
    </>
  ) : (
    (() => {
      const visual = getCardVisualConfig(style, accent);
      const inkClass = visual.darkText ? "text-slate-900" : "text-white";
      const mutedInkClass = visual.darkText ? "text-slate-900/65" : "text-white/65";
      const strokeHex = visual.darkText ? "#0f172a" : "#ffffff";

      return (
        <>
          {/* Vector Card Surface SVG Layer */}
          <svg
            viewBox="0 0 380 240"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {style === "GLASS_DARK" && (
              <>
                <defs>
                  <radialGradient id={`glow-${account.id}`} cx="85%" cy="18%" r="65%">
                    <stop offset="0%" stopColor={accent} stopOpacity="0.42" />
                    <stop offset="100%" stopColor={accent} stopOpacity="0" />
                  </radialGradient>
                </defs>
                <rect width="380" height="240" fill={`url(#glow-${account.id})`} />
                <circle cx="318" cy="182" r="118" fill="#ffffff" fillOpacity="0.06" />
                <circle cx="340" cy="48" r="90" fill="#ffffff" fillOpacity="0.04" />
              </>
            )}

            {style === "SOLID" && (
              <>
                <circle cx="325" cy="190" r="130" fill={strokeHex} fillOpacity="0.08" />
                <circle cx="290" cy="30" r="95" fill={strokeHex} fillOpacity="0.05" />
              </>
            )}

            {style === "GRADIENT" && (
              <>
                <circle cx="70" cy="210" r="120" fill="#ffffff" fillOpacity="0.09" />
                <circle cx="340" cy="40" r="110" fill="#ffffff" fillOpacity="0.08" />
              </>
            )}

            {style === "MINIMAL_LIGHT" && (
              <>
                <circle cx="330" cy="40" r="120" fill={accent} fillOpacity="0.12" />
                <path
                  d="M0 170 Q190 120 380 185 L380 240 L0 240 Z"
                  fill={accent}
                  fillOpacity="0.07"
                />
              </>
            )}

            {style === "METALLIC" && (
              <>
                <path
                  d="M-20 180 L220 -20 L270 -20 L30 240 Z"
                  fill="#ffffff"
                  fillOpacity="0.05"
                />
                <path
                  d="M110 240 L350 -20 L390 -20 L160 240 Z"
                  fill="#ffffff"
                  fillOpacity="0.04"
                />
              </>
            )}

            {style === "WAVES" && (
              <>
                <path
                  d="M0 155 C90 115, 190 195, 380 135 L380 240 L0 240 Z"
                  fill="#ffffff"
                  fillOpacity="0.08"
                />
                <path
                  d="M0 190 C120 150, 230 225, 380 175 L380 240 L0 240 Z"
                  fill="#ffffff"
                  fillOpacity="0.06"
                />
              </>
            )}

            {/* EMV Chip Vector */}
            <rect
              x="22"
              y="92"
              width="34"
              height="24"
              rx="5"
              fill={strokeHex}
              fillOpacity="0.11"
              stroke={strokeHex}
              strokeOpacity="0.26"
              strokeWidth="1"
            />
            <path
              d="M22 100 H34 M44 100 H56 M22 108 H34 M44 108 H56 M34 92 V116 M44 92 V116"
              stroke={strokeHex}
              strokeOpacity="0.2"
              strokeWidth="0.9"
            />

            {/* Outer Rim */}
            <rect
              x="0.75"
              y="0.75"
              width="378.5"
              height="238.5"
              rx="15.5"
              fill="none"
              stroke={strokeHex}
              strokeOpacity={visual.darkText ? "0.14" : "0.12"}
              strokeWidth="1.5"
            />
          </svg>

          {/* Card Foreground */}
          <div
            className={cn(
              "relative z-10 flex h-full flex-col justify-between",
              inkClass,
              compact ? "p-4" : "p-5"
            )}
          >
            {/* Top Row: Real Bank Logo + Account Name + Currency */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {account.bankLogo && <BankLogoSvg logo={account.bankLogo} size="md" />}
                <div className="min-w-0">
                  <p className="font-semibold text-base tracking-tight truncate leading-tight">
                    {account.name}
                  </p>
                  <p className={cn("text-[11px] truncate mt-0.5", mutedInkClass)}>
                    {account.institution ?? ACCOUNT_TYPE_LABELS[account.type]}
                  </p>
                </div>
              </div>

              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase shrink-0 backdrop-blur-sm",
                  visual.darkText
                    ? "border-slate-900/15 bg-slate-900/10 text-slate-900"
                    : "border-white/15 bg-white/10 text-white"
                )}
              >
                {account.currency}
              </span>
            </div>

            {/* Bottom Row: Balance + Vectorized Card Network */}
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p
                  className={cn(
                    "font-bold tabular-nums tracking-tight leading-none",
                    compact ? "text-2xl" : "text-[26px]"
                  )}
                >
                  {fmtMoney(balanceCents, account.currency)}
                </p>
                <div
                  className={cn(
                    "mt-1.5 flex flex-wrap items-center gap-2 text-[11px] tabular-nums",
                    mutedInkClass
                  )}
                >
                  {usdConv?.ok ? (
                    <span>≈ {fmtMoney(usdConv.value, "HNL")}</span>
                  ) : (
                    <span>{ACCOUNT_TYPE_LABELS[account.type]}</span>
                  )}
                  {!account.includeInLiquidity && <span>· Fuera de liquidez</span>}
                  {account.archived && <span>· Archivada</span>}
                </div>
              </div>

              <CardNetworkLogo
                network={account.cardNetwork}
                monochrome={style === "SOLID" && visual.darkText}
                className={cn("mb-0.5", inkClass)}
              />
            </div>
          </div>
        </>
      );
    })()
  );

  const styleObj: React.CSSProperties = isCash
    ? {
        background: "linear-gradient(135deg, #111827 0%, #0b2520 58%, #064e3b 100%)",
        boxShadow: "0 14px 32px -16px rgba(5, 150, 105, 0.45)",
      }
    : (() => {
        const v = getCardVisualConfig(style, accent);
        return { background: v.background, boxShadow: v.boxShadow };
      })();

  if (href) {
    return (
      <Link href={href} className={wrapperClass} style={styleObj}>
        {innerContent}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={wrapperClass} style={styleObj}>
        {innerContent}
      </button>
    );
  }

  return (
    <div className={wrapperClass} style={styleObj}>
      {innerContent}
    </div>
  );
}
