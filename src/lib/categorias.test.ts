import { describe, expect, it } from "vitest";
import { esCategoria, grupoDe, LISTA_CATEGORIAS } from "./categorias";

describe("categorías", () => {
  it("van en orden alfabético, con Otros y Sin categoría al final", () => {
    const sinFinal = LISTA_CATEGORIAS.slice(0, -2);
    expect([...sinFinal].sort((a, b) => a.localeCompare(b, "es"))).toEqual(sinFinal);
    expect(LISTA_CATEGORIAS.slice(-2)).toEqual(["Otros", "Sin categoría"]);
  });

  it("las nuevas existen y las viejas no", () => {
    for (const c of ["Municipal", "Internet", "Seguro incendio", "Delivery", "Deporte", "Oficina - alacena", "Oficina - almuerzos", "Oficina - gastos"]) expect(esCategoria(c)).toBe(true);
    for (const c of ["Seguros", "Internet y teléfono", "Comida afuera y delivery"]) expect(esCategoria(c)).toBe(false);
    expect(grupoDe("Municipal")).toBe("fijos");
  });
});
