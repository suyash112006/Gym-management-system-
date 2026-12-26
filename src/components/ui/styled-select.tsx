"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface StyledSelectProps {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  align?: "start" | "end";
}

export function StyledSelect({
  id,
  name,
  value,
  defaultValue = "",
  onValueChange,
  options,
  placeholder = "Select option",
  ariaLabel,
  required,
  disabled,
  className,
  align = "start",
}: StyledSelectProps) {
  const autoId = useId();
  const triggerId = id ?? autoId;
  const listboxId = `${triggerId}-listbox`;
  const rootRef = useRef<HTMLDivElement>(null);

  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);

  const currentValue = isControlled ? value : internalValue;
  const selectedOption = options.find((opt) => opt.value === currentValue);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function selectOption(nextValue: string) {
    if (!isControlled) setInternalValue(nextValue);
    onValueChange?.(nextValue);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className={cn("sselect", open && "sselect-open", className)}>
      {name ? (
        <input type="hidden" name={name} value={currentValue} required={required} />
      ) : null}
      <button
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        className="sselect-trigger"
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={cn("sselect-value", !selectedOption && "sselect-placeholder")}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown size={14} className={cn("sselect-chevron", open && "sselect-chevron-open")} />
      </button>

      {open ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-labelledby={triggerId}
          className={cn("sselect-menu", align === "end" && "sselect-menu-end")}
        >
          {options.map((option) => {
            const active = option.value === currentValue;
            return (
              <li
                key={option.value}
                role="option"
                aria-selected={active}
                aria-disabled={option.disabled}
                className={cn("sselect-option", active && "sselect-option-active", option.disabled && "sselect-option-disabled")}
                onClick={() => {
                  if (!option.disabled) selectOption(option.value);
                }}
              >
                <span className="sselect-option-label">{option.label}</span>
                {active ? <Check size={13} className="sselect-check" /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
