"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";

export type SelectOption = {
  value: string;
  label: string;
  group?: string;
  meta?: string;
  description?: string;
  disabled?: boolean;
};

type Props = {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
  searchable?: boolean;
  required?: boolean;
};

export default function CustomSelect({
  value, options, onChange, placeholder, ariaLabel, className = "",
  disabled = false, searchable, required = false
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState<CSSProperties>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = options.find(option => option.value === value);
  const canSearch = searchable ?? options.length > 7;
  const isArabic = typeof document !== "undefined" && document.documentElement.lang === "ar";
  const visibleOptions = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return options;
    return options.filter(option =>
      (option.label + " " + (option.group || "") + " " + (option.meta || "") + " " + (option.description || ""))
        .toLocaleLowerCase().includes(term)
    );
  }, [options, query]);

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const estimatedHeight = Math.min(320, visibleOptions.length * 48 + (canSearch ? 62 : 18) + 12);
      const below = window.innerHeight - rect.bottom;
      const above = rect.top;
      const openUp = below < estimatedHeight && above > below;
      const minWidth = className.includes("compact") ? 190 : rect.width;
      const width = Math.min(Math.max(rect.width, minWidth), window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
      const top = openUp
        ? Math.max(12, rect.top - Math.min(estimatedHeight, 320) - 7)
        : Math.min(window.innerHeight - 100, rect.bottom + 7);
      setPosition({ position: "fixed", top, left, width, maxHeight: Math.min(320, window.innerHeight - 24), zIndex: 1000 });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, visibleOptions.length, canSearch, className]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
      setQuery("");
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open && canSearch) searchRef.current?.focus();
  }, [open, canSearch]);

  function choose(option: SelectOption) {
    if (option.disabled) return;
    onChange(option.value);
    setOpen(false);
    setQuery("");
    triggerRef.current?.focus();
  }

  function toggle() {
    if (disabled) return;
    setOpen(current => !current);
    setQuery("");
  }

  const menu = open ? (
    <div
      ref={menuRef}
      className={"custom-select-menu " + (className.includes("compact") ? "custom-select-menu-compact" : "")}
      style={position}
      role="listbox"
      aria-label={ariaLabel || placeholder}
    >
      {canSearch && (
        <label className="custom-select-search">
          <Search size={14}/>
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder={isArabic ? "ابحث في الاختيارات…" : "Search options…"}
            aria-label={isArabic ? "ابحث في الاختيارات" : "Search options"}
            onKeyDown={event => {
              if (event.key === "Escape") {
                event.preventDefault();
                setOpen(false);
                setQuery("");
                triggerRef.current?.focus();
              }
            }}
          />
          <kbd>ESC</kbd>
        </label>
      )}
      <div className="custom-select-options">
        {visibleOptions.length ? visibleOptions.map((option, index) => {
          const showGroup = !!option.group && (index === 0 || visibleOptions[index - 1]?.group !== option.group);
          return (
            <div key={option.value}>
              {showGroup && <div className="custom-select-group">{option.group}</div>}
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                disabled={option.disabled}
                className={"custom-select-option " + (option.value === value ? "selected" : "")}
                onClick={() => choose(option)}
              >
                <span className="custom-select-option-copy">
                  <span className="custom-select-option-label">{option.label}</span>
                  {option.description && <small>{option.description}</small>}
                </span>
                {option.meta && <span className="custom-select-option-meta">{option.meta}</span>}
                <span className="custom-select-check">{option.value === value && <Check size={14}/>}</span>
              </button>
            </div>
          );
        }) : <div className="custom-select-empty">{isArabic ? "لا توجد اختيارات مطابقة" : "No matching options"}</div>}
      </div>
    </div>
  ) : null;

  return (
    <div ref={rootRef} className={"custom-select " + className}>
      <button
        ref={triggerRef}
        type="button"
        className={"custom-select-trigger " + (open ? "is-open" : "")}
        onClick={toggle}
        onKeyDown={event => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) setOpen(true);
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            setOpen(false);
          }
        }}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-required={required}
      >
        <span className="custom-select-trigger-copy">
          <span className="custom-select-trigger-label">{selected?.label || placeholder || (isArabic ? "اختر…" : "Select…")}</span>
          {selected?.description && <small>{selected.description}</small>}
        </span>
        <span className="custom-select-trigger-side">
          {selected?.meta && <span className="custom-select-trigger-meta">{selected.meta}</span>}
          <ChevronDown size={15} className="custom-select-chevron"/>
        </span>
      </button>
      {open && typeof document !== "undefined" ? createPortal(menu, document.body) : null}
    </div>
  );
}
