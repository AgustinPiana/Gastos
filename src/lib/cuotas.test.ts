import { describe, expect, it } from "vitest";
import { proximasCuotas, sumarMeses, type FilaCuota } from "./cuotas";

const fila = (extra: Partial<FilaCuota> = {}): FilaCuota => ({
  id: "x", fuente: "santander", periodo: "2026-12", fecha: "2026-11-10", nombre: "Zapatillas", comercio: "zapatillas",
  referencia: "123456", montoArs: 10000, actual: 1, total: 3, tipo: "gasto", destino: "personal", parteMia: 100, ...extra,
});
const DIC = [{ fuente: "santander" as const, periodo: "2026-12" }];

describe("cuotas que se vienen", () => {
  it("suma meses cruzando el año", () => {
    expect(sumarMeses("2026-12", 1)).toBe("2027-01");
    expect(sumarMeses("2026-01", 11)).toBe("2026-12");
    expect(sumarMeses("2026-11", 14)).toBe("2028-01");
  });

  it("proyecta las que faltan a partir de la última cobrada", () => {
    const r = proximasCuotas([
      fila({ id: "a1", periodo: "2026-11", actual: 1, total: 4 }),
      fila({ id: "a2", periodo: "2026-12", actual: 2, total: 4 }),
    ], DIC, "2026-12");
    expect(r.meses.map((m) => [m.periodo, m.total, m.cuotas[0].numero])).toEqual([["2027-01", 10000, 3], ["2027-02", 10000, 4]]);
    expect(r.total).toBe(20000);
    expect(r.compras).toMatchObject([{ id: "a2", faltan: 2, resta: 20000, ultima: "2027-02" }]);
  });

  it("una compra terminada no aparece", () => {
    expect(proximasCuotas([fila({ actual: 3, total: 3 })], DIC, "2026-12").meses).toEqual([]);
  });

  it("si la cuota no vino en un resumen posterior, la compra se canceló", () => {
    expect(proximasCuotas([fila({ periodo: "2026-11", actual: 1, total: 6 })], DIC, "2026-12").total).toBe(0);
  });

  it("no cuenta los meses que ya pasaron aunque falte subir el resumen", () => {
    const r = proximasCuotas([fila({ periodo: "2026-09", actual: 1, total: 6 })], [{ fuente: "santander", periodo: "2026-09" }], "2026-12");
    expect(r.meses.map((m) => m.periodo)).toEqual(["2026-12", "2027-01", "2027-02"]);
  });

  it("separa lo que cobra la tarjeta de lo que te toca", () => {
    const r = proximasCuotas([
      fila({ id: "c", referencia: "1", destino: "compartido", parteMia: 50, total: 2 }),
      fila({ id: "d", referencia: "2", tipo: "excluido", total: 2 }),
    ], DIC, "2026-12");
    expect(r.meses).toMatchObject([{ total: 20000, tuParte: 5000 }]);
  });

  it("rellena los meses vacíos del medio", () => {
    const r = proximasCuotas([
      fila({ id: "a", referencia: "1", total: 2 }),
      fila({ id: "b", referencia: "2", fuente: "macro", periodo: "2027-02", actual: 1, total: 2 }),
    ], [...DIC, { fuente: "macro", periodo: "2027-02" }], "2026-12");
    expect(r.meses.map((m) => m.total)).toEqual([10000, 0, 10000]);
  });
});
