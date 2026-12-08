/**
 * Acceso con una contraseña (APP_PASSWORD). Sin APP_PASSWORD (desarrollo local) no se pide nada.
 * La cookie guarda un HMAC de la contraseña, no la contraseña. Funciona en proxy y en el servidor.
 */
export const COOKIE_ACCESO = "linguini_acceso";

async function hmac(clave: string, texto: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(clave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(firma), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const accesoActivado = () => Boolean(process.env.APP_PASSWORD);

export async function tokenDeAcceso(): Promise<string> {
  return hmac(process.env.APP_PASSWORD!, "linguini-acceso-v1");
}

function igualesEnTiempoConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

export async function tokenValido(valor: string | undefined): Promise<boolean> {
  if (!accesoActivado()) return true;
  return Boolean(valor) && igualesEnTiempoConstante(valor!, await tokenDeAcceso());
}

export async function contraseniaCorrecta(intento: string): Promise<boolean> {
  if (!accesoActivado()) return true;
  // compara HMACs para no filtrar el largo de la contraseña
  return igualesEnTiempoConstante(await hmac(intento, "x"), await hmac(process.env.APP_PASSWORD!, "x"));
}

/** Para usar al principio de cada Server Action: se pueden llamar con un POST directo. */
export async function exigirAcceso(): Promise<void> {
  const { cookies } = await import("next/headers");
  if (!(await tokenValido((await cookies()).get(COOKIE_ACCESO)?.value))) throw new Error("Sin acceso");
}
