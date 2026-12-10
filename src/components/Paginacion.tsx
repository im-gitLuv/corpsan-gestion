"use client";

/**
 * Paginación de tablas largas: 50 filas por página con controles
 * «Anterior / Siguiente». Las listas que caben en una página no muestran nada.
 */
import { useState } from "react";

export const FILAS_POR_PAGINA = 50;

/** Devuelve la página actual (desde 0) y su porción de la lista; vuelve a la primera cuando cambia `clave`. */
export function usePaginacion<T>(filas: T[], clave: string) {
  const [estado, setEstado] = useState({ clave, pagina: 0 });
  const pagina = estado.clave === clave ? estado.pagina : 0;
  const paginas = Math.max(1, Math.ceil(filas.length / FILAS_POR_PAGINA));
  const actual = Math.min(pagina, paginas - 1);
  return {
    pagina: actual,
    paginas,
    visibles: filas.slice(actual * FILAS_POR_PAGINA, (actual + 1) * FILAS_POR_PAGINA),
    ir: (n: number) => setEstado({ clave, pagina: n }),
  };
}

export default function Paginacion({ pagina, paginas, total, onIr }: {
  pagina: number; paginas: number; total: number; onIr: (pagina: number) => void;
}) {
  if (paginas <= 1) return null;
  const desde = pagina * FILAS_POR_PAGINA + 1, hasta = Math.min(total, (pagina + 1) * FILAS_POR_PAGINA);
  return (
    <nav className="adm-pager" aria-label="Páginas de la tabla">
      <span className="adm-contador">{desde}–{hasta} de {total}</span>
      <div>
        <button type="button" className="mini" title="Página anterior" aria-label="Página anterior" disabled={pagina === 0} onClick={() => onIr(pagina - 1)}>‹</button>
        <span className="adm-contador">Página {pagina + 1} de {paginas}</span>
        <button type="button" className="mini" title="Página siguiente" aria-label="Página siguiente" disabled={pagina >= paginas - 1} onClick={() => onIr(pagina + 1)}>›</button>
      </div>
    </nav>
  );
}
