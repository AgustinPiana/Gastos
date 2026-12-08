import { cuadra, normalizarComercio, parseMontoAR, periodoDe, pesos, redondear } from "../formato";
import type { DatosResumen, Movimiento, ResultadoParser } from "../tipos";

/**
 * Parser del resumen de Visa Macro.
 *
 * Macro entrega el PDF como imagen (sin texto). Lo que se lee es el texto del resumen copiado
 * desde la web de Macro y pegado en un .txt: un listado de ancho fijo.
 *
 *   CIERRE 26 Nov 26      VENCIMIENTO 04 Dic 26
 *       Fecha       Comprobante Referencia                     $          u$s
 *                               SALDO ANTERIOR       114.879,56          0,00
 *       11 Noviembre   26           SU PAGO EN PESOS 114.879,56-
 *                  31 Octubre     26 097222 *  PLAYSTATION      787096905USD      124,99        124,99
 *                  01 Noviembre   26 471007 *  NETFLIX.COM      71546118344804341      19999,00
 *                  TARJETA 5603 Total Consumos de FULANO          104257,81 *      124,99 *
 *                  26 Noviembre   26           IMPUESTO DE SELLOS        $       2165,53
 *    Saldo Actual	  $ 185.032,46	  U$S 124,99
 *
 * La columna (pesos o dólares) se decide por la posición del monto en la línea,
 * tomando como referencia la línea "Total Consumos". Si Macro cambia el formato,
 * todo lo que hay que tocar está en este archivo.
 */

const CUIT_MACRO = "30-50001008-4";

export function esMacro(texto: string): boolean {
  return texto.includes(CUIT_MACRO) && /Total Consumos de/.test(texto);
}

const MESES: Record<string, string> = {
  ene: "01", feb: "02", mar: "03", abr: "04", may: "05", jun: "06",
  jul: "07", ago: "08", sep: "09", set: "09", oct: "10", nov: "11", dic: "12",
};

/** ("26", "Nov" o "Noviembre", "26") → "2026-11-26" */
function fecha(dia: string, mes: string, anio: string): string {
  const m = MESES[mes.slice(0, 3).toLowerCase()];
  if (!m) throw new Error(`Macro: mes no reconocido "${mes}"`);
  return `20${anio}-${m}-${dia.padStart(2, "0")}`;
}

const FECHA = String.raw`(\d{2}) ([A-Za-zÁÉÍÓÚáéíóú]+) +(\d{2})`;
const IMPORTE = String.raw`(\d[\d.]*,\d{2})(-?)`;
// 31 Octubre 26 097222 *  PLAYSTATION      787096905USD      124,99        124,99
const RE_CONSUMO = new RegExp(String.raw`^\s*${FECHA} (\d{6}) \*\s+(.+?)\s+${IMPORTE}\s*$`);
// 26 Noviembre 26           IMPUESTO DE SELLOS        $       2165,53
const RE_CARGO = new RegExp(String.raw`^\s*${FECHA}\s{3,}(.+?)\s+${IMPORTE}\s*$`);
const RE_PAGO = new RegExp(String.raw`^\s*${FECHA}\s+SU PAGO EN (PESOS|DOLARES)\s+${IMPORTE}`);

function buscar(texto: string, re: RegExp, que: string): RegExpMatchArray {
  const m = texto.match(re);
  if (!m) throw new Error(`Macro: no encontré ${que}`);
  return m;
}

export function parsearMacro(texto: string, archivo: string): ResultadoParser {
  const advertencias: string[] = [];
  const controles: string[] = [];
  const lineas = texto.split(/\r?\n/);

  const fechas = buscar(texto, /CIERRE (\d{2}) (\w{3}) (\d{2})\s+VENCIMIENTO (\d{2}) (\w{3}) (\d{2})/, "las fechas de cierre y vencimiento");
  const cierre = fecha(fechas[1], fechas[2], fechas[3]);
  const vencimiento = fecha(fechas[4], fechas[5], fechas[6]);
  // Mes del resumen = mes de vencimiento, igual que Santander.
  const periodo = periodoDe(vencimiento);

  const saldoAnt = buscar(texto, /SALDO ANTERIOR\s+(-?[\d.]+,\d{2})(-?)\s+(-?[\d.]+,\d{2})/, "el saldo anterior");
  const saldoAnteriorArs = parseMontoAR(saldoAnt[1]) * (saldoAnt[2] ? -1 : 1);
  const saldoAnteriorUsd = parseMontoAR(saldoAnt[3]);
  const saldoActual = buscar(texto, /Saldo Actual\s+\$ ([\d.]+,\d{2})\s+U\$S ([\d.]+,\d{2})/, "el saldo actual");

  // Columnas: dónde terminan los montos en pesos y en dólares, según la línea de total de consumos.
  const lineaTotal = lineas.find((l) => /Total Consumos de/.test(l));
  const totalMatch = lineaTotal?.match(/([\d.]+,\d{2}) \*\s+([\d.]+,\d{2}) \*/);
  if (!lineaTotal || !totalMatch) throw new Error("Macro: no encontré la línea de Total Consumos");
  const finArs = lineaTotal.indexOf(totalMatch[1]) + totalMatch[1].length;
  const finUsd = lineaTotal.lastIndexOf(totalMatch[2]) + totalMatch[2].length;
  const esColumnaUsd = (linea: string, importe: string) => {
    const fin = linea.lastIndexOf(importe) + importe.length;
    return Math.abs(fin - finUsd) < Math.abs(fin - finArs);
  };

  const movimientos: Movimiento[] = [];
  let pagosArs = 0;
  let baseRg5617: number | null = null;
  let baseServiciosDigitales: number | null = null;

  for (const linea of lineas) {
    const pago = linea.match(RE_PAGO);
    if (pago) {
      const monto = parseMontoAR(pago[5]) * (pago[6] ? -1 : 1); // "114.879,56-": el "-" final es crédito, resta deuda
      if (pago[4] === "PESOS") pagosArs += monto;
      continue;
    }

    const consumo = linea.match(RE_CONSUMO);
    if (consumo) {
      const [, dia, mes, anio, comprobante, descripcionCruda, importe, signo] = consumo;
      const f = fecha(dia, mes, anio);
      const moneda = esColumnaUsd(linea, importe) ? "USD" : "ARS";
      // En dólares, la referencia trae el monto en moneda original: se saca de la descripción.
      const descripcion = descripcionCruda.replace(/\s+[\d.]+,\d{2}$/, "").replace(/\s{2,}/g, " ").trim();
      const cuotaM = descripcion.match(/\bC\.?\s?(\d{1,2})\/(\d{1,2})\b/);
      const cuota = cuotaM ? { actual: Number(cuotaM[1]), total: Number(cuotaM[2]) } : null;
      const monto = parseMontoAR(importe) * (signo ? -1 : 1);
      movimientos.push({
        id: `macro:${comprobante}:${f}${cuota ? `:${cuota.actual}de${cuota.total}` : ""}`,
        fuente: "macro", fecha: f, periodo, descripcion,
        comercio: normalizarComercio(descripcion.replace(/\bC\.?\s?\d{1,2}\/\d{1,2}\b/, "")),
        monto, moneda, montoArs: moneda === "ARS" ? monto : null, cuota,
        tipo: monto < 0 ? "reintegro" : "gasto", referencia: comprobante, archivo,
      });
      continue;
    }

    const cargo = linea.match(RE_CARGO);
    if (cargo && !/SALDO ANTERIOR|SU PAGO/.test(linea)) {
      const [, dia, mes, anio, descripcionCruda, importe, signo] = cargo;
      const f = fecha(dia, mes, anio);
      // "IMPUESTO DE SELLOS        $" → el "$" final es parte del texto, no del monto
      const descripcion = descripcionCruda.replace(/\s+P?\s*\$$/, (m) => (m.includes("P") ? " P" : "")).replace(/\s{2,}/g, " ").trim();
      const monto = parseMontoAR(importe) * (signo ? -1 : 1);
      const base = descripcion.match(/\(\s*([\d.]+,\d{2})\s*\)/);
      if (base && /RG ?5617/i.test(descripcion)) baseRg5617 = parseMontoAR(base[1]);
      if (base && /RG ?4240/i.test(descripcion)) baseServiciosDigitales = parseMontoAR(base[1]);
      movimientos.push({
        id: `macro:cargo:${cierre}:${normalizarComercio(descripcion)}:${monto}`,
        fuente: "macro", fecha: f, periodo, descripcion, comercio: normalizarComercio(descripcion),
        monto, moneda: esColumnaUsd(linea, importe) ? "USD" : "ARS", montoArs: null, cuota: null,
        tipo: "impuesto", referencia: null, archivo,
      });
      const ultimo = movimientos[movimientos.length - 1];
      if (ultimo.moneda === "ARS") ultimo.montoArs = monto;
    }
  }

  // TC con que se pagaron los dólares del resumen anterior: lo pagado de más sobre el saldo en pesos.
  const tcPagoAnterior =
    saldoAnteriorUsd > 0 && -pagosArs > saldoAnteriorArs ? redondear((-pagosArs - saldoAnteriorArs) / saldoAnteriorUsd) : null;

  const resumen: DatosResumen = {
    cierre,
    vencimiento,
    tcPagoAnterior,
    // La RG 5617 se calcula sobre servicios digitales en pesos + dólares al TC del cierre.
    // Restando la base de servicios digitales (RG 4240) queda la parte en dólares.
    basePercepcionUsd: baseRg5617 !== null ? redondear(baseRg5617 - (baseServiciosDigitales ?? 0)) : null,
    totalAPagarArs: parseMontoAR(saldoActual[1]),
    totalAPagarUsd: parseMontoAR(saldoActual[2]),
  };

  // Control 1: consumos leídos = "Total Consumos".
  const consumos = movimientos.filter((m) => m.referencia !== null);
  const suma = (moneda: "ARS" | "USD", lista: Movimiento[]) =>
    redondear(lista.filter((m) => m.moneda === moneda).reduce((s, m) => s + m.monto, 0));
  const [totalArs, totalUsd] = [parseMontoAR(totalMatch[1]), parseMontoAR(totalMatch[2])];
  if (cuadra(suma("ARS", consumos), totalArs) && cuadra(suma("USD", consumos), totalUsd)) {
    controles.push(`Consumos ${pesos(totalArs)} + U$S ${totalUsd} cuadran con el total del resumen`);
  } else {
    advertencias.push(
      `Los consumos no cuadran: leí ${pesos(suma("ARS", consumos))} / U$S ${suma("USD", consumos)}, el resumen dice ${pesos(totalArs)} / U$S ${totalUsd}`,
    );
  }

  // Control 2: saldo anterior - pagos + consumos + cargos = saldo actual.
  const saldoCalculado = redondear(saldoAnteriorArs + pagosArs + suma("ARS", movimientos));
  if (cuadra(saldoCalculado, resumen.totalAPagarArs)) controles.push(`Saldo actual ${pesos(saldoCalculado)} cuadra`);
  else advertencias.push(`El saldo actual no cuadra: calculé ${pesos(saldoCalculado)}, el resumen dice ${pesos(resumen.totalAPagarArs)}`);

  return { fuente: "macro", archivo, movimientos, resumen, controles, advertencias };
}
