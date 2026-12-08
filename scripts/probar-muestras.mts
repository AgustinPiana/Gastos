/**
 * Corre los parsers contra los archivos reales de muestras/ (que no están en el repo)
 * y muestra la tabla normalizada con los controles de cada archivo.
 *   npm run muestras
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pesos } from "../src/lib/formato";
import { procesarArchivos } from "../src/lib/parsers";
import { TIPOS_QUE_SON_GASTO } from "../src/lib/tipos";

const carpeta = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "muestras";
const archivos = readdirSync(carpeta, { recursive: true, encoding: "utf8" })
  .map((f) => join(carpeta, f))
  .filter((f) => statSync(f).isFile());

const titulares = (process.env.LINGUINI_TITULARES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
if (!titulares.length) console.warn("Ojo: falta LINGUINI_TITULARES en .env.local; las transferencias propias no se van a detectar.\n");

const resultados = await procesarArchivos(
  archivos.map((f) => ({ nombre: f, bytes: new Uint8Array(readFileSync(f)) })),
  { titulares, pareja: (process.env.LINGUINI_PAREJA ?? "").split(",").map((s) => s.trim()).filter(Boolean) },
);

for (const r of resultados) {
  console.log(`\n=== ${r.archivo}  [${r.fuente ?? "?"}] ${r.movimientos.length} movimientos`);
  r.controles.forEach((c) => console.log(`  ✓ ${c}`));
  r.advertencias.forEach((a) => console.log(`  ! ${a}`));
}

const todos = resultados.flatMap((r) => r.movimientos);
const verTodo = process.argv.includes("--todo");
console.log(`\n=== Tabla normalizada (${verTodo ? "todo" : "solo lo que cuenta como gasto; --todo para ver el resto"})`);
for (const m of todos.filter((m) => verTodo || TIPOS_QUE_SON_GASTO.includes(m.tipo)).sort((a, b) => a.fecha.localeCompare(b.fecha))) {
  const usd = m.moneda === "USD" ? ` (U$S ${m.monto}${m.cambio?.estimado ? ", TC estimado" : ""})` : "";
  const cuota = m.cuota ? ` ${m.cuota.actual}/${m.cuota.total}` : "";
  console.log(
    [m.periodo, m.fecha, m.fuente.padEnd(11), m.tipo.padEnd(20), (m.montoArs === null ? "?" : pesos(m.montoArs)).padStart(15), `${m.comercio}${cuota}${usd}`].join("  "),
  );
}

console.log("\n=== Totales que cuentan como gasto, por mes y fuente");
const totales = new Map<string, number>();
for (const m of todos.filter((m) => TIPOS_QUE_SON_GASTO.includes(m.tipo))) {
  const k = `${m.periodo} ${m.fuente}`;
  totales.set(k, (totales.get(k) ?? 0) + (m.montoArs ?? 0));
}
[...totales].sort().forEach(([k, v]) => console.log(`  ${k.padEnd(25)} ${pesos(v)}`));
