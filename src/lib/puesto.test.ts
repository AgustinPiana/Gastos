import { beforeAll, expect, it } from "vitest";
import { gastoManual } from "./manual";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

it("lo que puso cada uno en compartidos es lo que pagó, entero", async () => {
  const repo = await import("./repositorio");
  const g = (id: string, rol: "yo" | "pareja", monto: number, x: object = {}) => ({
    ...gastoManual(rol, { fecha: "2026-12-10", descripcion: id, monto, categoria: "Casa", compartido: true, pagoYo: true, reparto: "mitad" as const, ...x }), id: `manual:${id}`,
  });
  await repo.guardarMovimientos([g("a", "pareja", 30000), g("b", "yo", 10000), g("c", "yo", 4000, { pagoYo: false }), g("d", "yo", 999, { compartido: false }), g("e", "yo", 500, { fecha: "2026-11-10" })]);
  expect(await repo.puestoEnCompartidos("pareja", "2026-12")).toEqual({ puso: 34000, leTocaba: 22000 });
  expect(await repo.puestoEnCompartidos("yo", "2026-12")).toEqual({ puso: 10000, leTocaba: 22000 });
  // hasta la última fecha de la planilla vieja vale la planilla: lo de la app no se suma otra vez
  await repo.guardarMovimientos([{ ...g("v", "yo", 8000, { fecha: "2026-12-15" }), id: "planilla:2026:1", fuente: "planilla" }]);
  expect(await repo.puestoEnCompartidos("yo", "2026-12")).toEqual({ puso: 8000, leTocaba: 4000 });
});
