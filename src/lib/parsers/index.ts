import { extractText, getDocumentProxy } from "unpdf";
import { convertirDolares } from "../cambio";
import type { ResultadoParser } from "../tipos";
import { esMacro, parsearMacro } from "./macro";
import { esMercadoPago, parsearMercadoPago, type OpcionesMercadoPago } from "./mercadopago";
import { esSantander, parsearSantander } from "./santander";

export interface ArchivoSubido {
  nombre: string;
  bytes: Uint8Array;
}

export type Opciones = OpcionesMercadoPago;

export async function textoDePdf(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

const esPdf = (bytes: Uint8Array) => bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF

/** Detecta la fuente de cada archivo, lo lee y pasa los dólares a pesos. */
export async function procesarArchivos(archivos: ArchivoSubido[], opciones: Opciones): Promise<ResultadoParser[]> {
  const resultados: ResultadoParser[] = [];
  for (const { nombre, bytes } of archivos) {
    resultados.push(await procesarUno(nombre, bytes, opciones));
  }
  convertirDolares(resultados);
  return resultados;
}

async function procesarUno(nombre: string, bytes: Uint8Array, opciones: Opciones): Promise<ResultadoParser> {
  const fallido = (motivo: string, fuente: ResultadoParser["fuente"] = null): ResultadoParser => ({
    fuente, archivo: nombre, movimientos: [], resumen: null, controles: [], advertencias: [motivo],
  });
  try {
    if (esPdf(bytes)) {
      const texto = await textoDePdf(bytes);
      if (esSantander(texto)) return parsearSantander(texto, nombre);
      if (texto.replace(/\s/g, "").length < 50) {
        return fallido(
          "El PDF es una imagen, sin texto (así vienen los resúmenes de Macro). Copiá el texto del resumen desde la web de Macro y subilo como .txt.",
          "macro",
        );
      }
      return fallido("PDF no reconocido: no es un resumen de Santander ni de Macro.");
    }
    const texto = new TextDecoder("utf-8").decode(bytes);
    if (esMercadoPago(texto)) return parsearMercadoPago(texto, nombre, opciones);
    if (esMacro(texto)) return parsearMacro(texto, nombre);
    if (texto.startsWith("SOURCE_ID;PAYMENT_METHOD_TYPE")) {
      return fallido('Es el reporte de liquidaciones de Mercado Pago, que no trae a quién pagaste. Bajá el "Resumen de cuenta".');
    }
    return fallido("Archivo no reconocido.");
  } catch (e) {
    return fallido(`Error leyendo el archivo: ${(e as Error).message}`);
  }
}
