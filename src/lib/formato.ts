/** "1.234,56", "-$ 1.234,56", "U$S 20,00" → número. Devuelve NaN si no es un monto. */
export function parseMontoAR(texto: string): number {
  const limpio = texto.replace(/U\$S|\$|\s/g, "");
  const negativo = limpio.startsWith("-") || limpio.endsWith("-");
  const cifras = limpio.replace(/-/g, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(cifras)) return NaN;
  const n = Number(cifras.replace(/\./g, "").replace(",", "."));
  return negativo ? -n : n;
}

/** "29/10/26" o "29-10-2026" → "2026-10-29". */
export function parseFechaAR(texto: string): string {
  const m = texto.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/);
  if (!m) throw new Error(`Fecha no reconocida: "${texto}"`);
  const anio = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${anio}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

export const periodoDe = (fechaIso: string) => fechaIso.slice(0, 7);

export const redondear = (n: number) => Math.round(n * 100) / 100;

export const cuadra = (a: number, b: number) => Math.abs(a - b) < 0.015;

const formatoPesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
export const pesos = (n: number) => formatoPesos.format(n);

/**
 * Normaliza la descripción para que las reglas la reconozcan:
 * minúsculas, sin acentos, sin prefijos de procesadores de pago ni códigos sueltos.
 * "Merpago*pampas" → "pampas"; "Anthropic* claud in1us58ub" → "anthropic claud".
 */
export function normalizarComercio(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^(merpago|mercadopago|mp|dlo|pvs|wl)\s*\*\s*/, "")
    .replace(/\*/g, " ")
    .trim()
    .split(/\s+/)
    // códigos de operación: tokens con letras y números mezclados, o números largos.
    // La primera palabra se conserva siempre ("GRUPOGERENCIADOR027" es el nombre del comercio).
    .filter((t, i) => t && (i === 0 || (!(/\d/.test(t) && /[a-z]/.test(t) && t.length >= 6) && !/^\d{5,}$/.test(t))))
    .join(" ")
    .trim();
}
