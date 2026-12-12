import { LOGO_DATA_URL } from './logo-data';

/**
 * Membrete único de los imprimibles del sistema, inspirado en el modelo de
 * carta de la empresa (banda gris con ondas amarilla y plateada, logotipo arriba
 * a la izquierda y pie de página con los datos de contacto).
 *
 * Tiene dos salidas con el mismo origen para que no diverjan:
 *  - «Membrete» / «MembretePie» (src/components/Membrete.tsx) para las páginas que
 *    se imprimen directamente desde la aplicación.
 *  - membreteHtml() / membretePieHtml() para los documentos armados como HTML
 *    (recibo eventual, conciliación y su descarga).
 *
 * Las ondas y los chevrones son SVG con preserveAspectRatio="none", así la banda
 * se estira o encoge sin deformarse en vertical u horizontal (carta, A4, apaisado).
 */

export const MEMBRETE_CSS = `
.mb-head{position:relative;height:96px;overflow:hidden;margin:0 0 18px;background:#fff;font-family:Arial,Helvetica,sans-serif;break-inside:avoid;break-after:avoid}
.mb-head>svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.mb-marca{position:absolute;left:12mm;top:10px;display:flex;align-items:center;gap:12px;max-width:calc(58% + 12mm)}
.mb-logo{height:42px;width:auto;display:block;flex:none}
.mb-empresa{color:#fff;line-height:1.3;font-size:10.5px}
.mb-empresa b{display:block;font-size:14px;letter-spacing:.3px}
.mb-pie{position:relative;height:46px;overflow:hidden;margin-top:22px;background:#fff;color:#5b5e63;font-family:Arial,Helvetica,sans-serif;break-inside:avoid}
.mb-pie>svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.mb-contacto{position:absolute;left:12mm;right:118px;bottom:8px;display:flex;gap:24px;font-size:7.6px;line-height:1.3;color:#5b5e63;white-space:nowrap}
.mb-contacto>div{min-width:0}
.mb-contacto b{display:block;color:#33363b;font-size:8.4px}
.mb-contacto span{display:block;overflow:hidden;text-overflow:ellipsis}
.rcb-titulo{border-left:5px solid #F6B40E;padding-left:12px}
.rcb-seccion{border-bottom-color:#F6B40E}
/* Impresión: página sin margen (@page margin:0, así el navegador no añade título, enlace ni fecha)
   y el membrete fijo: banda arriba y pie abajo, repetidos en cada hoja, a ras del borde. */
@media print{
  .mb-head{position:fixed;top:0;left:0;right:0;margin:0}
  .mb-pie{position:fixed;bottom:0;left:0;right:0;margin:0}
  .hoja,.recibo-sheet{padding:118px 12mm 18mm}
}
`;

/** Ondas de la banda superior: gris (fondo), amarillo y plateado hacia la derecha. */
const OLAS =
  '<svg viewBox="0 0 1000 170" preserveAspectRatio="none" aria-hidden="true">' +
  '<path fill="#6b6d70" d="M0 0H1000V6C560 22 430 150 0 150Z"/>' +
  '<path fill="#F6B40E" d="M0 150C430 150 560 22 1000 6V0C562 8 436 134 0 134Z"/>' +
  '<path fill="#c9cbcd" d="M0 170C428 170 558 42 1000 26V6C560 22 430 150 0 150Z"/>' +
  "</svg>";

/** Pie: línea amarilla, chevrones amarillo/plata/gris y barra gris, como el modelo. */
const PIE_SVG =
  '<svg viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true">' +
  '<rect width="1000" height="2" fill="#F6B40E"/>' +
  '<path fill="#F6B40E" d="M806 33 848 7h38l-42 26z"/>' +
  '<path fill="#c9cbcd" d="M848 33 890 7h38l-42 26z"/>' +
  '<path fill="#8c8e91" d="M890 33 932 7h38l-42 26z"/>' +
  '<rect y="34" width="1000" height="6" fill="#6b6d70"/>' +
  "</svg>";

const escape = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

export const EMPRESA = {
  nombre: "CORPORACIÓN SANTAMARIA, C.A.",
  rif: "RIF: J-31290505-0",
  telefono: "+58 414 3942826",
  emails: ["contacto@corp-sm.com", "corporacionsantamaria2@gmail.com"],
  direccion: "Av. El Ejercito, No. 14, Frente a Plaza Colón. Maturín, Monagas",
};

function marcaHtml(lineas: string[]): string {
  const texto = (lineas.length ? lineas : [EMPRESA.rif]).map((l) => escape(l)).join("<br>");
  return (
    '<div class="mb-marca">' +
    `<img class="mb-logo" src="${LOGO_DATA_URL}" alt="CorpSan">` +
    `<div class="mb-empresa"><b>${EMPRESA.nombre}</b>${texto}</div>` +
    "</div>"
  );
}

/** Interior del encabezado (las páginas lo colocan dentro de <header class="mb-head">). */
export function membreteInternoHtml(lineas: string[] = []): string {
  return OLAS + marcaHtml(lineas);
}

/** Interior del pie (las páginas lo colocan dentro de <footer class="mb-pie">). */
export function membretePieInternoHtml(): string {
  const contacto = (titulo: string, ...lineas: string[]) =>
    `<div><b>${escape(titulo)}</b>${lineas.map((l) => `<span>${escape(l)}</span>`).join("")}</div>`;
  return PIE_SVG + '<div class="mb-contacto">' +
    contacto("Teléfono", EMPRESA.telefono) +
    contacto("Email", ...EMPRESA.emails) +
    contacto("Dirección", EMPRESA.direccion) +
    "</div>";
}

/** Encabezado como HTML (documentos armados como texto). */
export function membreteHtml(lineas: string[] = []): string {
  return `<header class="mb-head">${membreteInternoHtml(lineas)}</header>`;
}

/** Pie de página como HTML (documentos armados como texto). */
export function membretePieHtml(): string {
  return `<footer class="mb-pie">${membretePieInternoHtml()}</footer>`;
}

/** Hoja completa para los documentos armados como texto: estilos + membrete + pie. */
export function membreteDocumento(titulo: string, cuerpo: string, estilos: string, orientacion: "letter" | "a4-horizontal" | "a3-horizontal" = "letter", lineas: string[] = []): string {
  // Sin «size» en vertical: la hoja la elige el usuario en el diálogo (carta, A4 u oficio); el diseño cabe en las tres.
  const pagina = orientacion === "a3-horizontal" ? "@page{size:A3 landscape;margin:0}" : orientacion === "a4-horizontal" ? "@page{size:A4 landscape;margin:0}" : "@page{margin:0}";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(titulo)}</title><style>
*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff}body{font:13px Arial,Helvetica,sans-serif;color:#1c1c1e;color-scheme:light}
.hoja{padding:0 12mm 10mm}
${MEMBRETE_CSS}
${pagina}
${estilos}
</style></head><body><div class="hoja">${membreteHtml(lineas)}${cuerpo}${membretePieHtml()}</div></body></html>`;
}
