import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../cn";

const buttonVariants = cva(
  "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-accent text-white hover:opacity-90",
        secondary:
          "border border-border bg-surface-elevated text-ink shadow-xs hover:bg-surface dark:hover:bg-surface-elevated/80",
        ghost: "hover:bg-surface-muted",
        outline: "border border-border hover:bg-surface-muted",
      },
    },
    defaultVariants: { variant: "ghost" },
  },
);

export function Button({
  variant = "ghost",
  className,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      type="button"
      className={cn(buttonVariants({ variant }), className)}
      {...props}
    />
  );
}
