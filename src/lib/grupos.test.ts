import { beforeAll, expect, it } from "vitest";
import { armarDashboard } from "./analisis";
import { ejecutar } from "./agente/herramientas";
import { gastoManual } from "./manual";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

it("una categoría se puede pasar de grupo, para los dos y en todos los cálculos", async () => {
  const repo = await import("./repositorio");
  const { cambiarGrupo, gruposDeCategorias } = await import("./grupos");
  const fecha = new Date().toISOString().slice(0, 10);
  await repo.guardarMovimientos([
    gastoManual("yo", { fecha, descripcion: "x", monto: 100, categoria: "Casa", compartido: true, pagoYo: true, reparto: "mitad" }),
  ]);
  const grupos = async (rol: "yo" | "pareja") => {
    const g = armarDashboard(await repo.movimientosParaAnalisis(rol), fecha.slice(0, 7), [])!.grupos;
    return [g.esenciales.actual, g.gustos.actual];
  };
  expect(await grupos("yo")).toEqual([50, 0]);
  expect(await cambiarGrupo("Casa", "gustos")).toBe(true);
  expect((await gruposDeCategorias()).Casa).toBe("gustos");
  expect([await grupos("yo"), await grupos("pareja")]).toEqual([[0, 50], [0, 50]]);
  const [mes] = (await ejecutar("resumen_por_mes", {}, { filas: await repo.movimientosParaAnalisis("yo"), saldo: async () => ({ pesos: 0, dolares: 0 }), otro: "" })) as { por_grupo: object }[];
  expect(mes.por_grupo).toEqual({ Gustos: 50 });

  // lo que no es una categoría o un grupo no entra, y volver al original no deja rastro
  for (const [c, g] of [["Sin categoría", "fijos"], ["Casa", "sin"], ["Casa", "nada"], ["Inventada", "fijos"]]) expect(await cambiarGrupo(c, g)).toBe(false);
  expect(await cambiarGrupo("Casa", "esenciales")).toBe(true);
  expect(await grupos("yo")).toEqual([50, 0]);
});
