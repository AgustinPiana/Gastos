import { describe, expect, it } from "vitest";
import { mezclar } from "./filas-que-quedan";

const f = (...ids: string[]) => ids.map((id) => ({ id }));
const ids = (l: { id: string }[]) => l.map((x) => x.id).join(",");

describe("mezclar", () => {
  it("un gasto nuevo entra en su lugar, no al final", () => {
    expect(ids(mezclar(f("b", "c", "d"), f("a", "b", "c", "d")))).toBe("a,b,c,d");
  });
  it("una fila que deja de coincidir con el filtro se queda donde estaba", () => {
    expect(ids(mezclar(f("a", "b", "c"), f("a", "c")))).toBe("a,b,c");
    expect(ids(mezclar(f("a", "b", "c"), f("b", "c")))).toBe("a,b,c");
  });
  it("las dos cosas a la vez", () => {
    expect(ids(mezclar(f("a", "b", "c"), f("n", "a", "c")))).toBe("n,a,b,c");
  });
});
