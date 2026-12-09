"use client";

import {
  useEffect,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import {
  getCountry,
  searchCountries,
  type Country,
  type PaisCode,
} from "@/lib/geo/countries";

interface CountrySelectProps {
  id: string;
  value: PaisCode | "";
  onChange(code: PaisCode): void;
  error?: string;
}

export default function CountrySelect({
  id,
  value,
  onChange,
  error,
}: CountrySelectProps) {
  const listId = `${id}-listbox`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [touched, setTouched] = useState(false);

  const options = searchCountries(query);
  const selectedName = getCountry(value)?.nome ?? "";
  const inputValue = open ? query : selectedName;
  const activeCode = options[activeIndex]?.code;

  useEffect(() => {
    if (!open || !activeCode) return;
    document
      .getElementById(`${listId}-${activeCode}`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeCode, listId]);

  function openList(text: string) {
    setQuery(text);
    setOpen(true);
    setTouched(false);
    const all = searchCountries("");
    const selectedIndex = all.findIndex((country) => country.code === value);
    setActiveIndex(text === "" && selectedIndex >= 0 ? selectedIndex : 0);
  }

  function closeList() {
    setOpen(false);
    setQuery("");
    setTouched(false);
    setActiveIndex(0);
  }

  function select(country: Country) {
    onChange(country.code);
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
      if (options.length === 0) return;
      const next =
        event.key === "ArrowDown"
          ? Math.min(activeIndex + 1, options.length - 1)
          : Math.max(activeIndex - 1, 0);
      setActiveIndex(next);
      return;
    }

    if (event.key === "Enter") {
      const active = options[activeIndex];
      if (open && active && touched) {
        event.preventDefault();
        select(active);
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
        País
      </label>
      <div className="relative">
        {value && !open && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/flags/4x3/${value.toLowerCase()}.svg`}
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
          className={`rd-input rd-input--chevron ${value && !open ? "pl-9" : ""} ${error ? "error" : ""}`}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          aria-invalid={error ? true : undefined}
          aria-activedescendant={
            open && activeCode ? `${listId}-${activeCode}` : undefined
          }
          placeholder="Selecione o país"
          value={inputValue}
          onChange={handleChange}
          onFocus={() => openList("")}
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
            {options.length === 0 ? (
              <li
                role="option"
                aria-disabled="true"
                aria-selected={false}
                className="px-3 py-2 text-xs text-ink/70"
              >
                Nenhum país encontrado
              </li>
            ) : (
              options.map((country, index) => (
                <li
                  key={country.code}
                  id={`${listId}-${country.code}`}
                  role="option"
                  aria-selected={country.code === value}
                  className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-sm ${
                    index === activeIndex ? "bg-bg-surface" : ""
                  }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => select(country)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/flags/4x3/${country.code.toLowerCase()}.svg`}
                    alt=""
                    aria-hidden="true"
                    width={20}
                    height={15}
                    loading="lazy"
                  />
                  {country.nome}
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
