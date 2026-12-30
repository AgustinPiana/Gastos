import { strFromU8, unzipSync } from "fflate";

export type Celda = string | number | null;

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const texto = (xml: string) =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join("")
    .replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (e, hex, dec, n) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : ENTIDADES[n] ?? e));

/** Primera hoja de un .xlsx: cada fila con su número y sus celdas por columna ("A", "B"…). De las fórmulas, el resultado. */
export function leerPrimeraHoja(bytes: Uint8Array): { fila: number; celdas: Record<string, Celda> }[] {
  // un .xlsx es un zip: solo se abren las partes que hacen falta, y de tamaño razonable
  const zip = unzipSync(bytes, { filter: (f) => /^xl\/(sharedStrings\.xml|worksheets\/sheet1\.xml)$/.test(f.name) && f.originalSize < 40_000_000 });
  const hoja = zip["xl/worksheets/sheet1.xml"];
  if (!hoja) throw new Error("El archivo no tiene una hoja que se pueda leer.");
  const compartidos = zip["xl/sharedStrings.xml"]
    ? [...strFromU8(zip["xl/sharedStrings.xml"]).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texto(m[1])) : [];
  return [...strFromU8(hoja).matchAll(/<row\s([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)].map(([, atributos, contenido]) => {
    const celdas: Record<string, Celda> = {};
    for (const [, a, dentro] of (contenido ?? "").matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const columna = a.match(/\br="([A-Z]+)\d+"/)?.[1];
      const tipo = a.match(/\bt="(\w+)"/)?.[1];
      const v = dentro?.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      if (!columna) continue;
      if (tipo === "inlineStr") celdas[columna] = texto(dentro ?? "");
      else if (v === undefined) continue;
      else celdas[columna] = tipo === "s" ? compartidos[Number(v)] ?? null : tipo === "str" ? texto(`<t>${v}</t>`) : tipo === "e" ? null : Number(v);
    }
    return { fila: Number(atributos.match(/\br="(\d+)"/)?.[1]), celdas };
  });
}
