"use client";

import * as React from "react";
import Link from "next/link";
import { BankLogoSvg, CardNetworkLogo } from "@/components/cards/card-visuals";
import type { CardStyle } from "@/domain/finance/account";
import type { CardReminderEvaluation } from "@/domain/finance/card-reminders";
import type { CreditCard } from "@/domain/finance/credit-card";
import { cn, fmtMoney } from "@/lib/utils";

interface CreditCardSvgProps {
  readonly card: CreditCard;
  readonly debtHnlCents: number;
  readonly debtUsdCents: number;
  readonly consolidatedDebtHnlCents: number;
  readonly evaluation?: CardReminderEvaluation;
  readonly href?: string;
  readonly onClick?: () => void;
  readonly compact?: boolean;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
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
    case "GRADIENT":
      return {
        darkText: false,
        background: `linear-gradient(135deg, ${accent} 0%, #0f172a 115%)`,
        boxShadow: `0 16px 34px -16px ${accent}88`,
      };
    case "MINIMAL_LIGHT":
      return {
        darkText: true,
        background: "linear-gradient(135deg, #ffffff 0%, #f1f5f9 65%, #e2e8f0 100%)",
        boxShadow: "0 14px 30px -18px rgba(15, 23, 42, 0.25)",
      };
    case "METALLIC":
      return {
        darkText: false,
        background: `linear-gradient(125deg, #09090b 0%, #27272a 38%, #18181b 62%, ${accent}88 135%)`,
        boxShadow: "0 16px 34px -16px rgba(0, 0, 0, 0.6)",
      };
    case "WAVES":
      return {
        darkText: false,
        background: `linear-gradient(145deg, #090d16 0%, ${accent}dd 125%)`,
        boxShadow: `0 16px 34px -18px ${accent}88`,
      };
    case "GLASS_DARK":
    default:
      return {
        darkText: false,
        background: `linear-gradient(135deg, #0b0f17 0%, #141923 55%, ${accent}cc 155%)`,
        boxShadow: `0 16px 34px -18px ${accent}88`,
      };
  }
}

export function CreditCardSvg({
  card,
  debtHnlCents,
  debtUsdCents,
  consolidatedDebtHnlCents,
  evaluation,
  href,
  onClick,
  compact = false,
}: CreditCardSvgProps) {
  const style: CardStyle = card.cardStyle ?? "GLASS_DARK";
  const accent = card.color || "#dc2626";
  const visual = getCardVisualConfig(style, accent);
  const inkClass = visual.darkText ? "text-slate-900" : "text-white";
  const mutedInkClass = visual.darkText ? "text-slate-900/65" : "text-white/65";
  const strokeHex = visual.darkText ? "#0f172a" : "#ffffff";

  const interactive = Boolean(href || onClick);
  const wrapperClass = cn(
    "group relative block w-full aspect-[1.586/1] rounded-2xl overflow-hidden text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    interactive && "cursor-pointer hover:-translate-y-0.5 hover:shadow-xl",
    card.archived && "opacity-60 grayscale"
  );

  const statusPill = (() => {
    if (!evaluation) return { label: "Crédito", tone: "neutral" as const };
    if (evaluation.status === "VENCIDO") return { label: "Vencido", tone: "danger" as const };
    if (evaluation.status === "VENCE_HOY") return { label: "Vence hoy", tone: "warning" as const };
    if (evaluation.status === "PAGO_PROXIMO" || evaluation.status === "CORTE_PROXIMO") {
      const days = evaluation.events[0]?.daysRemaining ?? evaluation.daysUntilNextPayment;
      return {
        label: days !== null && days !== undefined ? `En ${days} d` : "Próximo",
        tone: "warning" as const,
      };
    }
    return { label: "Crédito", tone: "neutral" as const };
  })();

  const content = (
    <>
      <svg
        viewBox="0 0 380 240"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {style === "GLASS_DARK" && (
          <>
            <defs>
              <radialGradient id={`cc-glow-${card.id}`} cx="85%" cy="18%" r="65%">
                <stop offset="0%" stopColor={accent} stopOpacity="0.42" />
                <stop offset="100%" stopColor={accent} stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="380" height="240" fill={`url(#cc-glow-${card.id})`} />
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
            <path d="M-20 180 L220 -20 L270 -20 L30 240 Z" fill="#ffffff" fillOpacity="0.05" />
            <path d="M110 240 L350 -20 L390 -20 L160 240 Z" fill="#ffffff" fillOpacity="0.04" />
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

        {/* EMV Chip */}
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

      <div
        className={cn(
          "relative z-10 flex h-full flex-col justify-between",
          inkClass,
          compact ? "p-4" : "p-5"
        )}
      >
        {/* Top Row: Bank Logo + Card Name + Status/Type Pill */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {card.bankLogo && <BankLogoSvg logo={card.bankLogo} size="md" />}
            <div className="min-w-0">
              <p className="font-semibold text-base tracking-tight truncate leading-tight">
                {card.name}
              </p>
              <p className={cn("text-[11px] truncate mt-0.5", mutedInkClass)}>{card.bank}</p>
            </div>
          </div>

          <span
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase shrink-0 backdrop-blur-sm",
              statusPill.tone === "danger"
                ? "border-red-400/50 bg-red-500/85 text-white"
                : statusPill.tone === "warning"
                  ? "border-amber-300/50 bg-amber-500/90 text-slate-950"
                  : visual.darkText
                    ? "border-slate-900/15 bg-slate-900/10 text-slate-900"
                    : "border-white/15 bg-white/10 text-white"
            )}
          >
            {statusPill.label}
          </span>
        </div>

        {/* Bottom Row: Consolidated Debt + Dual Currency Breakdown + Network Logo */}
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p
              className={cn(
                "font-bold tabular-nums tracking-tight leading-none",
                compact ? "text-2xl" : "text-[26px]"
              )}
            >
              {fmtMoney(consolidatedDebtHnlCents, "HNL")}
            </p>
            <div
              className={cn(
                "mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums",
                mutedInkClass
              )}
            >
              <span>{fmtMoney(debtHnlCents, "HNL")}</span>
              <span>+</span>
              <span>{fmtMoney(debtUsdCents, "USD")}</span>
              {card.archived && <span>· Archivada</span>}
            </div>
          </div>

          <CardNetworkLogo
            network={card.cardNetwork}
            monochrome={style === "SOLID" && visual.darkText}
            className={cn("mb-0.5", inkClass)}
          />
        </div>
      </div>
    </>
  );

  const styleObj: React.CSSProperties = {
    background: visual.background,
    boxShadow: visual.boxShadow,
  };

  if (href) {
    return (
      <Link href={href} className={wrapperClass} style={styleObj}>
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={wrapperClass} style={styleObj}>
        {content}
      </button>
    );
  }

  return (
    <div className={wrapperClass} style={styleObj}>
      {content}
    </div>
  );
}
