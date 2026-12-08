import { describe, expect, it } from "vitest";
import { armarDashboard, periodoPorDefecto, type FilaAnalisis } from "./analisis";

const f = (periodo: string, comercio: string, montoArs: number, extra: Partial<FilaAnalisis> = {}): FilaAnalisis => ({
  fecha: `${periodo}-10`, periodo, fuente: "mercadopago", tipo: "gasto", descripcion: comercio, comercio,
  montoArs, destino: "personal", categoria: "Alimentos", parteMia: 100, ...extra,
});
// un movimiento de cada tarjeta para que el mes figure completo
const tarjetas = (p: string) => [
  f(p, "netflix.com", 20000, { fuente: "macro", destino: "compartido", parteMia: 50, categoria: "Suscripciones" }),
  f(p, "anthropic claud " + p, 30000, { fuente: "santander", categoria: "Suscripciones" }),
];

const datos = [
  ...["2026-08", "2026-09", "2026-10"].flatMap((p) => [...tarjetas(p), f(p, "coto", 100000), f(p, "sube", 40000, { categoria: "Transporte" })]),
  ...tarjetas("2026-11"),
  f("2026-11", "coto", 180000),
  f("2026-11", "sube", 40000, { categoria: "Transporte" }),
  f("2026-11", "cristian", 140000, { destino: "compartido", parteMia: 50, categoria: "Expensas" }),
  f("2026-11", "reserva", 300000, { tipo: "ahorro", destino: null, categoria: null }),
  f("2026-11", "mi cuenta", 99999, { tipo: "transferencia_propia", destino: null, categoria: null }),
  // diciembre: solo una tarjeta → incompleto
  f("2026-12", "netflix.com", 20000, { fuente: "macro", destino: "compartido", parteMia: 50, categoria: "Suscripciones" }),
];

describe("dashboard", () => {
  const d = armarDashboard(datos)!;

  it("por defecto muestra el último mes completo y marca los incompletos", () => {
    expect(d.periodo).toBe("2026-11");
    expect(d.meses.at(-1)).toMatchObject({ periodo: "2026-12", faltan: ["mercadopago", "santander"] });
    expect(periodoPorDefecto(d.meses)).toBe("2026-11");
  });

  it("tu gasto = personal + tu parte de lo compartido; no cuenta ahorro ni transferencias propias", () => {
    // personal 30000 + 180000 + 40000; compartido mío 10000 + 70000
    expect(d.mes).toMatchObject({ personal: 250000, compartidoMio: 80000, compartidoTotal: 160000, tuGasto: 330000, ahorro: 300000 });
    expect(d.total.promedio).toBe(180000);
    expect(d.total.variacion).toBeCloseTo(150000 / 180000);
  });

  it("compara categorías con su promedio y sugiere sobre lo que creció, sin dividir por cero", () => {
    const alimentos = d.categorias.find((c) => c.categoria === "Alimentos")!;
    expect(alimentos).toMatchObject({ total: 180000, promedio: 100000 });
    expect(d.sugerencias.some((s) => s.titulo.startsWith("Alimentos: +80 %"))).toBe(true);
    expect(d.sugerencias.some((s) => s.titulo.startsWith("Expensas"))).toBe(false);
  });

  it("detecta recurrentes, juntando por marca en tarjetas aunque cambie el texto", () => {
    const nombres = d.recurrentes.map((r) => r.comercio);
    expect(nombres).toEqual(expect.arrayContaining(["anthropic", "netflix.com", "sube"]));
    expect(nombres).not.toContain("cristian"); // un solo mes
    expect(d.recurrentes.find((r) => r.comercio === "netflix.com")?.mensual).toBe(10000);
  });

  it("se puede pedir otro mes", () => {
    expect(armarDashboard(datos, "2026-12")!.periodo).toBe("2026-12");
    expect(armarDashboard(datos, "1999-01")!.periodo).toBe("2026-11");
    expect(armarDashboard([])).toBeNull();
  });
});
