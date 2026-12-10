"use client";

/**
 * Membrete de los imprimibles que se imprimen desde la propia página.
 * <Membrete /> va al inicio de la hoja y <MembretePie /> al final; los estilos
 * viajan con el encabezado. El texto de la empresa (RIF, ciudad…) es el que ya
 * traía cada documento.
 */
import { MEMBRETE_CSS, membreteInternoHtml, membretePieInternoHtml } from "@/lib/membrete";

export function Membrete({ lineas }: { lineas?: string[] }) {
  return (
    <>
      <style>{MEMBRETE_CSS}</style>
      <header className="mb-head" dangerouslySetInnerHTML={{ __html: membreteInternoHtml(lineas) }} />
    </>
  );
}

export function MembretePie() {
  return <footer className="mb-pie" dangerouslySetInnerHTML={{ __html: membretePieInternoHtml() }} />;
}
