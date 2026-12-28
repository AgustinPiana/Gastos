import { beforeAll, describe, expect, it } from "vitest";
import { gastoManual, plataManual } from "./manual";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

const gasto = (id: string, rol: "yo" | "pareja", compartido: boolean) => ({
  ...gastoManual(rol, { fecha: "2026-12-28", descripcion: id, monto: 1000, categoria: "Salidas", compartido, pagoYo: true, reparto: "mitad" }), id,
});

describe("cambiar la fecha de lo cargado a mano (PGlite en memoria)", () => {
  it("cambia la fecha y el mes, y respeta de quién es", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([
      gasto("manual:mio", "yo", false), gasto("manual:juntos", "yo", true),
      { ...gasto("mp:importado", "yo", false), fuente: "mercadopago" },
      { ...plataManual("yo", { fecha: "2026-12-28", monto: 500, motivo: "prestamo", nota: "", diYo: true }), id: "manual:plata" },
    ]);
    expect(await repo.cambiarFechaManual("yo", "manual:mio", "2026-11-30")).toBe(true);
    expect(await repo.cambiarFechaManual("pareja", "manual:mio", "2026-10-01")).toBe(false);
    expect(await repo.cambiarFechaManual("pareja", "manual:juntos", "2026-12-05")).toBe(true);
    expect(await repo.cambiarFechaManual("pareja", "manual:plata", "2026-12-06")).toBe(true);
    expect(await repo.cambiarFechaManual("yo", "mp:importado", "2026-11-30")).toBe(false);

    const m = Object.fromEntries((await repo.listarMovimientos({}, "yo")).map((x) => [x.id, `${x.fecha} ${x.periodo}`]));
    expect(m).toEqual({
      "manual:mio": "2026-11-30 2026-11", "manual:juntos": "2026-12-05 2026-12", "mp:importado": "2026-12-28 2026-12", "manual:plata": "2026-12-06 2026-12",
    });
    expect((await repo.gastosPersonales("yo", "2026-11", false)).map((x) => x.id)).toEqual(["manual:mio"]);
  });
});
