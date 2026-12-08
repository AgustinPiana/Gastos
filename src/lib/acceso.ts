/**
 * Acceso para dos personas: el titular (APP_PASSWORD) y su pareja (APP_PASSWORD_PAREJA).
 * Sin APP_PASSWORD (desarrollo local) no se pide nada y entrás como titular
 * (o como pareja con LINGUINI_ROL_DEV=pareja, para probar su vista).
 * La cookie guarda el rol y un HMAC firmado con las contraseñas, nunca la contraseña.
 * Funciona en proxy y en el servidor.
 */
export const COOKIE_ACCESO = "linguini_acceso";

/** "yo" es el titular (el dueño de los resúmenes importados); "pareja" es la otra persona. */
export type Rol = "yo" | "pareja";

async function hmac(clave: string, texto: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(clave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(firma), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const accesoActivado = () => Boolean(process.env.APP_PASSWORD);
const secreto = () => `${process.env.APP_PASSWORD}\u0000${process.env.APP_PASSWORD_PAREJA ?? ""}`;

export async function tokenDeAcceso(rol: Rol): Promise<string> {
  return `${rol}.${await hmac(secreto(), `linguini-acceso-v2:${rol}`)}`;
}

function igualesEnTiempoConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

/** El rol de una cookie válida; null si no es válida. */
export async function rolDeToken(valor: string | undefined): Promise<Rol | null> {
  if (!accesoActivado()) return process.env.LINGUINI_ROL_DEV === "pareja" ? "pareja" : "yo";
  const rol = valor?.split(".")[0];
  if (rol !== "yo" && rol !== "pareja") return null;
  if (rol === "pareja" && !process.env.APP_PASSWORD_PAREJA) return null;
  return igualesEnTiempoConstante(valor!, await tokenDeAcceso(rol)) ? rol : null;
}

/** De quién es la contraseña; null si no es de nadie. */
export async function rolDeContrasenia(intento: string): Promise<Rol | null> {
  if (!accesoActivado()) return "yo";
  // compara HMACs para no filtrar el largo de la contraseña
  const h = await hmac(intento, "x");
  if (igualesEnTiempoConstante(h, await hmac(process.env.APP_PASSWORD!, "x"))) return "yo";
  const p = process.env.APP_PASSWORD_PAREJA;
  if (p && igualesEnTiempoConstante(h, await hmac(p, "x"))) return "pareja";
  return null;
}

/** Quién está usando la app (Server Components y Server Actions). */
export async function rolActual(): Promise<Rol | null> {
  const { cookies } = await import("next/headers");
  return rolDeToken((await cookies()).get(COOKIE_ACCESO)?.value);
}

/** Para usar al principio de cada Server Action: se pueden llamar con un POST directo. */
export async function exigirAcceso(): Promise<Rol> {
  const rol = await rolActual();
  if (!rol) throw new Error("Sin acceso");
  return rol;
}

/** Importar, reglas y la lista completa de movimientos son solo del titular. */
export async function exigirTitular(): Promise<void> {
  if ((await exigirAcceso()) !== "yo") throw new Error("Sin acceso");
}

/** Rutas que la pareja no ve: tienen datos de las cuentas del titular. */
export const SOLO_TITULAR = ["/importar", "/reglas", "/movimientos"];
