import { beforeAll, describe, expect, it } from "vitest";
import { cuotasDeLosDos } from "./cuotas";
import { nuevoManual } from "./manual";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

describe("cuotas de cada uno (PGlite en memoria)", () => {
  it("cada uno ve lo suyo y su parte de lo compartido, nunca lo personal del otro", async () => {
    const repo = await import("./repositorio");
    const tarjeta = (id: string, monto: number, x: object) => nuevoManual("2026-11-10", id, monto, {
      id, fuente: "santander", periodo: "2026-12", referencia: id, cuota: { actual: 1, total: 3 }, destino: "personal", categoria: "Casa", ...x });
    await repo.guardarMovimientos([
      tarjeta("consola", 9000, {}),
      tarjeta("heladera", 10000, { destino: "compartido", parteMia: 60 }),
      tarjeta("viaje", 7000, { destino: "compartido", tipo: "excluido" }),
    ]);
    const cargada = { total: 4, proxima: 3, periodo: "2027-01" };
    await repo.guardarCuotaCargada("pareja", { ...cargada, nombre: "botas", monto: 5000, compartida: false });
    await repo.guardarCuotaCargada("pareja", { ...cargada, nombre: "sillon", monto: 8000, compartida: true });

    const ver = async (rol: "yo" | "pareja") => { const d = await repo.cuotasPara(rol); return { d, c: cuotasDeLosDos(d.propias, d.delOtro, "2026-12") }; };
    const ella = await ver("pareja"), yo = await ver("yo");
    const enero = (c: typeof yo.c) => Object.fromEntries(c.meses[0].cuotas.map((q) => [q.nombre, [q.monto, q.tuParte, q.numero, Boolean(q.deOtro)]]));

    expect(enero(ella.c)).toEqual({ botas: [5000, 5000, 3, false], sillon: [8000, 4000, 3, false], heladera: [4000, 4000, 2, true] });
    expect(enero(yo.c)).toEqual({ consola: [9000, 9000, 2, false], viaje: [7000, 0, 2, false], heladera: [10000, 6000, 2, false], sillon: [4000, 4000, 3, true] });
    expect(yo.c.compras.find((x) => x.nombre === "sillon")).toMatchObject({ resta: 8000, faltan: 2 });
    // ni siquiera llega a leerse de la base
    expect(JSON.stringify(ella.d)).not.toContain("consola");
    expect(JSON.stringify(yo.d)).not.toContain("botas");

    // solo la borra quien la cargó
    const id = Number(ella.d.propias.filas.find((f) => f.nombre === "botas")!.referencia);
    expect(await repo.quitarCuotaCargada("yo", id)).toBe(false);
    expect(await repo.quitarCuotaCargada("pareja", id)).toBe(true);
  });

  it("los ajustes de la proyección son de cada uno", async () => {
    const repo = await import("./repositorio");
    await repo.guardarAjustesDeProyeccion("yo", { ingreso: 100, gasto: null, aguinaldo: true });
    expect(await repo.ajustesDeProyeccion("yo")).toEqual({ ingreso: 100, gasto: null, aguinaldo: true });
    expect((await repo.ajustesDeProyeccion("pareja")).ingreso).toBeNull();
  });
});
