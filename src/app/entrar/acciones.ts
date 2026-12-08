"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_ACCESO, contraseniaCorrecta, tokenDeAcceso } from "@/lib/acceso";

export async function entrar(_: string | null, form: FormData): Promise<string | null> {
  const intento = String(form.get("contrasenia") ?? "");
  if (!(await contraseniaCorrecta(intento))) return "Contraseña incorrecta";
  (await cookies()).set(COOKIE_ACCESO, await tokenDeAcceso(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 90,
    path: "/",
  });
  redirect("/");
}
