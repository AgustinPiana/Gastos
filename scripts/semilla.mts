/**
 * Carga las reglas iniciales: config/reglas-base.json (en el repo) y
 * datos/reglas-personales.json (fuera del repo, tiene nombres de personas).
 * No pisa reglas aprendidas: si el patrón ya existe, lo deja como está.
 *   npm run semilla
 */
import { existsSync, readFileSync } from "node:fs";
import { db } from "../src/lib/db";
import { esCategoria } from "../src/lib/categorias";

const archivos = ["config/reglas-base.json", "datos/reglas-personales.json"].filter((f) => existsSync(f));
const b = await db();
let cargadas = 0;
for (const f of archivos) {
  const reglas = JSON.parse(readFileSync(f, "utf8")) as { patron: string; coincidencia?: string; fuente?: string; destino: string; categoria?: string }[];
  for (const r of reglas) {
    if (r.categoria && !esCategoria(r.categoria)) throw new Error(`${f}: categoría desconocida "${r.categoria}"`);
    const filas = await b.query(
      `INSERT INTO reglas (patron, coincidencia, fuente, destino, categoria, origen)
       VALUES ($1, $2, $3, $4, $5, 'inicial') ON CONFLICT DO NOTHING RETURNING id`,
      [r.patron, r.coincidencia ?? "contiene", r.fuente ?? null, r.destino, r.categoria ?? null],
    );
    cargadas += filas.length;
  }
}
const [{ total }] = await b.query<{ total: number }>(`SELECT count(*)::int AS total FROM reglas`);
console.log(`Reglas nuevas: ${cargadas}. Total en la base: ${total}. (${archivos.join(", ")})`);
process.exit(0);
