"use client";

import {
  useEffect,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import { normalizeSearch } from "@/lib/geo/countries";

export interface ComboOption {
  value: string;
  label: string;
  hint?: string;
  icon?: string;
}

interface SearchableComboboxProps {
  id: string;
  label: string;
  options: ComboOption[];
  value: string;
  onChange(value: string): void;
  placeholder?: string;
  disabled?: boolean;
  loading?: boolean;
  error?: string;
  invalid?: boolean;
  describedBy?: string;
  emptyText?: string;
  maxVisible?: number;
  match?: (option: ComboOption, normalizedQuery: string) => number;
}

const DEFAULT_MAX_VISIBLE = 50;

function defaultMatch(option: ComboOption, normalizedQuery: string): number {
  if (normalizedQuery === "") return 1;

  const hint = option.hint ? normalizeSearch(option.hint) : "";
  const value = normalizeSearch(option.value);

  if (hint.startsWith(normalizedQuery) || value.startsWith(normalizedQuery))
    return 2;
  if (normalizeSearch(option.label).includes(normalizedQuery)) return 1;
  return 0;
}

function optionText(option: ComboOption): string {
  return option.hint ? `${option.hint} — ${option.label}` : option.label;
}

function rankOptions(
  options: ComboOption[],
  normalizedQuery: string,
  match: (option: ComboOption, normalizedQuery: string) => number,
  maxVisible: number,
): ComboOption[] {
  return options
    .map((option, index) => ({
      option,
      index,
      rank: match(option, normalizedQuery),
    }))
    .filter((item) => item.rank > 0)
    .sort((a, b) => b.rank - a.rank || a.index - b.index)
    .slice(0, maxVisible)
    .map((item) => item.option);
}

export default function SearchableCombobox({
  id,
  label,
  options,
  value,
  onChange,
  placeholder,
  disabled,
  loading,
  error,
  invalid,
  describedBy,
  emptyText,
  maxVisible = DEFAULT_MAX_VISIBLE,
  match = defaultMatch,
}: SearchableComboboxProps) {
  const listId = `${id}-listbox`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [touched, setTouched] = useState(false);

  const visible = rankOptions(
    options,
    normalizeSearch(query),
    match,
    maxVisible,
  );
  const selected = options.find((option) => option.value === value);
  const inputValue = open ? query : selected ? optionText(selected) : "";
  const activeOption = visible[activeIndex];

  useEffect(() => {
    if (!open || !activeOption) return;
    document
      .getElementById(`${listId}-${activeIndex}`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex, activeOption, listId]);

  function openList(text: string) {
    setQuery(text);
    setOpen(true);
    setTouched(false);

    const ranked = rankOptions(
      options,
      normalizeSearch(text),
      match,
      maxVisible,
    );
    const selectedIndex = ranked.findIndex((option) => option.value === value);
    setActiveIndex(text === "" && selectedIndex >= 0 ? selectedIndex : 0);
  }

  function closeList() {
    setOpen(false);
    setQuery("");
    setTouched(false);
    setActiveIndex(0);
  }

  function select(option: ComboOption) {
    onChange(option.value);
    closeList();
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    openList(event.target.value);
    setTouched(true);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setTouched(true);
      if (!open) {
        openList("");
        return;
      }
      if (visible.length === 0) return;
      const next =
        event.key === "ArrowDown"
          ? Math.min(activeIndex + 1, visible.length - 1)
          : Math.max(activeIndex - 1, 0);
      setActiveIndex(next);
      return;
    }

    if (event.key === "Enter") {
      if (open && activeOption && touched) {
        event.preventDefault();
        select(activeOption);
      }
      return;
    }

    if (event.key === "Escape") {
      closeList();
    }
  }

  return (
    <div>
      <label id={`${id}-label`} htmlFor={id} className="rd-label">
        {label}
      </label>
      <div className="relative">
        {selected?.icon && !open && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={selected.icon}
            alt=""
            aria-hidden="true"
            width={20}
            height={15}
            loading="lazy"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
          />
        )}
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          className={`rd-input rd-input--chevron ${selected?.icon && !open ? "pl-9" : ""} ${error || invalid ? "error" : ""}`}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          aria-invalid={error || invalid ? true : undefined}
          aria-describedby={describedBy}
          aria-busy={loading || undefined}
          aria-activedescendant={
            open && activeOption ? `${listId}-${activeIndex}` : undefined
          }
          placeholder={placeholder}
          value={inputValue}
          disabled={disabled}
          onChange={handleChange}
          onFocus={() => openList("")}
          onClick={() => {
            if (!open) openList("");
          }}
          onKeyDown={handleKeyDown}
          onBlur={closeList}
        />
        {open && (
          <ul
            id={listId}
            role="listbox"
            aria-labelledby={`${id}-label`}
            className="rd-listbox"
          >
            {loading ? (
              <li
                role="option"
                aria-disabled="true"
                aria-selected={false}
                className="px-3 py-2 text-xs text-ink/70"
              >
                Carregando...
              </li>
            ) : visible.length === 0 ? (
              <li
                role="option"
                aria-disabled="true"
                aria-selected={false}
                className="px-3 py-2 text-xs text-ink/70"
              >
                {emptyText ?? "Nenhuma opção encontrada"}
              </li>
            ) : (
              visible.map((option, index) => (
                <li
                  key={`${option.value}-${index}`}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={option.value === value}
                  className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-sm ${
                    index === activeIndex ? "bg-bg-surface" : ""
                  }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => select(option)}
                >
                  {option.icon && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={option.icon}
                      alt=""
                      aria-hidden="true"
                      width={20}
                      height={15}
                      loading="lazy"
                    />
                  )}
                  <span>{optionText(option)}</span>
                </li>
              ))
            )}
          </ul>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-error">{error}</p>}
    </div>
  );
}
