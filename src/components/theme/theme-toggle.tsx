"use client";

import * as React from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface ThemeToggleProps {
  readonly compact?: boolean;
}

export function ThemeToggle({ compact = false }: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <Button
        variant="outline"
        size={compact ? "icon" : "sm"}
        className={compact ? "h-9 w-9" : "h-9 gap-2"}
        aria-label="Cambiar tema de apariencia"
        disabled
      >
        <Sun className="h-4 w-4 opacity-50" />
        {!compact && <span className="text-xs">Tema</span>}
      </Button>
    );
  }

  const currentIcon =
    theme === "system" ? (
      <Monitor className="h-4 w-4" />
    ) : resolvedTheme === "dark" ? (
      <Moon className="h-4 w-4" />
    ) : (
      <Sun className="h-4 w-4" />
    );

  const currentLabel =
    theme === "dark" ? "Oscuro" : theme === "light" ? "Claro" : "Sistema";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size={compact ? "icon" : "sm"}
          className={compact ? "h-9 w-9 shrink-0" : "h-9 gap-2 shrink-0"}
          aria-label={`Cambiar tema de apariencia (actual: ${currentLabel})`}
        >
          {currentIcon}
          {!compact && <span className="text-xs font-medium">{currentLabel}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem onClick={() => setTheme("light")} className="justify-between">
          <span className="flex items-center gap-2">
            <Sun className="h-4 w-4" />
            Claro
          </span>
          {theme === "light" && <Check className="h-4 w-4 text-primary" />}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("dark")} className="justify-between">
          <span className="flex items-center gap-2">
            <Moon className="h-4 w-4" />
            Oscuro
          </span>
          {theme === "dark" && <Check className="h-4 w-4 text-primary" />}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("system")} className="justify-between">
          <span className="flex items-center gap-2">
            <Monitor className="h-4 w-4" />
            Sistema
          </span>
          {theme === "system" && <Check className="h-4 w-4 text-primary" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
