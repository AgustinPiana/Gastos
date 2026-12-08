"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_ACCESO, rolDeContrasenia, tokenDeAcceso } from "@/lib/acceso";

export async function entrar(_: string | null, form: FormData): Promise<string | null> {
  const rol = await rolDeContrasenia(String(form.get("contrasenia") ?? ""));
  if (!rol) return "Contraseña incorrecta";
  (await cookies()).set(COOKIE_ACCESO, await tokenDeAcceso(rol), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 90,
    path: "/",
  });
  redirect("/");
}

export async function salir(): Promise<void> {
  (await cookies()).delete(COOKIE_ACCESO);
  redirect("/entrar");
}
