// shared/components/Button.tsx
import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: ReactNode;
}

export default function Button({
  variant = "primary",
  type = "button",
  className,
  children,
  ...props
}: ButtonProps) {
  const classes = ["button", `button--${variant}`];
  if (className) classes.push(className);

  return (
    <button type={type} className={classes.join(" ")} {...props}>
      {children}
    </button>
  );
}