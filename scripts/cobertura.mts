/** Cuántos gastos de muestras/ clasifican solos con las reglas de la base.  npm run cobertura */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pesos } from "../src/lib/formato";
import { procesarArchivos } from "../src/lib/parsers";
import { clasificar } from "../src/lib/reglas";
import { obtenerReglas } from "../src/lib/repositorio";
import { TIPOS_QUE_SON_GASTO } from "../src/lib/tipos";

const lista = (v?: string) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const archivos = readdirSync("muestras", { recursive: true, encoding: "utf8" }).map((f) => join("muestras", f)).filter((f) => statSync(f).isFile());
const res = await procesarArchivos(archivos.map((f) => ({ nombre: f, bytes: new Uint8Array(readFileSync(f)) })), {
  titulares: lista(process.env.LINGUINI_TITULARES), pareja: lista(process.env.LINGUINI_PAREJA),
});
const reglas = await obtenerReglas();
const gastos = res.flatMap((r) => r.movimientos).filter((m) => TIPOS_QUE_SON_GASTO.includes(m.tipo));
const c = gastos.map((m) => ({ m, c: clasificar(m, reglas) }));
const sin = c.filter((x) => x.c.revisar);
console.log(`${gastos.length} gastos; ${gastos.length - sin.length} clasificados solos; ${sin.length} para revisar\n`);
const porComercio = new Map<string, { n: number; total: number }>();
for (const { m } of sin) {
  const k = m.comercio; const v = porComercio.get(k) ?? { n: 0, total: 0 };
  porComercio.set(k, { n: v.n + 1, total: v.total + (m.montoArs ?? 0) });
}
[...porComercio].sort((a, b) => b[1].total - a[1].total).forEach(([k, v]) => console.log(`${String(v.n).padStart(3)}  ${pesos(v.total).padStart(15)}  ${k}`));
process.exit(0);
