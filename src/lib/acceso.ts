/**
 * Acceso para dos personas, de dos maneras:
 *  - una sola contraseña (APP_PASSWORD): los dos entran con ella y después eligen quién son;
 *  - dos contraseñas (además APP_PASSWORD_PAREJA): cada contraseña ya dice quién es, y no se puede cambiar.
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
/** Una sola contraseña para los dos: después de entrar, cada uno elige quién es. */
export const contraseniaCompartida = () => !process.env.APP_PASSWORD_PAREJA;

/** "elegir": entró con la contraseña compartida pero todavía no dijo quién es. */
export type Estado = Rol | "elegir";
const secreto = () => `${process.env.APP_PASSWORD}\u0000${process.env.APP_PASSWORD_PAREJA ?? ""}`;

export async function tokenDeAcceso(rol: Estado): Promise<string> {
  return `${rol}.${await hmac(secreto(), `linguini-acceso-v2:${rol}`)}`;
}

function igualesEnTiempoConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

/** El estado de una cookie: quién es, "elegir" si falta decirlo, o null si no es válida. */
export async function estadoDeToken(valor: string | undefined): Promise<Estado | null> {
  const estado = valor?.split(".")[0];
  const valido = (estado === "yo" || estado === "pareja" || estado === "elegir")
    && igualesEnTiempoConstante(valor!, await tokenDeAcceso(estado));
  if (!accesoActivado()) {
    // desarrollo: se puede elegir igual; si no, el rol por defecto
    return valido && estado !== "elegir" ? estado : process.env.LINGUINI_ROL_DEV === "pareja" ? "pareja" : "yo";
  }
  if (!valido) return null;
  // con dos contraseñas no hay "elegir"; con una, cualquiera de los dos roles vale
  if (estado === "elegir" && !contraseniaCompartida()) return null;
  return estado;
}

/** El rol de una cookie válida; null si no es válida o si todavía no eligió quién es. */
export async function rolDeToken(valor: string | undefined): Promise<Rol | null> {
  const e = await estadoDeToken(valor);
  return e === "elegir" ? null : e;
}

/** De quién es la contraseña ("elegir" si es la compartida); null si no es de nadie. */
export async function rolDeContrasenia(intento: string): Promise<Estado | null> {
  if (!accesoActivado()) return "elegir";
  // compara HMACs para no filtrar el largo de la contraseña
  const h = await hmac(intento, "x");
  if (igualesEnTiempoConstante(h, await hmac(process.env.APP_PASSWORD!, "x"))) return contraseniaCompartida() ? "elegir" : "yo";
  const p = process.env.APP_PASSWORD_PAREJA;
  if (p && igualesEnTiempoConstante(h, await hmac(p, "x"))) return "pareja";
  return null;
}

export async function estadoActual(): Promise<Estado | null> {
  const { cookies } = await import("next/headers");
  return estadoDeToken((await cookies()).get(COOKIE_ACCESO)?.value);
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
