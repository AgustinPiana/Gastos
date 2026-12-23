import { beforeAll, describe, expect, it } from "vitest";
import { gastoManual } from "./manual";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

const gasto = (id: string, rol: "yo" | "pareja", compartido: boolean) => ({
  ...gastoManual(rol, { fecha: "2026-12-10", descripcion: id, monto: 30000, categoria: "Salidas", compartido, pagoYo: true, reparto: "mitad" }),
  id, fuente: "mercadopago" as const,
});

describe("borrar y recuperar (PGlite en memoria)", () => {
  it("cada uno borra lo suyo y lo compartido, nunca lo personal del otro", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([gasto("mp:mio", "yo", false), gasto("p:mp:suyo", "pareja", false), gasto("mp:juntos", "yo", true)]);
    expect(await repo.borrarMovimiento("pareja", "mp:mio")).toBe(false);
    expect(await repo.borrarMovimiento("yo", "p:mp:suyo")).toBe(false);
    expect(await repo.borrarMovimiento("pareja", "p:mp:suyo")).toBe(true);
    expect(await repo.borrarMovimiento("pareja", "mp:juntos")).toBe(true);
    // la papelera tampoco muestra ni deja recuperar lo personal del otro
    expect((await repo.listarBorrados("yo")).map((x) => x.id)).toEqual(["mp:juntos"]);
    expect((await repo.listarBorrados("pareja")).map((x) => x.id).sort()).toEqual(["mp:juntos", "p:mp:suyo"]);
    expect(await repo.recuperarBorrado("yo", "p:mp:suyo")).toBe(false);
  });

  it("no vuelve a entrar al subir el mismo resumen, y se recupera igual que estaba, con las deudas", async () => {
    const repo = await import("./repositorio");
    const { guardarDeudas, deudasPendientes } = await import("./deudas");
    const ver = async () => (await repo.listarMovimientos({}, "yo")).find((m) => m.id === "mp:mio");
    await repo.actualizarMovimiento("mp:mio", { nota: "Cena" });
    await guardarDeudas("yo", "mp:mio", [{ quien: "Sofi", monto: 10000 }]);
    const antes = await ver();
    expect(antes).toBeDefined();

    expect(await repo.borrarMovimiento("yo", "mp:mio")).toBe(true);
    expect(await ver()).toBeUndefined();
    expect(await deudasPendientes("yo")).toEqual([]);
    expect(await repo.guardarMovimientos([gasto("mp:mio", "yo", false)])).toEqual({ nuevos: 0, repetidos: 1 });

    expect(await repo.recuperarBorrado("yo", "mp:mio")).toBe(true);
    expect(await ver()).toEqual(antes);
    expect(await deudasPendientes("yo")).toMatchObject([{ quien: "Sofi", monto: 10000 }]);
    expect((await repo.listarBorrados("yo")).some((x) => x.id === "mp:mio")).toBe(false);
  });
});
