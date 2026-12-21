"use client";

import React from "react";
import { Input, type InputProps } from "@/components/ui/input";

export function formatThousands(
  value: number | string | null | undefined,
): string {
  if (value === null || value === undefined || value === "") return "";
  const digits =
    typeof value === "number"
      ? Number.isFinite(value)
        ? String(Math.max(0, Math.round(value)))
        : ""
      : String(value).replace(/\D/g, "");
  if (!digits) return "";
  const normalized = digits.replace(/^0+(?=\d)/, "");
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function parseDigitsToNumber(raw: string): number {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return 0;
  return Number(digits);
}

export interface CurrencyInputProps
  extends Omit<InputProps, "type" | "value" | "onChange" | "inputMode"> {
  value?: number | string | null;
  onValueChange?: (value: number) => void;
  hideZero?: boolean;
}

export const CurrencyInput = React.forwardRef<
  HTMLInputElement,
  CurrencyInputProps
>(
  (
    { value, onValueChange, hideZero = false, placeholder = "0", ...props },
    ref,
  ) => {
    const numericValue =
      typeof value === "number"
        ? Number.isFinite(value)
          ? value
          : 0
        : parseDigitsToNumber(String(value ?? ""));
    const displayValue =
      hideZero && numericValue === 0 ? "" : formatThousands(numericValue);

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      const parsed = parseDigitsToNumber(event.target.value);
      onValueChange?.(parsed);
    };

    return (
      <Input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={displayValue}
        onChange={handleChange}
        {...props}
      />
    );
  },
);

CurrencyInput.displayName = "CurrencyInput";
