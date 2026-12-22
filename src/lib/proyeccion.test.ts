import { describe, expect, it } from "vitest";
import type { FilaAnalisis } from "./analisis";
import { proyectar } from "./proyeccion";

const f = (periodo: string, montoArs: number, x: Partial<FilaAnalisis> = {}): FilaAnalisis => ({
  fecha: `${periodo}-10`, periodo, fuente: "manual", tipo: "gasto", descripcion: "x", comercio: "x", montoArs,
  destino: "personal", categoria: "Alimentos", parteMia: 100, ...x,
});
const sueldo = (p: string, m: number) => f(p, -m, { tipo: "ingreso", categoria: "Sueldo", destino: null });
const nada = { ingreso: null, gasto: null, aguinaldo: false };
const mes = (periodo: string, tuParte: number) => ({ periodo, total: tuParte * 2, tuParte, cuotas: [] });
const base = { esperadas: [], cuotas: [], ajustes: nada, hoy: "2026-12" };

describe("proyección", () => {
  it("entra − habituales − cuotas, sin contar las cuotas dos veces ni el mes en curso", () => {
    const p = proyectar({ ...base, cuotas: [mes("2027-01", 200)], filas: [
      sueldo("2026-10", 1000), sueldo("2026-11", 1000), sueldo("2026-12", 1500), // diciembre con aguinaldo
      f("2026-10", 300), f("2026-11", 500), f("2026-11", 200, { cuotaTotal: 6 }), f("2026-12", 9999),
    ] });
    expect(p.meses).toHaveLength(6);
    expect(p.meses[0]).toMatchObject({ periodo: "2027-01", ingreso: 1000, habituales: 400, cuotas: 200, queda: 400 });
    expect(p.meses[1].queda).toBe(600);
    expect(p.total).toBe(400 + 5 * 600);
  });

  it("cuenta solo tu parte de lo compartido, y saca los pagos anotados de cuotas cargadas a mano", () => {
    const p = proyectar({ ...base, montosCargados: [250], filas: [f("2026-11", 1000, { destino: "compartido", parteMia: 50 }), f("2026-11", 250)] });
    expect(p.gasto.monto).toBe(500);
  });

  it("sin sueldo no inventa un ahorro; con uno a mano, sí calcula", () => {
    const filas = [f("2026-11", 400), f("2026-11", -5000, { tipo: "ingreso", categoria: null })];
    expect(proyectar({ ...base, filas }).ingreso).toBeNull();
    expect(proyectar({ ...base, filas, ajustes: { ingreso: 1000, gasto: 700, aguinaldo: true } }).meses.map((m) => m.queda)).toEqual([300, 300, 300, 300, 300, 800]);
  });

  it("los demás ingresos van promediados en tres meses y las devoluciones no suman", () => {
    const p = proyectar({ ...base, filas: [sueldo("2026-11", 1000), f("2026-10", -300, { tipo: "ingreso", categoria: "Ventas" }), f("2026-11", -900, { tipo: "ingreso", categoria: "Devolución" })] });
    expect(p.ingreso).toEqual({ sueldo: 1000, otros: 100, aMano: false });
  });

  it("prefiere los meses con todos los resúmenes", () => {
    const p = proyectar({ ...base, esperadas: ["santander", "macro"], filas: [
      f("2026-10", 100, { fuente: "santander" }), f("2026-10", 100, { fuente: "macro" }), f("2026-11", 50, { fuente: "macro" }),
    ] });
    expect(p.gasto).toMatchObject({ monto: 200, meses: ["2026-10"], incompletos: false });
  });
});
