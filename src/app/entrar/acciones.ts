"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { contraseniaCompartida, COOKIE_ACCESO, estadoActual, rolDeContrasenia, tokenDeAcceso, type Estado } from "@/lib/acceso";

export async function entrar(_: string | null, form: FormData): Promise<string | null> {
  const rol = await rolDeContrasenia(String(form.get("contrasenia") ?? ""));
  if (!rol) return "Contraseña incorrecta";
  await guardarCookie(rol);
  redirect(rol === "elegir" ? "/quien" : "/");
}

async function guardarCookie(estado: Estado) {
  (await cookies()).set(COOKIE_ACCESO, await tokenDeAcceso(estado), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 400, // lo máximo que aceptan los navegadores: como app, que no pida entrar seguido
    path: "/",
  });
}

/** Con la contraseña compartida: elegir (o cambiar) quién está usando la app. */
export async function elegirPersona(rol: "yo" | "pareja"): Promise<void> {
  if (rol !== "yo" && rol !== "pareja") throw new Error("Persona inválida");
  if (!(await estadoActual()) || !contraseniaCompartida()) throw new Error("Sin acceso");
  await guardarCookie(rol);
  redirect("/");
}

export async function salir(): Promise<void> {
  (await cookies()).delete(COOKIE_ACCESO);
  redirect("/entrar");
}
