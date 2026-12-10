"use client";

/**
 * Importes de facturas por moneda. La relación histórica está en dólares y
 * conviven facturas en bolívares: las dos monedas nunca se suman.
 */
import { CurrencyValue } from "@/components/CurrencyTools";
import { admMoneda, type AdmRow } from "@/lib/adm";

export interface Montos { USD: number; Bs: number }

export const formatoDinero = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Los mismos importes en una línea: «USD 1.234,56 · Bs 890,00». */
export const textoMoneda = (m: Montos) => [m.USD ? `USD ${formatoDinero.format(m.USD)}` : "", m.Bs ? `Bs ${formatoDinero.format(m.Bs)}` : ""]
  .filter(Boolean).join(" · ") || "—";

/** Suma un campo separando dólares de bolívares; una factura sin moneda indicada se cuenta en dólares. */
export function sumarMonedas(filas: AdmRow[], campo: string): Montos {
  return filas.reduce((m: Montos, f) => {
    if (admMoneda(f, "FACTURAS") === "USD") m.USD += Number(f[campo]) || 0; else m.Bs += Number(f[campo]) || 0;
    return m;
  }, { USD: 0, Bs: 0 });
}

/** Un importe en su moneda; si hay de las dos, el dólar va primero y el bolívar debajo. */
export function Dinero({ montos }: { montos: Montos }) {
  const principal = montos.USD || !montos.Bs ? "USD" : "Bs";
  const otro = principal === "USD" ? "Bs" : "USD";
  return (
    <>
      <strong>
        <CurrencyValue amount={montos[principal]} currency={principal === "USD" ? "USD" : "VES"}>
          {principal} {formatoDinero.format(montos[principal])}
        </CurrencyValue>
      </strong>
      {montos[otro] ? <small className="adm-otra-moneda">{otro} {formatoDinero.format(montos[otro])}</small> : null}
    </>
  );
}
