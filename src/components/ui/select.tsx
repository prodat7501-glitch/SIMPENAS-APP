"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  error?: boolean;
}

interface ParsedOption {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
}

function extractNodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return "";
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join("");
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return "";
}

function parseSelectOptions(
  children: React.ReactNode,
  group?: string,
): ParsedOption[] {
  const result: ParsedOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      const fragProps = child.props as { children?: React.ReactNode };
      result.push(...parseSelectOptions(fragProps.children, group));
      return;
    }
    if (child.type === "optgroup") {
      const grpProps = child.props as React.OptgroupHTMLAttributes<HTMLOptGroupElement> & {
        children?: React.ReactNode;
      };
      result.push(...parseSelectOptions(grpProps.children, grpProps.label));
      return;
    }
    if (child.type === "option") {
      const optProps = child.props as React.OptionHTMLAttributes<HTMLOptionElement> & {
        children?: React.ReactNode;
      };
      const label = extractNodeText(optProps.children);
      const value =
        optProps.value !== undefined ? String(optProps.value) : label;
      result.push({
        value,
        label,
        disabled: Boolean(optProps.disabled),
        group,
      });
    }
  });
  return result;
}

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      className,
      error,
      children,
      disabled,
      value,
      defaultValue,
      onChange,
      onBlur,
      name,
      id,
      required,
      ...props
    },
    forwardedRef,
  ) => {
    const nativeRef = React.useRef<HTMLSelectElement | null>(null);
    const triggerRef = React.useRef<HTMLButtonElement | null>(null);
    const searchInputRef = React.useRef<HTMLInputElement | null>(null);
    const selectedOptionRef = React.useRef<HTMLButtonElement | null>(null);

    const [open, setOpen] = React.useState(false);
    const [searchQuery, setSearchQuery] = React.useState("");
    const [isMobile, setIsMobile] = React.useState(false);
    const [coords, setCoords] = React.useState<PopoverCoords | null>(null);
    const [uncontrolledValue, setUncontrolledValue] = React.useState<string>(
      defaultValue !== undefined ? String(defaultValue) : "",
    );

    const options = React.useMemo(
      () => parseSelectOptions(children),
      [children],
    );
    const isControlled = value !== undefined;
    const currentValue = isControlled
      ? value === null
        ? ""
        : String(value)
      : uncontrolledValue;

    const selectedOption = React.useMemo(
      () =>
        options.find((opt) => opt.value === currentValue) ??
        options[0] ??
        null,
      [options, currentValue],
    );

    const showSearch = options.length > 7;
    const filteredOptions = React.useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return options;
      return options.filter(
        (opt) =>
          opt.label.toLowerCase().includes(q) ||
          (opt.group ?? "").toLowerCase().includes(q),
      );
    }, [options, searchQuery]);

    // Merge internal ref + react-hook-form forwarded ref
    const setMergedRef = React.useCallback(
      (node: HTMLSelectElement | null) => {
        nativeRef.current = node;
        if (typeof forwardedRef === "function") {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
        if (node && !isControlled) {
          setUncontrolledValue(node.value);
        }
      },
      [forwardedRef, isControlled],
    );

    // Track uncontrolled DOM value changes when options/defaultValue change
    React.useEffect(() => {
      if (isControlled || !nativeRef.current) return;
      const domVal = nativeRef.current.value;
      setUncontrolledValue((prev) => (prev === domVal ? prev : domVal));
    }, [isControlled, defaultValue, children]);

    const computePosition = React.useCallback(() => {
      if (typeof window === "undefined") return;
      const mobile = window.innerWidth < 640;
      setIsMobile(mobile);
      if (mobile || !triggerRef.current) {
        setCoords(null);
        return;
      }
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 16;
      const spaceAbove = rect.top - 16;
      const preferredWidth = Math.max(rect.width, 220);
      const maxLeft = Math.max(8, window.innerWidth - preferredWidth - 8);
      const left = Math.min(Math.max(8, rect.left), maxLeft);
      if (spaceBelow < 220 && spaceAbove > spaceBelow) {
        setCoords({
          bottom: window.innerHeight - rect.top + 6,
          left,
          width: Math.min(preferredWidth, window.innerWidth - 16),
          maxHeight: Math.min(320, Math.max(140, spaceAbove)),
        });
      } else {
        setCoords({
          top: rect.bottom + 6,
          left,
          width: Math.min(preferredWidth, window.innerWidth - 16),
          maxHeight: Math.min(320, Math.max(140, spaceBelow)),
        });
      }
    }, []);

    React.useEffect(() => {
      if (!open) return;
      computePosition();
      const raf = window.requestAnimationFrame(() => {
        selectedOptionRef.current?.scrollIntoView({ block: "nearest" });
        if (showSearch && !isMobile) {
          searchInputRef.current?.focus({ preventScroll: true });
        }
      });
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          setOpen(false);
          setSearchQuery("");
          triggerRef.current?.focus({ preventScroll: true });
        }
      };
      const onResizeOrScroll = () => computePosition();
      document.addEventListener("keydown", onKeyDown);
      window.addEventListener("resize", onResizeOrScroll);
      window.addEventListener("scroll", onResizeOrScroll, true);
      return () => {
        window.cancelAnimationFrame(raf);
        document.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("resize", onResizeOrScroll);
        window.removeEventListener("scroll", onResizeOrScroll, true);
      };
    }, [open, computePosition, showSearch, isMobile]);

    const handleToggle = () => {
      if (disabled) return;
      if (!open) {
        if (!isControlled && nativeRef.current) {
          setUncontrolledValue(nativeRef.current.value);
        }
        setSearchQuery("");
        computePosition();
      }
      setOpen((prev) => !prev);
    };

    const handleSelectOption = (optionValue: string) => {
      const selectEl = nativeRef.current;
      if (!isControlled) {
        setUncontrolledValue(optionValue);
      }
      if (selectEl) {
        const descriptor = Object.getOwnPropertyDescriptor(
          window.HTMLSelectElement.prototype,
          "value",
        );
        descriptor?.set?.call(selectEl, optionValue);
        selectEl.dispatchEvent(new Event("change", { bubbles: true }));
      }
      setOpen(false);
      setSearchQuery("");
      triggerRef.current?.focus({ preventScroll: true });
    };

    const groups = React.useMemo(() => {
      const grouped: Array<{ label?: string; items: ParsedOption[] }> = [];
      filteredOptions.forEach((opt) => {
        const last = grouped[grouped.length - 1];
        if (!last || last.label !== opt.group) {
          grouped.push({ label: opt.group, items: [opt] });
        } else {
          last.items.push(opt);
        }
      });
      return grouped;
    }, [filteredOptions]);

    const closePopup = () => {
      setOpen(false);
      setSearchQuery("");
    };

    const listContent = (
      <>
        {showSearch && (
          <div className="border-b border-border px-3 py-2.5">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari pilihan..."
                className="h-9 w-full rounded-lg border border-input bg-muted/40 pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        <div
          role="listbox"
          className="overflow-y-auto overscroll-contain p-1.5"
          style={{
            maxHeight: isMobile
              ? "min(56vh, 360px)"
              : `${coords?.maxHeight ?? 280}px`,
          }}
        >
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-muted-foreground">
              Tidak ada pilihan yang cocok.
            </div>
          ) : (
            groups.map((grp, gIdx) => (
              <div key={`${grp.label ?? "default"}-${gIdx}`}>
                {grp.label && (
                  <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {grp.label}
                  </p>
                )}
                {grp.items.map((opt) => {
                  const isSelected = opt.value === currentValue;
                  return (
                    <button
                      key={`${grp.label ?? ""}-${opt.value}-${opt.label}`}
                      ref={isSelected ? selectedOptionRef : undefined}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onClick={() => {
                        if (!opt.disabled) handleSelectOption(opt.value);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer",
                        isMobile ? "min-h-[48px] text-sm" : "min-h-[38px] text-xs",
                        isSelected
                          ? "bg-primary/10 font-bold text-primary"
                          : "font-medium text-foreground hover:bg-muted active:bg-muted/80",
                        opt.disabled &&
                          "cursor-not-allowed opacity-45 hover:bg-transparent",
                      )}
                    >
                      <span className="line-clamp-2 leading-snug">
                        {opt.label || opt.value || "—"}
                      </span>
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-colors",
                          isSelected
                            ? "bg-primary text-primary-foreground shadow-xs"
                            : "border border-border/80 bg-transparent",
                        )}
                      >
                        {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </>
    );

    return (
      <div className="relative w-full">
        {/* Native select tersembunyi untuk kompatibilitas penuh form/react-hook-form */}
        <select
          ref={setMergedRef}
          id={id}
          name={name}
          required={required}
          disabled={disabled}
          value={isControlled ? currentValue : undefined}
          defaultValue={!isControlled ? defaultValue : undefined}
          onChange={onChange}
          onBlur={onBlur}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
          {...props}
        >
          {children}
        </select>

        {/* Trigger Dropdown Modern */}
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={handleToggle}
          className={cn(
            "flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-input bg-background px-3 py-2 text-left text-sm text-foreground ring-offset-background transition-all duration-200 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
            open && "border-primary ring-2 ring-primary/25",
            error && "border-danger focus-visible:ring-danger/20",
            className,
          )}
        >
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              !selectedOption?.label && "text-muted-foreground",
            )}
          >
            {selectedOption?.label || "— Pilih —"}
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
              open && "rotate-180 text-primary",
            )}
          />
        </button>

        {/* Portal Popup: Bottom-Sheet Modern (Mobile) / Floating Popover (Desktop) */}
        {typeof document !== "undefined" &&
          createPortal(
            <AnimatePresence>
              {open && (
                <div className="fixed inset-0 z-[100]">
                  {/* Backdrop */}
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    onClick={closePopup}
                    className={cn(
                      "fixed inset-0",
                      isMobile
                        ? "bg-slate-950/50 backdrop-blur-[2px]"
                        : "bg-transparent",
                    )}
                  />

                  {isMobile ? (
                    <motion.div
                      initial={{ y: "100%" }}
                      animate={{ y: 0 }}
                      exit={{ y: "100%" }}
                      transition={{
                        type: "spring",
                        damping: 30,
                        stiffness: 340,
                      }}
                      className="fixed inset-x-0 bottom-0 z-10 overflow-hidden rounded-t-3xl border-t border-border bg-card pb-5 shadow-2xl"
                    >
                      <div className="flex justify-center pt-2.5 pb-1">
                        <div className="h-1.5 w-11 rounded-full bg-muted-foreground/30" />
                      </div>
                      <div className="flex items-center justify-between border-b border-border/80 px-5 py-3">
                        <span className="text-sm font-extrabold text-foreground">
                          Pilih Opsi
                        </span>
                        <button
                          type="button"
                          onClick={closePopup}
                          aria-label="Tutup pilihan"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-muted/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      {listContent}
                    </motion.div>
                  ) : (
                    coords && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: coords.bottom ? 6 : -6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.97, y: coords.bottom ? 4 : -4 }}
                        transition={{ duration: 0.14 }}
                        style={{
                          top: coords.top,
                          bottom: coords.bottom,
                          left: coords.left,
                          width: coords.width,
                        }}
                        className="fixed z-10 overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
                      >
                        {listContent}
                      </motion.div>
                    )
                  )}
                </div>
              )}
            </AnimatePresence>,
            document.body,
          )}
      </div>
    );
  },
);
Select.displayName = "Select";

export { Select };
