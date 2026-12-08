import { describe, expect, it } from "vitest";
import { filasDePlanilla } from "./planilla";
import { aporte, calcularSaldo, type FilaSaldo } from "./saldo";

const fila = (extra: Partial<FilaSaldo>): FilaSaldo => ({
  id: Math.random().toString(), fecha: "2026-11-10", fuente: "mercadopago", tipo: "gasto", descripcion: "x",
  categoria: "Alimentos", moneda: "ARS", monto: 1000, montoArs: 1000, pagadoPor: "yo", parteMia: 50, ...extra,
});

describe("aporte", () => {
  it("compartido que pagaste vos: te debe su parte", () => expect(aporte(fila({}))).toBe(500));
  it("compartido que pagó ella: le debés tu parte", () => expect(aporte(fila({ pagadoPor: "pareja" }))).toBe(-500));
  it("todo de ella y lo pagaste vos: te debe todo", () => expect(aporte(fila({ parteMia: 0 }))).toBe(1000));
  it("transferencias: con signo; dólares aparte", () => {
    expect(aporte(fila({ tipo: "pago_pareja", montoArs: -3000, monto: -3000 }))).toBe(-3000);
    expect(aporte(fila({ tipo: "pago_pareja", moneda: "USD", monto: 100, montoArs: 0 }))).toBe(0);
  });
});

describe("calcularSaldo", () => {
  it("la planilla es el saldo inicial y lo anterior al corte no se cuenta dos veces", () => {
    const s = calcularSaldo([
      fila({ fuente: "planilla", fecha: "2026-11-15", montoArs: 10000, monto: 10000 }), // +5000
      fila({ fuente: "planilla", fecha: "2026-11-01", tipo: "pago_pareja", moneda: "USD", monto: 105, montoArs: 0 }),
      fila({ fecha: "2026-11-14", montoArs: 99999 }), // ya estaba en la planilla
      fila({ fecha: "2026-11-20", montoArs: 2000, pagadoPor: "pareja" }), // −1000
      fila({ fecha: "2026-11-21", fuente: "manual", tipo: "pago_pareja", montoArs: -4000, monto: -4000 }), // saldamos
    ]);
    expect(s.corte).toBe("2026-11-15");
    expect(s.inicial).toBe(5000);
    expect(s.ars).toBe(0);
    expect(s.usd).toBe(105);
    expect(s.detalle.map((d) => d.fecha)).toEqual(["2026-11-21", "2026-11-20"]);
  });

  it("sin planilla cuenta todo", () => {
    expect(calcularSaldo([fila({}), fila({ fecha: "2020-01-01" })]).ars).toBe(1000);
  });
});

describe("filasDePlanilla", () => {
  const c = (...v: unknown[]) => v.map((x) => (x === null ? null : { v: x }));
  const filas = [
    c(3, 11, "Alimentos", "Verdulería", 10000, "Yo", "Esencial", 0.5, 5000, 0.5, 5000),
    c(null, 2, "Extras para casa", "Sábanas", 6000, "Ella", null, 0.5, 3000, 0.5, 3000),
    c(5, 11, "Transferencias", "Le pasé", 8000, "Yo", null, 1, 8000, 0, 0),
    c(31, 2, "Seguro auto", "", 1000, "Ella", null, 0, 0, 1, 1000), // día imposible
    c(null, null, null, null, 0, null, null, null, null, null, null), // fila vacía con fórmulas
  ];

  it("mapea gastos, transferencias, categorías y fechas", () => {
    const m = filasDePlanilla(filas, { anio: 2026, yo: "yo" });
    expect(m).toHaveLength(4);
    expect(m[0]).toMatchObject({ fecha: "2026-11-03", destino: "compartido", categoria: "Alimentos", pagadoPor: "yo", parteMia: 50, montoArs: 10000 });
    expect(m[1]).toMatchObject({ fecha: "2026-02-01", categoria: "Casa", pagadoPor: "pareja" });
    expect(m[2]).toMatchObject({ tipo: "pago_pareja", montoArs: 8000, destino: null });
    expect(m[3]).toMatchObject({ fecha: "2026-02-28", categoria: "Seguros", descripcion: "Seguro auto", parteMia: 100 });
  });

  it("el saldo sale igual que en la planilla", () => {
    const m = filasDePlanilla(filas, { anio: 2026, yo: "Yo" });
    const s = calcularSaldo(m.map((x) => ({ ...x, montoArs: x.montoArs ?? 0 })));
    // +5000 (verdulería) −3000 (sábanas) +8000 (transferencia) −1000 (seguro, todo mío y pagó ella)
    expect(s.ars).toBe(9000);
  });
});
