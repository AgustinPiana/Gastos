import { cuadra, normalizarComercio, parseFechaAR, parseMontoAR, periodoDe, pesos, redondear } from "../formato";
import type { Movimiento, ResultadoParser, TipoMovimiento } from "../tipos";

/**
 * Parser del "Resumen de cuenta" de Mercado Pago en CSV (account_statement-*.csv).
 *
 * Formato:
 *   INITIAL_BALANCE;CREDITS;DEBITS;FINAL_BALANCE
 *   10.428,13;3.465.060,79;-3.347.607,66;127.881,26
 *   (línea vacía)
 *   RELEASE_DATE;TRANSACTION_TYPE;REFERENCE_ID;TRANSACTION_NET_AMOUNT;PARTIAL_BALANCE
 *   01-11-2026;Transferencia enviada Fulano;186203993889;-10.000,00;428,13
 *
 * Si Mercado Pago cambia el formato, todo lo que hay que tocar está en este archivo.
 */

const ENCABEZADO = "RELEASE_DATE;TRANSACTION_TYPE;REFERENCE_ID;TRANSACTION_NET_AMOUNT;PARTIAL_BALANCE";

export function esMercadoPago(texto: string): boolean {
  return texto.includes(ENCABEZADO);
}

export interface OpcionesMercadoPago {
  /** Nombres de titular tal como aparecen en las transferencias a cuentas propias. */
  titulares: string[];
  /** Nombres de la pareja: las transferencias con ella saldan lo compartido. */
  pareja?: string[];
}

/** Reglas de lectura de TRANSACTION_TYPE, en orden. La primera que coincide gana. */
const PATRONES: { re: RegExp; tipo: TipoMovimiento | "segun_signo" }[] = [
  { re: /^(Dinero reservado|Reserva programada|Dinero retirado)\b/i, tipo: "ahorro" },
  { re: /^(Compra|Venta) de d[oó]lar/i, tipo: "ahorro" },
  { re: /^Devoluci[oó]n de dinero Compra de d[oó]lar/i, tipo: "ahorro" },
  { re: /^Devoluci[oó]n de dinero\b/i, tipo: "reintegro" },
  { re: /^(Rendimientos|Ingreso de dinero)\b/i, tipo: "ingreso" },
  { re: /^Transferencia recibida\b/i, tipo: "ingreso" },
  { re: /^Transferencia enviada\b/i, tipo: "gasto" },
  { re: /^Pago\b/i, tipo: "segun_signo" },
];

/** Lo que se saca del principio para quedarse con el comercio o el destinatario. */
const PREFIJOS =
  /^(Pago con QR|Pago en tienda f[ií]sica|Pago de servicio|Pago|Transferencia enviada|Transferencia recibida|Devoluci[oó]n de dinero|Dinero reservado|Reserva programada|Dinero retirado)\s*/i;

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function parsearMercadoPago(texto: string, archivo: string, opciones: OpcionesMercadoPago): ResultadoParser {
  const lineas = texto.replace(/^﻿/, "").split(/\r?\n/);
  const advertencias: string[] = [];
  const controles: string[] = [];
  const titulares = opciones.titulares.map(sinAcentos);
  const pareja = (opciones.pareja ?? []).map(sinAcentos);

  const iSaldos = lineas.findIndex((l) => l.startsWith("INITIAL_BALANCE"));
  const [saldoInicial, , , saldoFinal] = iSaldos >= 0 ? lineas[iSaldos + 1].split(";").map(parseMontoAR) : [];

  const iEncabezado = lineas.findIndex((l) => l.trim() === ENCABEZADO);
  if (iEncabezado < 0) throw new Error(`${archivo}: no tiene el encabezado del resumen de cuenta de Mercado Pago`);

  const movimientos: Movimiento[] = [];
  // Una compra de dólar MEP y su devolución comparten número de operación: la segunda lleva sufijo.
  const usados = new Map<string, number>();
  let saldoCorrido = saldoInicial;
  let saldosEncadenados = Number.isFinite(saldoInicial);

  for (const [n, linea] of lineas.slice(iEncabezado + 1).entries()) {
    if (!linea.trim()) continue;
    const [fechaTxt, descripcionCruda, referencia, netoTxt, parcialTxt] = linea.split(";");
    const descripcion = (descripcionCruda ?? "").trim();
    const neto = parseMontoAR(netoTxt ?? "");
    if (!fechaTxt || Number.isNaN(neto)) {
      advertencias.push(`Línea ${iEncabezado + n + 2} no reconocida: "${linea}"`);
      continue;
    }
    if (saldosEncadenados) {
      saldoCorrido = redondear(saldoCorrido + neto);
      if (!cuadra(saldoCorrido, parseMontoAR(parcialTxt ?? ""))) saldosEncadenados = false;
    }

    const patron = PATRONES.find((p) => p.re.test(descripcion));
    let tipo: TipoMovimiento;
    if (!patron) {
      tipo = neto < 0 ? "gasto" : "ingreso";
      advertencias.push(`Tipo de movimiento desconocido, revisar: "${descripcion}" (${pesos(neto)})`);
    } else if (patron.tipo === "segun_signo") {
      tipo = neto < 0 ? "gasto" : "reintegro";
    } else {
      tipo = patron.tipo;
    }

    const contraparte = descripcion.replace(PREFIJOS, "");
    if ((tipo === "gasto" || tipo === "ingreso") && /^Transferencia/i.test(descripcion)) {
      if (titulares.some((t) => sinAcentos(contraparte) === t)) tipo = "transferencia_propia";
      else if (pareja.some((t) => sinAcentos(contraparte) === t)) tipo = "pago_pareja";
    }

    const fecha = parseFechaAR(fechaTxt);
    const veces = (usados.get(referencia) ?? 0) + 1;
    usados.set(referencia, veces);
    movimientos.push({
      id: veces === 1 ? `mp:${referencia}` : `mp:${referencia}:${veces}`,
      fuente: "mercadopago",
      fecha,
      periodo: periodoDe(fecha),
      descripcion,
      comercio: normalizarComercio(contraparte || descripcion),
      monto: redondear(-neto),
      moneda: "ARS",
      montoArs: redondear(-neto),
      cuota: null,
      tipo,
      referencia: referencia || null,
      archivo,
    });
  }

  // Controles: el archivo tiene que cerrar contra sus propios saldos.
  if (Number.isFinite(saldoInicial) && Number.isFinite(saldoFinal)) {
    const calculado = redondear(saldoInicial - movimientos.reduce((s, m) => s + m.monto, 0));
    if (cuadra(calculado, saldoFinal)) controles.push(`Saldo final ${pesos(saldoFinal)} cuadra con los ${movimientos.length} movimientos`);
    else advertencias.push(`El saldo final no cuadra: el archivo dice ${pesos(saldoFinal)}, la suma da ${pesos(calculado)}`);
  }
  if (!saldosEncadenados) advertencias.push("Los saldos parciales no encadenan: puede faltar o sobrar algún movimiento");

  return { fuente: "mercadopago", archivo, movimientos, resumen: null, controles, advertencias };
}
