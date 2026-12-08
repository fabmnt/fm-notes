import type { HTMLAttributes } from "react";
import { cn } from "../cn";

export function Chip({
  color,
  className,
  style,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { color?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        className,
      )}
      style={{ backgroundColor: color ? `${color}22` : undefined, color, ...style }}
      {...props}
    />
  );
}
