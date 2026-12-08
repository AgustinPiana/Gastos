import { armarDashboard } from "../src/lib/analisis";
import { movimientosParaAnalisis } from "../src/lib/repositorio";
const d = armarDashboard(await movimientosParaAnalisis(), process.argv[2]);
if (!d) { console.log("sin datos"); process.exit(0); }
const p = (n: number | null) => (n === null ? "—" : Math.round(n).toLocaleString("es-AR"));
console.log("meses:", d.meses.map((m) => `${m.periodo} tu=${p(m.tuGasto)} pers=${p(m.personal)} comp=${p(m.compartidoTotal)} ahorro=${p(m.ahorro)} faltan=${m.faltan.join("/") || "-"}`).join("\n       "));
console.log("\nperiodo", d.periodo, "total", p(d.total.actual), "prom", p(d.total.promedio));
console.log("grupos", Object.entries(d.grupos).map(([g, c]) => `${g}=${p(c.actual)} (prom ${p(c.promedio)})`).join("  "));
console.log("\ncategorías:"); d.categorias.forEach((c) => console.log(`  ${c.categoria.padEnd(26)} ${p(c.total).padStart(10)}  prom ${p(c.promedio)}`));
console.log("\ncomercios:"); d.comercios.forEach((c) => console.log(`  ${c.descripcion.padEnd(30)} ${p(c.total).padStart(10)} x${c.veces}`));
console.log("\nrecurrentes:"); d.recurrentes.forEach((r) => console.log(`  ${r.descripcion.padEnd(30)} ${p(r.mensual).padStart(10)}/mes  ${r.meses} meses  ${r.categoria}`));
console.log("\nsugerencias:"); d.sugerencias.forEach((s) => console.log(`  - ${s.titulo}\n    ${s.detalle}`));
process.exit(0);
