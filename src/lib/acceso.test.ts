import { afterEach, describe, expect, it } from "vitest";
import { estadoDeToken, rolDeContrasenia, rolDeToken, tokenDeAcceso } from "./acceso";

afterEach(() => {
  delete process.env.APP_PASSWORD;
  delete process.env.APP_PASSWORD_PAREJA;
});

describe("una contraseña para los dos", () => {
  it("entra en 'elegir' y después vale cualquiera de los dos", async () => {
    process.env.APP_PASSWORD = "fideos";
    expect(await rolDeContrasenia("fideos")).toBe("elegir");
    expect(await rolDeContrasenia("otra")).toBeNull();
    const elegir = await tokenDeAcceso("elegir");
    expect(await estadoDeToken(elegir)).toBe("elegir");
    expect(await rolDeToken(elegir)).toBeNull(); // todavía no puede usar la app
    expect(await rolDeToken(await tokenDeAcceso("pareja"))).toBe("pareja");
    expect(await rolDeToken(await tokenDeAcceso("yo"))).toBe("yo");
    expect(await estadoDeToken("yo.firma-falsa")).toBeNull();
  });
});

describe("dos contraseñas", () => {
  it("cada contraseña es una persona y no hay 'elegir'", async () => {
    process.env.APP_PASSWORD = "fideos";
    const elegirViejo = await tokenDeAcceso("elegir");
    process.env.APP_PASSWORD_PAREJA = "ravioles";
    expect(await rolDeContrasenia("fideos")).toBe("yo");
    expect(await rolDeContrasenia("ravioles")).toBe("pareja");
    expect(await estadoDeToken(await tokenDeAcceso("elegir"))).toBeNull();
    // al agregar la segunda contraseña, las cookies anteriores dejan de valer
    expect(await estadoDeToken(elegirViejo)).toBeNull();
  });
});
