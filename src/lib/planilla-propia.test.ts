import { strToU8, zipSync } from "fflate";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { gastoManual } from "./manual";
import { leerPlanillaPropia } from "./planilla-propia";
import { calcularSaldo } from "./saldo";

type F = (string | number | null)[];
/** Un .xlsx mínimo, con los textos compartidos como los guarda Google Sheets. */
function xlsx(filas: F[]): Uint8Array {
  const textos: string[] = [];
  const celda = (v: string | number | null, c: number, f: number) => {
    if (v === null) return "";
    const r = `${"ABCDEFG"[c]}${f}`;
    return typeof v === "number" ? `<c r="${r}" s="1"><v>${v}</v></c>` : `<c r="${r}" t="s"><v>${textos.push(v) - 1}</v></c>`;
  };
  const hoja = filas.map((f, i) => `<row r="${i + 1}">${f.map((v, c) => celda(v, c, i + 1)).join("")}</row>`).join("");
  return zipSync({
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet><sheetData>${hoja}</sheetData></worksheet>`),
    "xl/sharedStrings.xml": strToU8(`<sst>${textos.map((t) => `<si><t>${t.replace(/&/g, "&amp;")}</t></si>`).join("")}</sst>`),
  });
}
const ENCABEZADO: F[] = [["Detalle"], ["día", "mes", "categoría", "descripción", "ingreso", "egreso", "estado"]];
const ejemplo = (extra: F[] = []) => xlsx([...ENCABEZADO,
  [6, 10, null, "haber en mercado pago", 1000, null],
  [6, 10, "Casa", "carnicería & pan", null, 300],
  [null, null, null, "crédito MP - curso (1/3)", null, 50, "pagado"],
  [null, null, null, "crédito MP - curso (2/3)", null, 50, "pendiente"],
  [null, null, null, "crédito MP - curso (3/3)", null, 50, "pendiente"],
  ["U$D 200 guardados"],
  [8, 11, "Personal", "crédito MP - curso (1/3)", null, 50],
  [8, 11, null, "extracción", null, 400],
  [8, 11, null, "efectivo", 400, null],
  [9, 10, "Salidas", "cena", 20, 100], // mes mal escrito; le devolvieron 20
  [10, 11, "Ahorro", "compra dólar", null, 200],
  [10, 11, null, "regalo de Sofi", 30, 30],
  [11, 11, null, "transferencia", 500000, null],
  ...extra]);

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-30T15:00:00Z")); });
afterEach(() => { vi.useRealTimers(); });

describe("planilla debe / haber", () => {
  it("la entiende sin contar nada dos veces", () => {
    const p = leerPlanillaPropia(ejemplo(), "pareja", 2026);
    expect(p.saldo).toBe(1000 - 300 - 50 - 80 - 200 + 500000);
    expect([p.entro, p.salio, p.debe, p.repetidas, p.sinMonto]).toEqual([500000, 630, 100, { cantidad: 1, monto: 50 }, ["U$D 200 guardados"]]);
    expect(p.movimientos.map((m) => [m.fecha, m.descripcion, m.monto, m.tipo, m.categoria])).toEqual([
      ["2026-10-06", "haber en mercado pago", -1000, "transferencia_propia", null],
      ["2026-10-06", "carnicería & pan", 300, "gasto", "Casa"],
      ["2026-11-08", "crédito MP - curso (1/3)", 50, "gasto", "Personal"],
      ["2026-11-08", "extracción", 400, "transferencia_propia", null],
      ["2026-11-08", "efectivo", -400, "transferencia_propia", null],
      ["2026-11-09", "cena", 80, "gasto", "Salidas"],
      ["2026-11-10", "compra dólar", 200, "ahorro", null],
      ["2026-11-11", "transferencia", -500000, "ingreso", null],
    ]);
    expect(p.pendientes).toEqual([{ nombre: "Curso", monto: 50, proxima: 2, total: 3, periodo: "2026-12", compartida: false, categoria: "Personal", veces: 2 }]);
  });

  it("lo que le transfirió el otro no es ingreso, pero sí mueve el saldo de la planilla", async () => {
    const extra: F[] = [[1, 12, null, "Transferencia Agus", 700, null], [1, 12, null, "prestó agus", 50, null], [1, 12, null, "transferencia augusto", 5, null], [1, 12, null, "mercado crédito", 20, null]];
    const p = leerPlanillaPropia(ejemplo(extra), "pareja", 2026);
    expect(p.movimientos.slice(-4).map((m) => [m.tipo, m.categoria])).toEqual([["ingreso", "Devolución"], ["ingreso", "Devolución"], ["ingreso", "Otros ingresos"], ["ingreso", "Préstamo"]]);
    expect(p.saldo).toBe(leerPlanillaPropia(ejemplo(), "pareja", 2026).saldo + 775);
    // la corrección de lo ya cargado marca lo mismo que la lectura
    const { MIGRACIONES } = await import("./db/esquema");
    const { db } = await import("./db");
    const repo = await import("./repositorio");
    await repo.reemplazarPlanillaPropia("pareja", p.movimientos.map((m) => (m.tipo === "ingreso" ? { ...m, categoria: "Otros ingresos" } : m)), []);
    const b = await db();
    for (const s of MIGRACIONES.slice(-2).flatMap((m) => m.sentencias)) await b.query(s);
    const marcados = await b.query<{ descripcion: string }>(`SELECT descripcion FROM movimientos WHERE categoria = 'Devolución' ORDER BY id`);
    expect(marcados.map((m) => m.descripcion)).toEqual(["Transferencia Agus", "prestó agus"]);
    expect((await b.query(`SELECT 1 FROM movimientos WHERE categoria = 'Préstamo'`)).length).toBe(1);
    const { resumirMeses } = await import("./analisis");
    expect(resumirMeses(await repo.movimientosParaAnalisis("pareja"), []).find((m) => m.periodo === "2026-12")!.ingresos).toBe(5);
    await repo.reemplazarPlanillaPropia("pareja", [], []);
  });

  it("avisa si algo no se entiende", () => {
    expect(() => leerPlanillaPropia(xlsx([["hola"]]), "pareja", 2026)).toThrow("No encontré la fila");
    expect(() => leerPlanillaPropia(ejemplo([[1, 12, "Casa", "x", null, "mil"]]), "pareja", 2026)).toThrow("Fila 16");
    expect(() => leerPlanillaPropia(ejemplo([[1, 12, null, "crédito - tele (1/6)", null, 10, "pendiente"]]), "pareja", 2026)).toThrow("Tele");
  });

  it("al guardarla no toca Compartidos ni lo del otro, y se puede volver a subir", async () => {
    const repo = await import("./repositorio");
    const h = await import("./haber");
    await repo.guardarMovimientos([
      { ...gastoManual("pareja", { fecha: "2026-11-06", descripcion: "Súper", monto: 1000, categoria: "Alimentos", compartido: true, pagoYo: true, reparto: "mitad" }), id: "manual:1" },
    ]);
    const saldo = async () => calcularSaldo(await repo.filasDeSaldo()).ars;
    const gasto = async (rol: "yo" | "pareja") => (await repo.movimientosParaAnalisis(rol)).filter((f) => f.tipo === "gasto" && f.periodo === "2026-11").reduce((s, f) => s + (f.montoArs * f.parteMia) / 100, 0);
    expect([await saldo(), await gasto("yo"), await gasto("pareja")]).toEqual([-500, 500, 500]);
    await h.guardarHaber("pareja", { efectivo: 100, mercadopago: 200, credito: 0 });

    const p = leerPlanillaPropia(ejemplo([[1, 12, "Transporte", "uber", null, 10]]), "pareja", 2026);
    await repo.reemplazarPlanillaPropia("pareja", p.movimientos, p.pendientes);
    await repo.borrarMovimiento("pareja", "pp:pareja:16");
    expect(await repo.reemplazarPlanillaPropia("pareja", p.movimientos, p.pendientes)).toBe(p.movimientos.length);
    // Compartidos y el titular, igual; ella ve lo suyo (130) más su mitad de lo compartido (500)
    expect([await saldo(), await gasto("yo"), await gasto("pareja")]).toEqual([-500, 500, 630]);
    // lo de "Casa" ya está en Compartidos: no aparece como personal en ningún lado
    expect(await repo.gastosPersonales("pareja", "2026-10", true)).toEqual([]);
    expect(await repo.periodosDe("pareja", "personal")).toEqual(["2026-12", "2026-11"]);
    expect((await repo.listarMovimientos({}, "pareja")).filter((m) => m.categoria === "Casa")).toEqual([]);
    // la planilla vieja manda hasta su última fecha: lo de la app anterior no se suma otra vez
    const vieja = { ...gastoManual("yo", { fecha: "2026-11-20", descripcion: "Expensas", monto: 400, categoria: "Expensas", compartido: true, pagoYo: true, reparto: "mitad" as const }), id: "planilla:2026:1", fuente: "planilla" as const };
    await repo.guardarMovimientos([vieja]);
    expect([await gasto("yo"), await gasto("pareja")]).toEqual([500, 130 + 200]);
    await repo.borrarMovimiento("yo", "planilla:2026:1");
    expect((await repo.listarMovimientos({}, "yo")).length).toBe(1);
    expect(await repo.aplicarReglaAGuardados({ patron: "carniceria", coincidencia: "contiene", fuente: null, destino: "compartido", categoria: "Alimentos", origen: "aprendida" })).toBe(0);
    // el Haber de hoy no cambia; lo pendiente queda como deuda, una sola vez
    const x = (await h.haberDe("pareja"))!;
    expect([x.efectivo, x.mercadopago, x.credito]).toEqual([100, 200, 100]);
    expect((await repo.mesesDePlanillaPropia("pareja")).map((m) => [m.periodo, m.entro, m.salio, m.saldo])).toEqual([
      ["2026-10", 0, 300, 700], ["2026-11", 500000, 330, 500370], ["2026-12", 0, 10, 500360]]);
    expect(await repo.mesesDePlanillaPropia("yo")).toEqual([]);
  });
});
