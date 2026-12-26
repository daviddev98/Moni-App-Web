import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        destructive:
          "border-red-300/60 bg-red-100 text-red-800 dark:border-red-800/70 dark:bg-red-950/80 dark:text-red-200",
        positive:
          "border-emerald-300/60 bg-emerald-100 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/80 dark:text-emerald-200",
        warning:
          "border-amber-300/60 bg-amber-100 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/80 dark:text-amber-200",
        info: "border-sky-300/60 bg-sky-100 text-sky-800 dark:border-sky-800/70 dark:bg-sky-950/80 dark:text-sky-200",
        outline: "border-border text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
