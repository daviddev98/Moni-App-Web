"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type SignalOrbState = "idle" | "listening" | "thinking" | "speaking";

interface SignalOrbProps {
  readonly state?: SignalOrbState;
  readonly size?: number;
  readonly color?: string;
  readonly highlight?: string;
  readonly onClick?: () => void;
  readonly disabled?: boolean;
  readonly ariaLabel?: string;
  readonly className?: string;
}

/**
 * Signal Orb inspired by React Bits (https://reactbits.dev/micro/signal-orb):
 * A luminous 3D-shaded voice orb that breathes when idle, glows while listening,
 * rolls an energy wave through its center while thinking, and ripples while speaking.
 */
export function SignalOrb({
  state = "idle",
  size = 168,
  color = "#2852f5",
  highlight = "#7ec9ff",
  onClick,
  disabled = false,
  ariaLabel,
  className,
}: SignalOrbProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const stateRef = React.useRef<SignalOrbState>(state);
  stateRef.current = state;

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    const startTime = performance.now();

    function draw(now: number) {
      if (!ctx) return;
      const t = (now - startTime) / 1000;
      const st = stateRef.current;
      const cx = size / 2;
      const cy = size / 2;
      const baseR = size * 0.36;

      ctx.clearRect(0, 0, size, size);

      // State-driven energy parameters
      const speed =
        st === "thinking" ? 2.6 : st === "speaking" ? 3.2 : st === "listening" ? 2.0 : 0.9;
      const morphAmp =
        st === "speaking" ? 0.085 : st === "thinking" ? 0.065 : st === "listening" ? 0.055 : 0.025;
      const pulse =
        st === "listening"
          ? 1 + Math.sin(t * 4.5) * 0.045
          : st === "speaking"
            ? 1 + (Math.sin(t * 7.2) * 0.04 + Math.cos(t * 11.4) * 0.025)
            : st === "thinking"
              ? 1 + Math.sin(t * 3.1) * 0.03
              : 1 + Math.sin(t * 1.6) * 0.018;

      const R = baseR * pulse;

      // 1. Ambient outer bloom
      const haloGrad = ctx.createRadialGradient(cx, cy, R * 0.4, cx, cy, R * 1.48);
      haloGrad.addColorStop(0, st === "listening" ? "rgba(56, 189, 248, 0.45)" : "rgba(40, 82, 245, 0.36)");
      haloGrad.addColorStop(0.55, "rgba(40, 82, 245, 0.14)");
      haloGrad.addColorStop(1, "rgba(40, 82, 245, 0)");
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.48, 0, Math.PI * 2);
      ctx.fill();

      // 2. Organic morphed spherical silhouette path
      const points = 72;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= points; i++) {
        const angle = (i / points) * Math.PI * 2;
        const w1 = Math.sin(angle * 3 + t * speed) * morphAmp;
        const w2 = Math.cos(angle * 2 - t * speed * 1.3) * (morphAmp * 0.7);
        const w3 =
          st === "speaking"
            ? Math.sin(angle * 5 + t * 5.5) * 0.028
            : Math.sin(angle * 4 + t * 1.1) * (morphAmp * 0.35);
        const rad = R * (1 + w1 + w2 + w3);
        const x = cx + Math.cos(angle) * rad;
        const y = cy + Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      // Deep volumetric sphere base
      const bodyGrad = ctx.createRadialGradient(
        cx - R * 0.25,
        cy - R * 0.3,
        R * 0.08,
        cx,
        cy,
        R * 1.15
      );
      bodyGrad.addColorStop(0, highlight);
      bodyGrad.addColorStop(0.38, color);
      bodyGrad.addColorStop(0.82, "#132978");
      bodyGrad.addColorStop(1, "#081238");
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // Clip inside orb for internal luminous waves
      ctx.clip();

      // 3. Internal rolling luminous wave / energy core (signature Signal Orb look)
      ctx.globalCompositeOperation = "screen";

      if (st === "thinking") {
        // Rolling glowing V-wave sweeping across center
        for (let layer = 0; layer < 2; layer++) {
          const offset = layer * 0.9;
          ctx.beginPath();
          for (let x = cx - R * 1.2; x <= cx + R * 1.2; x += 3) {
            const nx = (x - cx) / R;
            const envelope = Math.exp(-nx * nx * 1.8);
            const vShape = Math.abs(nx) * 0.55;
            const waveY =
              cy +
              (vShape - 0.22 + Math.sin(nx * 3.4 + t * 4.2 + offset) * 0.22) *
                R *
                envelope;
            if (x === cx - R * 1.2) ctx.moveTo(x, waveY);
            else ctx.lineTo(x, waveY);
          }
          ctx.strokeStyle = layer === 0 ? "rgba(224, 242, 254, 0.92)" : "rgba(126, 201, 255, 0.65)";
          ctx.lineWidth = layer === 0 ? R * 0.22 : R * 0.38;
          ctx.lineCap = "round";
          ctx.filter = `blur(${Math.max(4, R * 0.14)}px)`;
          ctx.stroke();
        }
        ctx.filter = "none";
      } else if (st === "speaking") {
        // Concentric luminous speech ripples
        for (let ring = 0; ring < 3; ring++) {
          const phase = ((t * 1.4 + ring * 0.33) % 1);
          const rr = R * (0.2 + phase * 0.95);
          ctx.beginPath();
          ctx.arc(cx, cy, rr, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - phase) * 0.72})`;
          ctx.lineWidth = Math.max(2, R * 0.09 * (1 - phase * 0.5));
          ctx.filter = `blur(${Math.max(2, R * 0.06)}px)`;
          ctx.stroke();
        }
        ctx.filter = "none";
      } else {
        // Idle / Listening glowing drifting core
        const driftX = cx + Math.sin(t * speed * 0.8) * R * 0.22;
        const driftY = cy + Math.cos(t * speed * 0.65) * R * 0.18;
        const coreGrad = ctx.createRadialGradient(driftX, driftY, 0, driftX, driftY, R * 0.82);
        coreGrad.addColorStop(
          0,
          st === "listening" ? "rgba(224, 242, 254, 0.92)" : "rgba(186, 230, 253, 0.68)"
        );
        coreGrad.addColorStop(0.45, "rgba(126, 201, 255, 0.32)");
        coreGrad.addColorStop(1, "rgba(40, 82, 245, 0)");
        ctx.fillStyle = coreGrad;
        ctx.fillRect(cx - R * 1.2, cy - R * 1.2, R * 2.4, R * 2.4);
      }

      // 4. Specular top-left glass rim highlight
      const rimGrad = ctx.createRadialGradient(
        cx - R * 0.42,
        cy - R * 0.44,
        R * 0.04,
        cx - R * 0.2,
        cy - R * 0.2,
        R * 0.9
      );
      rimGrad.addColorStop(0, "rgba(255, 255, 255, 0.55)");
      rimGrad.addColorStop(0.3, "rgba(126, 201, 255, 0.16)");
      rimGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = rimGrad;
      ctx.fillRect(cx - R * 1.2, cy - R * 1.2, R * 2.4, R * 2.4);

      ctx.restore();

      rafId = window.requestAnimationFrame(draw);
    }

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [size, color, highlight]);

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn(
          "relative inline-flex items-center justify-center rounded-full transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:opacity-60",
          className
        )}
        style={{ width: size, height: size }}
      >
        <canvas ref={canvasRef} style={{ width: size, height: size }} />
      </button>
    );
  }

  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} style={{ width: size, height: size }} />
    </div>
  );
}
