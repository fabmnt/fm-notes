import type { HTMLAttributes } from "react";
import { cn } from "../cn";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-card border border-border bg-surface p-4 shadow-xs dark:bg-surface-muted/50",
        className,
      )}
      {...props}
    />
  );
}
