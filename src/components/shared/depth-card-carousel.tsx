"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DepthCarouselItem {
  readonly id: string;
  readonly href: string;
  readonly label: string;
  readonly render: () => React.ReactNode;
}

interface DepthCardCarouselProps {
  readonly items: readonly DepthCarouselItem[];
  readonly currentIndex: number;
}

/**
 * Depth Carousel inspired by React Bits (https://reactbits.dev/components/depth-carousel):
 * Cards recede into depth on a 3D rail so the next/previous account or credit card is
 * visible behind the active card and glides smoothly forward as you drag left or right.
 */
export function DepthCardCarousel({ items, currentIndex }: DepthCardCarouselProps) {
  const router = useRouter();
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  const [activeIndex, setActiveIndex] = React.useState(currentIndex);
  const [dragPx, setDragPx] = React.useState(0);
  const [isDragging, setIsDragging] = React.useState(false);

  const startRef = React.useRef<{ x: number; y: number; locked: "h" | "v" | null } | null>(null);

  React.useEffect(() => {
    setActiveIndex(currentIndex);
    setDragPx(0);
    setIsDragging(false);
  }, [currentIndex]);

  // Prefetch adjacent sibling routes for instant navigation
  React.useEffect(() => {
    const prev = items[activeIndex - 1];
    const next = items[activeIndex + 1];
    if (prev) router.prefetch(prev.href);
    if (next) router.prefetch(next.href);
  }, [items, activeIndex, router]);

  const goToIndex = React.useCallback(
    (nextIdx: number) => {
      if (nextIdx < 0 || nextIdx >= items.length || nextIdx === activeIndex) return;
      const target = items[nextIdx];
      if (!target) return;
      setActiveIndex(nextIdx);
      setDragPx(0);
      setIsDragging(false);
      router.push(target.href);
    },
    [items, activeIndex, router]
  );

  // Keyboard arrow support
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable)
      ) {
        return;
      }
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === "ArrowLeft") goToIndex(activeIndex - 1);
      else if (e.key === "ArrowRight") goToIndex(activeIndex + 1);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, goToIndex]);

  function onTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (items.length <= 1 || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!t) return;
    startRef.current = { x: t.clientX, y: t.clientY, locked: null };
  }

  function onTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    const start = startRef.current;
    if (!start || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    if (start.locked === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      start.locked = Math.abs(dx) > Math.abs(dy) * 1.15 ? "h" : "v";
    }
    if (start.locked !== "h") return;

    const atStartEdge = dx > 0 && activeIndex === 0;
    const atEndEdge = dx < 0 && activeIndex === items.length - 1;
    const damped = atStartEdge || atEndEdge ? dx * 0.24 : dx;
    setIsDragging(true);
    setDragPx(damped);
  }

  function onTouchEnd() {
    const start = startRef.current;
    startRef.current = null;
    if (!start || start.locked !== "h") {
      setIsDragging(false);
      setDragPx(0);
      return;
    }

    const threshold = 56;
    const dx = dragPx;
    setIsDragging(false);
    setDragPx(0);

    if (dx <= -threshold && activeIndex < items.length - 1) {
      goToIndex(activeIndex + 1);
    } else if (dx >= threshold && activeIndex > 0) {
      goToIndex(activeIndex - 1);
    }
  }

  if (items.length <= 1) {
    return <div>{items[0]?.render()}</div>;
  }

  const width = containerRef.current?.clientWidth || 320;
  // Positive dragProgress = dragging right (bringing previous card forward)
  // Negative dragProgress = dragging left (bringing next card forward)
  const dragProgress = Math.max(-1, Math.min(1, dragPx / Math.max(220, width * 0.72)));

  return (
    <div className="space-y-3">
      {/* 3D Depth Rail */}
      <div
        ref={containerRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        className="relative overflow-hidden py-1 pr-8 touch-pan-y select-none"
        style={{ perspective: "1100px" }}
      >
        {/* Sizing ghost to preserve exact card aspect ratio */}
        <div className="invisible pointer-events-none">{items[activeIndex]?.render()}</div>

        {items.map((item, idx) => {
          // Virtual offset relative to the dragged active position
          const rel = idx - activeIndex + dragProgress;

          // Only render nearby cards for performance & crisp visual depth
          if (rel < -1.35 || rel > 3.2) return null;

          let translateX = 0;
          let scale = 1;
          let opacity = 1;
          let zIndex = 30;
          let brightness = 1;

          if (rel >= 0) {
            // Active card (rel ~ 0) and cards receding into depth on the right (rel > 0)
            translateX = rel * 24;
            scale = Math.max(0.76, 1 - rel * 0.075);
            opacity = Math.max(0, 1 - rel * 0.28);
            brightness = Math.max(0.58, 1 - rel * 0.16);
            zIndex = Math.round(30 - rel * 10);
          } else {
            // Card sliding out to the left (or previous card sliding back in from the left)
            translateX = rel * Math.min(340, width * 0.92);
            scale = Math.max(0.88, 1 + rel * 0.06);
            opacity = Math.max(0, 1 + rel * 0.85);
            zIndex = Math.round(35 + rel * 5);
          }

          const isCurrent = idx === activeIndex;

          return (
            <div
              key={item.id}
              onClick={!isCurrent ? () => goToIndex(idx) : undefined}
              className={cn(
                "absolute inset-y-1 left-0 right-8 origin-center",
                !isCurrent && "cursor-pointer"
              )}
              style={{
                transform: `translate3d(${translateX}px, 0, 0) scale(${scale})`,
                opacity,
                zIndex,
                filter: brightness < 0.99 ? `brightness(${brightness})` : undefined,
                transition: isDragging
                  ? "none"
                  : "transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease, filter 300ms ease",
              }}
              aria-hidden={!isCurrent}
            >
              {item.render()}
            </div>
          );
        })}
      </div>

      {/* Controls: Prev / Depth Dots / Next */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <button
          type="button"
          onClick={() => goToIndex(activeIndex - 1)}
          disabled={activeIndex <= 0}
          aria-label="Anterior"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted disabled:opacity-35"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-1.5" aria-label="Indicador de tarjeta">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => goToIndex(idx)}
              aria-label={item.label}
              className={cn(
                "h-1.5 rounded-full transition-all duration-300",
                idx === activeIndex
                  ? "w-6 bg-primary"
                  : "w-1.5 bg-muted-foreground/35 hover:bg-muted-foreground/65"
              )}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => goToIndex(activeIndex + 1)}
          disabled={activeIndex >= items.length - 1}
          aria-label="Siguiente"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted disabled:opacity-35"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
