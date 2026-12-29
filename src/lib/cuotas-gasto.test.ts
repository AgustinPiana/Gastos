import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { calcularSaldo } from "./saldo";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});
const hoy = (d: string) => vi.setSystemTime(new Date(`${d}T15:00:00Z`));
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); });

it("cada cuota cargada cuenta como gasto en su mes, sin tocar dos veces la deuda", async () => {
  const repo = await import("./repositorio");
  const h = await import("./haber");
  const gastos = async (mes: string) => (await repo.gastosPersonales("pareja", mes, true)).map((g) => [g.descripcion, g.monto, g.categoria]);
  const saldo = async () => calcularSaldo(await repo.filasDeSaldo()).ars;
  const debe = async () => (await h.haberDe("pareja"))!.credito;

  hoy("2026-12-30");
  await repo.guardarCuotaCargada("pareja", { nombre: "Vieja", monto: 100, proxima: 1, total: 2, periodo: "2026-12", compartida: false, categoria: "Otros" });
  expect(await gastos("2026-12")).toEqual([]); // diciembre no se toca
  hoy("2027-01-05");
  expect(await gastos("2027-01")).toEqual([["Vieja (cuota 2 de 2)", 100, "Otros"]]);
  await h.guardarHaber("pareja", { efectivo: 0, mercadopago: 0, credito: 0 });

  await repo.guardarCuotaCargada("pareja", { nombre: "Heladera", monto: 10000, proxima: 1, total: 6, periodo: "2027-01", compartida: true, categoria: "Casa" });
  await repo.guardarCuotaCargada("pareja", { nombre: "Campera", monto: 5000, proxima: 1, total: 3, periodo: "2027-02", compartida: false });
  expect((await gastos("2027-01")).find((g) => g[0] === "Heladera (cuota 1 de 6)")).toEqual(["Heladera (cuota 1 de 6)", 5000, "Casa"]);
  expect(await saldo()).toBe(-5000); // el titular le debe su mitad
  expect(await debe()).toBe(75000);

  hoy("2027-02-01");
  const feb = await repo.gastosPersonales("pareja", "2027-02", true);
  expect(feb.map((g) => g.monto).sort()).toEqual([5000, 5000]);
  expect(await saldo()).toBe(-10000);
  expect(await debe()).toBe(75000);
  // la categoría corregida se hereda, y una cuota borrada no vuelve
  const campera = feb.find((g) => g.descripcion.startsWith("Campera"))!;
  expect(campera.categoria).toBe("Sin categoría");
  await repo.actualizarMovimiento(campera.id, { categoria: "Ropa" });
  await repo.borrarMovimiento("pareja", feb.find((g) => g.descripcion.startsWith("Heladera"))!.id);
  hoy("2027-03-02");
  expect((await gastos("2027-03")).sort()).toEqual([["Campera (cuota 2 de 3)", 5000, "Ropa"], ["Heladera (cuota 3 de 6)", 5000, "Casa"]]);
  expect((await gastos("2027-02")).length).toBe(1);

  // borrar la compra a mitad de camino: quedan enero y febrero, también como deuda
  const { propias } = await repo.cuotasPara("pareja");
  const id = Number(propias.filas.find((f) => f.nombre === "Heladera")!.referencia);
  expect(await repo.quitarCuotaCargada("yo", id)).toBe(false);
  expect(await repo.quitarCuotaCargada("pareja", id)).toBe(true);
  expect((await gastos("2027-03")).length).toBe(1);
  expect(await debe()).toBe(20000 + 15000);
  hoy("2027-04-02");
  expect(await gastos("2027-04")).toEqual([["Campera (cuota 3 de 3)", 5000, "Ropa"]]);
  hoy("2027-05-02");
  expect(await gastos("2027-05")).toEqual([]);
});
