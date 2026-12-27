"use client";

import * as React from "react";
import { BankLogoSvg, CardNetworkLogo } from "@/components/cards/card-visuals";
import { ACCOUNT_TYPE_LABELS, type Account } from "@/domain/finance/account";
import { convertUsdToHnlCents } from "@/domain/shared/exchange-rate";
import { cn, fmtMoney } from "@/lib/utils";

interface AccountCardSvgProps {
  readonly account: Account;
  readonly balanceCents: number;
  readonly exchangeRateScaled: number;
  readonly onClick?: () => void;
  readonly compact?: boolean;
}

/**
 * Sleek SVG digital bank card (or SVG wallet for cash accounts) inspired by modern
 * mobile wallet cards. Clicking opens the account detail sheet.
 */
export function AccountCardSvg({
  account,
  balanceCents,
  exchangeRateScaled,
  onClick,
  compact = false,
}: AccountCardSvgProps) {
  const isCash = account.type === "EFECTIVO";
  const usdConv =
    account.currency === "USD"
      ? convertUsdToHnlCents(balanceCents, exchangeRateScaled)
      : null;

  const accent = account.color || "#0ea5e9";

  if (isCash) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "group relative w-full aspect-[1.586/1] rounded-2xl overflow-hidden text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          onClick && "cursor-pointer hover:-translate-y-0.5 hover:shadow-xl",
          account.archived && "opacity-60 grayscale"
        )}
        style={{
          background: "linear-gradient(135deg, #111827 0%, #0b2520 58%, #064e3b 100%)",
          boxShadow: "0 14px 32px -16px rgba(5, 150, 105, 0.45)",
        }}
      >
        {/* Vector Wallet SVG Layer */}
        <svg
          viewBox="0 0 380 240"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          {/* Subtle top leather fold */}
          <path
            d="M0 44 C110 28, 250 28, 380 44 L380 0 L0 0 Z"
            fill="#ffffff"
            fillOpacity="0.04"
          />
          {/* Stitched inner border */}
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
          {/* Decorative soft glow */}
          <circle cx="310" cy="40" r="110" fill="#10b981" fillOpacity="0.14" />
          {/* Right-side wallet clasp / flap */}
          <path
            d="M380 86 L316 86 C296 86 286 98 286 118 L286 122 C286 142 296 154 316 154 L380 154 Z"
            fill="#022c22"
            fillOpacity="0.88"
            stroke="#34d399"
            strokeOpacity="0.35"
            strokeWidth="1.5"
          />
          {/* Clasp metallic snap button */}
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

        {/* Wallet Content */}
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
            <p className={cn("font-bold tabular-nums tracking-tight", compact ? "text-2xl" : "text-[26px]")}>
              {fmtMoney(balanceCents, account.currency)}
            </p>
            <div className="flex items-center gap-2 text-[11px] text-white/60">
              {!account.includeInLiquidity && <span>Excluida de liquidez</span>}
              {account.archived && <span>Archivada</span>}
              {account.includeInLiquidity && !account.archived && <span>Efectivo disponible</span>}
            </div>
          </div>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative w-full aspect-[1.586/1] rounded-2xl overflow-hidden text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        onClick && "cursor-pointer hover:-translate-y-0.5 hover:shadow-xl",
        account.archived && "opacity-60 grayscale"
      )}
      style={{
        background: `linear-gradient(135deg, #0b0f17 0%, #141923 55%, ${accent}cc 155%)`,
        boxShadow: `0 16px 34px -18px ${accent}88`,
      }}
    >
      {/* Vector Card Surface SVG Layer (sweeping geometric curves + subtle gloss) */}
      <svg
        viewBox="0 0 380 240"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`glow-${account.id}`} cx="85%" cy="18%" r="65%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.42" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="380" height="240" fill={`url(#glow-${account.id})`} />
        <circle cx="318" cy="182" r="118" fill="#ffffff" fillOpacity="0.06" />
        <circle cx="340" cy="48" r="90" fill="#ffffff" fillOpacity="0.04" />
        {/* Subtle EMV chip vector */}
        <rect
          x="22"
          y="88"
          width="34"
          height="24"
          rx="5"
          fill="#ffffff"
          fillOpacity="0.12"
          stroke="#ffffff"
          strokeOpacity="0.28"
          strokeWidth="1"
        />
        <path
          d="M22 96 H34 M44 96 H56 M22 104 H34 M44 104 H56 M34 88 V112 M44 88 V112"
          stroke="#ffffff"
          strokeOpacity="0.22"
          strokeWidth="0.9"
        />
        {/* Outer glass rim */}
        <rect
          x="0.75"
          y="0.75"
          width="378.5"
          height="238.5"
          rx="15.5"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.12"
          strokeWidth="1.5"
        />
      </svg>

      {/* Card Foreground Content */}
      <div
        className={cn(
          "relative z-10 flex h-full flex-col justify-between text-white",
          compact ? "p-4" : "p-5"
        )}
      >
        {/* Top Row: Bank Logo / Name + Currency */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            {account.bankLogo ? (
              <BankLogoSvg logo={account.bankLogo} className="h-6" />
            ) : (
              <p className="font-semibold text-base tracking-tight truncate">{account.name}</p>
            )}
            <p className="text-[11px] text-white/65 truncate">
              {account.bankLogo ? account.name : ACCOUNT_TYPE_LABELS[account.type]}
              {account.institution && !account.bankLogo ? ` · ${account.institution}` : ""}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase backdrop-blur-sm">
              {account.currency}
            </span>
          </div>
        </div>

        {/* Bottom Row: Balance + Vectorized Card Network Logo */}
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className={cn("font-bold tabular-nums tracking-tight leading-none", compact ? "text-2xl" : "text-[26px]")}>
              {fmtMoney(balanceCents, account.currency)}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-white/60 tabular-nums">
              {usdConv?.ok ? (
                <span>≈ {fmtMoney(usdConv.value, "HNL")}</span>
              ) : (
                <span>{ACCOUNT_TYPE_LABELS[account.type]}</span>
              )}
              {!account.includeInLiquidity && (
                <span className="text-amber-300/90">· Fuera de liquidez</span>
              )}
              {account.archived && <span className="text-red-300">· Archivada</span>}
            </div>
          </div>

          <CardNetworkLogo network={account.cardNetwork} className="mb-0.5 text-white" />
        </div>
      </div>
    </button>
  );
}
