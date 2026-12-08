import { cuadra, normalizarComercio, parseFechaAR, parseMontoAR, periodoDe, pesos, redondear } from "../formato";
import type { DatosResumen, Movimiento, ResultadoParser } from "../tipos";

/**
 * Parser del resumen de Visa Santander (PDF con texto, "Copia fiel de carácter informativo").
 * Recibe el texto ya extraído del PDF, con las páginas unidas.
 *
 * Secciones que lee:
 *   Pago anterior y devoluciones   → tipo de cambio del pago anterior y devoluciones (reintegros)
 *   Movimientos de <titular>       → consumos, con cuota "2 de 3" y comprobante de 6 dígitos
 *   Impuestos, intereses y percepciones
 *   Total a pagar $ … U$S …        → control final
 *
 * Si Santander cambia el formato, todo lo que hay que tocar está en este archivo.
 */

const CUIT_SANTANDER = "30-50000845-4";

export function esSantander(texto: string): boolean {
  return texto.includes(CUIT_SANTANDER) && /Resumen Visa N/.test(texto);
}

const FECHA = String.raw`\d{2}/\d{2}/\d{2}`;
const MONTO = String.raw`-?(?:\$|U\$S) -?[\d.]+,\d{2}`;

// 19/10/26 Anthropic* claud in1us58ub 160640 U$S 20,00
// 08/08/26 Merpago*leutthe 3 de 3 578057 $ 36.666,00
// Nic argentina 002602 $ 8.500,00            (sin fecha: es la misma que la línea anterior)
const RE_CONSUMO = new RegExp(
  String.raw`^(?:(${FECHA}) )?(.+?)(?: (\d{1,2}) de (\d{1,2}))? (\d{6}) (${MONTO})$`,
);
// 26/11/26 Impuesto de sellos $ $ 590,51
// Db.rg 5617 30% ( 32080,00 ) $ 9.624,00
const RE_CARGO = new RegExp(String.raw`^(?:(${FECHA}) )?(.+?) (${MONTO})$`);

const RUIDO = /^(Copia fiel de car[aá]cter informativo|Fecha Descripci[oó]n|Visa cr[eé]dito terminada en)/;

function buscar(texto: string, re: RegExp, que: string): RegExpMatchArray {
  const m = texto.match(re);
  if (!m) throw new Error(`Santander: no encontré ${que}`);
  return m;
}

export function parsearSantander(texto: string, archivo: string): ResultadoParser {
  const advertencias: string[] = [];
  const controles: string[] = [];

  const cierre = parseFechaAR(buscar(texto, new RegExp(String.raw`Cierre\s+actual\s+(${FECHA})`), "la fecha de cierre")[1]);
  const vencimiento = parseFechaAR(
    buscar(texto, new RegExp(String.raw`Vencimiento\s+actual\s+(${FECHA})`), "la fecha de vencimiento")[1],
  );
  // Mes del resumen = mes de vencimiento: hay uno por mes (dos cierres pueden caer en el mismo mes).
  const periodo = periodoDe(vencimiento);

  const total = buscar(texto, /Total a pagar \$ ([\d.]+,\d{2})(?: U\$S ([\d.]+,\d{2}))?/, "el total a pagar");
  const tc = texto.match(/Su pago en pesos [\d.,]+ tc([\d.]+,\d+)/);
  const base = texto.match(/Db\.?rg 5617 [\d,]+% \( ?([\d.]+,\d{2}) ?\)/i);
  const restante = texto.match(/Saldo del resumen anterior \$ (-?[\d.]+,\d{2})/);

  const resumen: DatosResumen = {
    cierre,
    vencimiento,
    tcPagoAnterior: tc ? parseMontoAR(tc[1]) : null,
    basePercepcionUsd: base ? parseMontoAR(base[1]) : null,
    totalAPagarArs: parseMontoAR(total[1]),
    totalAPagarUsd: total[2] ? parseMontoAR(total[2]) : 0,
  };

  const movimientos: Movimiento[] = [];
  const lineas = texto.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

  type Seccion = "nada" | "pagos" | "consumos" | "cargos";
  let seccion: Seccion = "nada";
  let ultimaFecha = cierre;
  const subtotales = { ars: 0, usd: 0 };

  const agregar = (datos: Omit<Movimiento, "fuente" | "periodo" | "montoArs" | "archivo">) =>
    movimientos.push({
      ...datos,
      fuente: "santander",
      periodo,
      montoArs: datos.moneda === "ARS" ? datos.monto : null,
      archivo,
    });

  for (const linea of lineas) {
    if (/^Pago anterior y devoluciones/.test(linea)) { seccion = "pagos"; continue; }
    if (/^Movimientos de /.test(linea)) { seccion = "consumos"; continue; }
    if (/^Impuestos, intereses y percepciones/.test(linea)) { seccion = "cargos"; continue; }
    if (/^(Total a pagar|T[eé]rminos y condiciones)/.test(linea)) { seccion = "nada"; continue; }
    if (seccion === "nada" || RUIDO.test(linea)) continue;

    if (seccion === "consumos" && linea.startsWith("Subtotal de ")) {
      const m = linea.match(/\$ (-?[\d.]+,\d{2})(?: U\$S (-?[\d.]+,\d{2}))?/);
      if (m) {
        subtotales.ars += parseMontoAR(m[1]);
        subtotales.usd += m[2] ? parseMontoAR(m[2]) : 0;
      }
      seccion = "nada";
      continue;
    }

    if (seccion === "pagos") {
      if (/^(\d{2}\/\d{2}\/\d{2} )?(Saldo anterior|Su pago en|Saldo del resumen anterior)/.test(linea)) continue;
      // Cualquier otra cosa en esta sección es una devolución
      const m = linea.match(RE_CARGO);
      if (!m) { advertencias.push(`Línea no reconocida en pagos y devoluciones: "${linea}"`); continue; }
      if (m[1]) ultimaFecha = parseFechaAR(m[1]);
      const monto = -Math.abs(parseMontoAR(m[3]));
      agregar({
        id: `santander:dev:${ultimaFecha}:${normalizarComercio(m[2])}:${monto}`,
        fecha: ultimaFecha, descripcion: m[2], comercio: normalizarComercio(m[2]),
        monto, moneda: m[3].includes("U$S") ? "USD" : "ARS", cuota: null, tipo: "reintegro", referencia: null,
      });
      continue;
    }

    if (seccion === "consumos") {
      const m = linea.match(RE_CONSUMO);
      if (!m) { advertencias.push(`Línea no reconocida en consumos: "${linea}"`); continue; }
      const [, fechaTxt, descripcion, cuotaActual, cuotaTotal, comprobante, montoTxt] = m;
      if (fechaTxt) ultimaFecha = parseFechaAR(fechaTxt);
      const monto = parseMontoAR(montoTxt);
      const cuota = cuotaActual ? { actual: Number(cuotaActual), total: Number(cuotaTotal) } : null;
      agregar({
        // el comprobante se repite en cada cuota: la cuota es parte del id
        id: `santander:${comprobante}:${ultimaFecha}${cuota ? `:${cuota.actual}de${cuota.total}` : ""}`,
        fecha: ultimaFecha, descripcion, comercio: normalizarComercio(descripcion),
        monto, moneda: montoTxt.includes("U$S") ? "USD" : "ARS", cuota,
        tipo: monto < 0 ? "reintegro" : "gasto", referencia: comprobante,
      });
      continue;
    }

    if (seccion === "cargos") {
      const m = linea.match(RE_CARGO);
      if (!m) { advertencias.push(`Línea no reconocida en impuestos: "${linea}"`); continue; }
      if (m[1]) ultimaFecha = parseFechaAR(m[1]);
      // "Impuesto de sellos $" → el "$" final es parte del texto, no del monto
      const descripcion = m[2].replace(/\s+\$$/, "");
      const monto = parseMontoAR(m[3]);
      agregar({
        id: `santander:cargo:${cierre}:${normalizarComercio(descripcion)}:${monto}`,
        fecha: ultimaFecha, descripcion, comercio: normalizarComercio(descripcion),
        monto, moneda: m[3].includes("U$S") ? "USD" : "ARS", cuota: null, tipo: "impuesto", referencia: null,
      });
    }
  }

  // Control 1: los consumos leídos suman lo que dice el subtotal de cada tarjeta.
  // solo los consumos tienen comprobante
  const consumos = movimientos.filter((m) => m.referencia !== null);
  const suma = (moneda: "ARS" | "USD", lista: Movimiento[]) =>
    redondear(lista.filter((m) => m.moneda === moneda).reduce((s, m) => s + m.monto, 0));
  const consumosArs = suma("ARS", consumos);
  const consumosUsd = suma("USD", consumos);
  if (cuadra(consumosArs, subtotales.ars) && cuadra(consumosUsd, subtotales.usd)) {
    controles.push(`Consumos ${pesos(consumosArs)} + U$S ${consumosUsd} cuadran con el subtotal del resumen`);
  } else {
    advertencias.push(
      `Los consumos no cuadran con el subtotal: leí ${pesos(consumosArs)} / U$S ${consumosUsd}, el resumen dice ${pesos(subtotales.ars)} / U$S ${subtotales.usd}`,
    );
  }

  // Control 2: saldo que quedó del resumen anterior + todo lo leído = total a pagar.
  const saldoPrevio = restante ? parseMontoAR(restante[1]) : 0;
  const totalArs = redondear(saldoPrevio + suma("ARS", movimientos));
  if (cuadra(totalArs, resumen.totalAPagarArs)) controles.push(`Total a pagar ${pesos(totalArs)} cuadra`);
  else advertencias.push(`El total a pagar no cuadra: leí ${pesos(totalArs)}, el resumen dice ${pesos(resumen.totalAPagarArs)}`);

  return { fuente: "santander", archivo, movimientos, resumen, controles, advertencias };
}
