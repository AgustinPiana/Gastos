/**
 * Carga muestras/ en la base LOCAL aceptando la clasificación propuesta, para desarrollar
 * el dashboard con datos reales. No toca Neon (se niega si hay DATABASE_URL).
 *   npm run importar-muestras
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { opcionesDeLectura } from "../src/lib/config";
import { procesarArchivos } from "../src/lib/parsers";
import { clasificar } from "../src/lib/reglas";
import { guardarMovimientos, obtenerReglas } from "../src/lib/repositorio";
import { TIPOS_QUE_SON_GASTO } from "../src/lib/tipos";

if (process.env.DATABASE_URL) throw new Error("Este script es solo para la base local");
const archivos = readdirSync("muestras", { recursive: true, encoding: "utf8" }).map((f) => join("muestras", f)).filter((f) => statSync(f).isFile());
const res = await procesarArchivos(archivos.map((f) => ({ nombre: f, bytes: new Uint8Array(readFileSync(f)) })), opcionesDeLectura());
const reglas = await obtenerReglas();
const vistos = new Set<string>();
const movs = res.flatMap((r) => r.movimientos).filter((m) => !vistos.has(m.id) && vistos.add(m.id)).map((m) => {
  const c = TIPOS_QUE_SON_GASTO.includes(m.tipo) ? clasificar(m, reglas) : null;
  return { ...m, destino: c?.destino ?? null, categoria: c?.categoria ?? null, pagadoPor: "yo" as const, parteMia: c?.destino === "compartido" ? 50 : 100 };
});
console.log(await guardarMovimientos(movs));
process.exit(0);
