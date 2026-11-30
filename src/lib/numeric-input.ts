/**
 * Parser tolerante para campos de números escritos a mano.
 * Acepta punto o coma como separador decimal y separadores de miles en
 * cualquier combinación razonable, sin importar el teclado del usuario:
 *   «1234.56» · «1234,56» · «1.234,56» · «1,234.56» · «1.500» · «12,» · «,5»
 * Devuelve null cuando el texto todavía no forma un número legible.
 * El resultado siempre es un número JavaScript; quien lo muestra lo formatea.
 */
export function parseDecimalInput(raw: string): number | null {
  let s = String(raw ?? "").trim().replace(/\s/g, "");
  if (!s) return null;
  const negativo = s.startsWith("-");
  if (negativo) s = s.slice(1);
  if (!s) return null;
  const puntos = (s.match(/\./g) || []).length;
  const comas = (s.match(/,/g) || []).length;
  if (puntos && comas) {
    // El separador que aparece más al final es el decimal; el otro es de miles.
    if (s.lastIndexOf(".") > s.lastIndexOf(",")) s = s.replace(/,/g, "");
    else s = s.replace(/\./g, "");
    s = s.replace(",", ".");
  } else if (puntos > 1 || comas > 1) {
    // Varios separadores iguales: son miles («1.234.567» / «1,234,567»).
    if (!/^\d{1,3}(?:[.,]\d{3})+$/.test(s)) return null;
    s = s.replace(/[.,]/g, "");
  } else if (puntos === 1 || comas === 1) {
    const i = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
    const entera = s.slice(0, i), decimal = s.slice(i + 1);
    if (!entera) {
      // «,5» / «.5» → 0.5; un separador solo («,» / «.») todavía no es número.
      if (!decimal) return null;
      s = "0." + decimal;
    } else if (decimal.length === 3 && !/^0\d*$/.test(entera)) {
      // Exactamente tres dígitos al final: separador de miles del locale es-VE
      // («1.500» = 1500). Con cero a la izquierda es decimal («0.500» = 0.5).
      s = entera + decimal;
    } else {
      s = entera + "." + decimal;
    }
  }
  if (!/^\d+(?:\.\d*)?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negativo ? -n : n;
}

/** Valor canónico para guardar en el estado del formulario: "" o «1234.56». */
export function numericInputValue(raw: string): string {
  const n = parseDecimalInput(raw);
  return n === null ? "" : String(n);
}
