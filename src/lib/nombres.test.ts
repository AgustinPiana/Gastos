import { beforeAll, describe, expect, it } from "vitest";
import { gastoManual } from "./manual";
import { coincide, esIntermediario, nombreDeGasto } from "./nombres";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

describe("nombres de gastos", () => {
  it("reconoce intermediarios de pago", () => {
    expect(esIntermediario("Pago EBANX S.A.")).toBe(true);
    expect(esIntermediario("DLO*SPOTIFY")).toBe(true);
    expect(esIntermediario("Pago Carrefour")).toBe(false);
  });

  it("el nombre propio manda; si no, el comercio del resumen", () => {
    expect(nombreDeGasto({ fuente: "mercadopago", descripcion: "Pago EBANX S.A.", comercio: "ebanx s.a.", nota: null })).toBe("Ebanx S.a.");
    expect(nombreDeGasto({ fuente: "mercadopago", descripcion: "Pago EBANX S.A.", comercio: "ebanx s.a.", nota: "Shein" })).toBe("Shein");
    expect(nombreDeGasto({ fuente: "manual", descripcion: "super chino", comercio: "super chino" })).toBe("super chino");
  });

  it("busca sin acentos en cualquiera de los campos", () => {
    expect(coincide("credito", "Crédito personal")).toBe(true);
    expect(coincide("shein", "Ebanx", null, "SHEIN")).toBe(true);
    expect(coincide("", "lo que sea")).toBe(true);
    expect(coincide("nafta", "Coto")).toBe(false);
  });

  it("renombrar guarda la nota y el resumen agrupa por ese nombre", async () => {
    const repo = await import("./repositorio");
    const m = { ...gastoManual("yo", { fecha: "2026-12-02", descripcion: "Pago EBANX S.A.", monto: 5172, categoria: "Otros", compartido: false, pagoYo: true, reparto: "mitad" }), id: "mp:42", fuente: "mercadopago" as const };
    await repo.guardarMovimientos([m]);
    await repo.actualizarMovimiento("mp:42", { nota: "Shein" });
    expect((await repo.gastosPersonales("yo", "2026-12", false))[0].nota).toBe("Shein");
    expect((await repo.listarMovimientos({ texto: "shein" })).map((f) => f.id)).toEqual(["mp:42"]);
    expect((await repo.movimientosParaAnalisis("yo")).find((f) => f.descripcion === "Pago EBANX S.A.")?.comercio).toBe("shein");
    await repo.actualizarMovimiento("mp:42", { nota: "  " });
    expect((await repo.gastosPersonales("yo", "2026-12", false))[0].nota).toBeNull();
  });
});
