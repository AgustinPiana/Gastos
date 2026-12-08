import { cuadra, redondear } from "./formato";
import type { Movimiento, ResultadoParser } from "./tipos";

/**
 * Pasa a pesos los consumos en dólares de las tarjetas, con el tipo de cambio de cada resumen.
 *
 * 1. Real: el resumen siguiente de la misma tarjeta dice con qué TC se pagaron
 *    ("Su pago en pesos 195.445,56 tc1540,000"). Es lo que efectivamente salió de tu bolsillo.
 * 2. Estimado: si todavía no está el resumen siguiente, se usa la base de la percepción RG 5617
 *    dividida por los dólares del resumen (es el TC oficial que usó el banco para la percepción).
 *    Queda marcado como estimado; al subir el resumen siguiente se puede recalcular.
 */
export function convertirDolares(resultados: ResultadoParser[]): void {
  const tarjetas = resultados.filter((r) => r.resumen);
  for (const r of tarjetas) {
    const enUsd = r.movimientos.filter((m) => m.moneda === "USD");
    if (!enUsd.length) continue;

    const siguiente = tarjetas
      .filter((o) => o.fuente === r.fuente && o.resumen!.cierre > r.resumen!.cierre)
      .sort((a, b) => a.resumen!.cierre.localeCompare(b.resumen!.cierre))[0];

    let cambio: Movimiento["cambio"] | undefined;
    if (siguiente?.resumen?.tcPagoAnterior) {
      cambio = { tc: siguiente.resumen.tcPagoAnterior, estimado: false };
    } else if (r.resumen!.basePercepcionUsd && r.resumen!.totalAPagarUsd > 0) {
      cambio = { tc: redondear(r.resumen!.basePercepcionUsd / r.resumen!.totalAPagarUsd), estimado: true };
    }

    if (!cambio) {
      r.advertencias.push("Hay consumos en dólares y no encontré con qué tipo de cambio pasarlos a pesos");
      continue;
    }
    for (const m of enUsd) {
      m.cambio = cambio;
      m.montoArs = redondear(m.monto * cambio.tc);
    }
    const total = redondear(enUsd.reduce((s, m) => s + m.monto, 0));
    const texto = `U$S ${total} → $ ${redondear(total * cambio.tc)} (TC ${cambio.tc}${cambio.estimado ? ", estimado hasta que subas el resumen siguiente" : ", el del pago"})`;
    if (cambio.estimado) r.advertencias.push(texto);
    else r.controles.push(texto);
    if (!cuadra(total, r.resumen!.totalAPagarUsd)) {
      r.advertencias.push(`Los dólares leídos (U$S ${total}) no coinciden con el total en dólares (U$S ${r.resumen!.totalAPagarUsd})`);
    }
  }
}
