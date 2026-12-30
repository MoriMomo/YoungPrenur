import React from "react";
import Link from "next/link";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "light" | "outline";
type Size = "sm" | "md" | "lg";

const SIZE: Record<Size, string> = {
  sm: "min-h-10 px-4 py-1 text-xs [--depth:3px]",
  md: "min-h-12 px-6 py-2 text-sm",
  lg: "min-h-16 px-8 py-3 text-base [--depth:6px]",
};

/** One button for the whole product. `light` and `outline` are for blue grounds. */
export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `btn btn-${variant} ${SIZE[size]} ${extra}`;
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size };

export function Button({ variant = "primary", size = "md", className = "", type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />;
}

type LinkButtonProps = React.ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function LinkButton({ variant = "primary", size = "md", className = "", ...rest }: LinkButtonProps) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}
