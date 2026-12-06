import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral:
          "border-status-neutral-border bg-status-neutral-bg text-status-neutral-fg",
        verified:
          "border-status-verified-border bg-status-verified-bg text-status-verified-fg",
        inferred:
          "border-status-inferred-border bg-status-inferred-bg text-status-inferred-fg",
        accent:
          "border-primary/35 bg-primary/15 text-[#fbbf8e]",
        outline:
          "border-white/14 bg-white/[0.04] text-foreground",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
