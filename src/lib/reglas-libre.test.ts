import { beforeAll, describe, expect, it } from "vitest";
import { gastoManual } from "./manual";
import { clasificar, type Regla } from "./reglas";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

const regla = (r: Partial<Regla>): Regla => ({ id: 1, patron: "x", coincidencia: "contiene", fuente: null, destino: "libre", categoria: null, origen: "aprendida", ...r });
const mov = (comercio: string) => ({ ...gastoManual("yo", { fecha: "2026-12-05", descripcion: comercio, monto: 1000, categoria: "Kiosco", compartido: false, pagoYo: true, reparto: "mitad" }), comercio, fuente: "mercadopago" as const });

describe("reglas que solo ponen la categoría", () => {
  it("clasifican sin marcar para revisar y dejan el gasto personal por defecto", () => {
    expect(clasificar(mov("kiosco pepe"), [regla({ patron: "kiosco pepe", categoria: "Kiosco" })])).toMatchObject({ destino: "personal", categoria: "Kiosco", revisar: false });
  });

  it("aprender la categoría no pisa una regla que ya decía compartido, ni el destino de lo guardado", async () => {
    const repo = await import("./repositorio");
    await repo.guardarReglas([{ patron: "carniceria pamas", coincidencia: "contiene", fuente: null, destino: "compartido", categoria: "Alimentos", origen: "inicial" }]);
    await repo.guardarReglas([{ patron: "carniceria pamas", coincidencia: "contiene", fuente: null, destino: "libre", categoria: "Gatos", origen: "aprendida" }]);
    const r = (await repo.obtenerReglas()).find((x) => x.patron === "carniceria pamas");
    expect(r).toMatchObject({ destino: "compartido", categoria: "Gatos" });

    await repo.guardarMovimientos([{ ...mov("juan rua"), id: "mp:j1", destino: "compartido", parteMia: 50 }, { ...mov("juan rua"), id: "mp:j2", destino: "personal" }]);
    await repo.aplicarReglaAGuardados({ patron: "juan rua", coincidencia: "contiene", fuente: null, destino: "libre", categoria: "Salidas", origen: "aprendida" });
    const filas = await repo.listarMovimientos({ texto: "juan rua" });
    expect(filas.map((f) => [f.id, f.destino, f.categoria]).sort()).toEqual([["mp:j1", "compartido", "Salidas"], ["mp:j2", "personal", "Salidas"]]);
  });
});
