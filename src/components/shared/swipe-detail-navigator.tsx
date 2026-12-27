"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface SwipeNavItem {
  readonly id: string;
  readonly href: string;
  readonly label: string;
}

interface SwipeDetailNavigatorProps {
  readonly items: readonly SwipeNavItem[];
  readonly currentIndex: number;
  readonly children: React.ReactNode;
}

const SWIPE_THRESHOLD_PX = 64;

/**
 * Enables native-like horizontal swipe (left/right) and optional chevron/dot/keyboard
 * navigation between sibling detail pages (accounts or credit cards).
 */
export function SwipeDetailNavigator({
  items,
  currentIndex,
  children,
}: SwipeDetailNavigatorProps) {
  const router = useRouter();
  const [dragOffset, setDragOffset] = React.useState(0);
  const [isDragging, setIsDragging] = React.useState(false);

  const touchStartRef = React.useRef<{ x: number; y: number; locked: "h" | "v" | null } | null>(
    null
  );

  const prevItem = currentIndex > 0 ? items[currentIndex - 1] ?? null : null;
  const nextItem =
    currentIndex >= 0 && currentIndex < items.length - 1 ? items[currentIndex + 1] ?? null : null;

  // Prefetch adjacent pages so swipe transitions feel instant
  React.useEffect(() => {
    if (prevItem) router.prefetch(prevItem.href);
    if (nextItem) router.prefetch(nextItem.href);
  }, [prevItem, nextItem, router]);

  // Keyboard arrow navigation when not typing in an input
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === "ArrowLeft" && prevItem) {
        router.push(prevItem.href);
      } else if (e.key === "ArrowRight" && nextItem) {
        router.push(nextItem.href);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [prevItem, nextItem, router]);

  function onTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (items.length <= 1 || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      target.closest("input, textarea, select, [role='dialog'], [data-no-swipe]")
    ) {
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, locked: null };
  }

  function onTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    if (!start || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (!touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    if (start.locked === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      start.locked = Math.abs(dx) > Math.abs(dy) * 1.25 ? "h" : "v";
    }

    if (start.locked !== "h") return;

    // Apply gentle rubber-band resistance if there is no item in that direction
    const atEdge = (dx > 0 && !prevItem) || (dx < 0 && !nextItem);
    const damped = atEdge ? dx * 0.22 : Math.max(-140, Math.min(140, dx * 0.65));
    setIsDragging(true);
    setDragOffset(damped);
  }

  function onTouchEnd() {
    const start = touchStartRef.current;
    touchStartRef.current = null;

    if (!start || start.locked !== "h") {
      setIsDragging(false);
      setDragOffset(0);
      return;
    }

    const offset = dragOffset;
    setIsDragging(false);
    setDragOffset(0);

    if (offset <= -SWIPE_THRESHOLD_PX && nextItem) {
      router.push(nextItem.href);
    } else if (offset >= SWIPE_THRESHOLD_PX && prevItem) {
      router.push(prevItem.href);
    }
  }

  return (
    <div
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      className="touch-pan-y select-none sm:select-auto"
    >
      {/* Compact sibling pager bar (chevrons + dots) */}
      {items.length > 1 && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-border bg-card/70 px-2.5 py-1.5">
          <Button
            asChild={Boolean(prevItem)}
            variant="ghost"
            size="sm"
            disabled={!prevItem}
            className="h-8 gap-1 px-2 text-xs"
          >
            {prevItem ? (
              <Link href={prevItem.href} aria-label={`Anterior: ${prevItem.label}`}>
                <ChevronLeft className="h-4 w-4 shrink-0" />
                <span className="max-w-[92px] truncate">{prevItem.label}</span>
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1 opacity-40">
                <ChevronLeft className="h-4 w-4 shrink-0" />
              </span>
            )}
          </Button>

          <div className="flex items-center gap-1.5" aria-label="Posición actual">
            {items.map((item, idx) => (
              <Link
                key={item.id}
                href={item.href}
                aria-label={item.label}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  idx === currentIndex
                    ? "w-5 bg-primary"
                    : "w-1.5 bg-muted-foreground/35 hover:bg-muted-foreground/60"
                )}
              />
            ))}
          </div>

          <Button
            asChild={Boolean(nextItem)}
            variant="ghost"
            size="sm"
            disabled={!nextItem}
            className="h-8 gap-1 px-2 text-xs"
          >
            {nextItem ? (
              <Link href={nextItem.href} aria-label={`Siguiente: ${nextItem.label}`}>
                <span className="max-w-[92px] truncate">{nextItem.label}</span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1 opacity-40">
                <ChevronRight className="h-4 w-4 shrink-0" />
              </span>
            )}
          </Button>
        </div>
      )}

      <div
        style={{
          transform: dragOffset !== 0 ? `translateX(${dragOffset}px)` : undefined,
          transition: isDragging ? "none" : "transform 180ms ease-out",
        }}
      >
        {children}
      </div>
    </div>
  );
}
