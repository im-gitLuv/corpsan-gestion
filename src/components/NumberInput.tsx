"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { parseDecimalInput } from "@/lib/numeric-input";

/**
 * Campo de números tolerante: acepta punto y coma como separador decimal y
 * separadores de miles, sin reiniciarse mientras se escribe.
 * Mantiene el texto tal como lo teclea el usuario (ej. «1.234,56») y entrega
 * al formulario un valor canónico («1234.56» o "") que Number() entiende.
 * Reemplaza a <input type="number">, que rechaza la coma y borra el punto
 * suelto durante la escritura.
 */
export default function NumberInput({
  value, onChange, required, disabled, placeholder, className, style, id, min, step,
}: {
  value: string | number;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  style?: CSSProperties;
  id?: string;
  /** Aceptados por compatibilidad con los inputs type="number" anteriores. */
  min?: number | string;
  step?: number | string;
}) {
  const toText = (v: string | number) => (v === "" || v === null || v === undefined ? "" : String(v));
  const [text, setText] = useState(() => toText(value));
  const focused = useRef(false);

  useEffect(() => {
    // Solo sincroniza cuando el usuario no está escribiendo, para no borrar
    // separadores intermedios («12.» → 12) mientras teclea.
    if (!focused.current) setText(toText(value));
  }, [value]);

  function commit(next: string) {
    setText(next);
    const parsed = parseDecimalInput(next);
    onChange(parsed === null ? "" : String(parsed));
  }

  return <input
    type="text"
    inputMode="decimal"
    autoComplete="off"
    spellCheck={false}
    id={id}
    className={className}
    style={style}
    required={required}
    disabled={disabled}
    placeholder={placeholder}
    value={text}
    onFocus={() => { focused.current = true; }}
    onBlur={() => { focused.current = false; setText(toText(value)); }}
    onChange={(e) => {
      let next = e.target.value.replace(/[^0-9.,+-]/g, "");
      next = next.replace(/(?!^)-/g, "").replace(/^\+/, "");
      commit(next);
    }}
  />;
}
