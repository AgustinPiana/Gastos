"use client";

import { useActionState } from "react";
import { entrar } from "./acciones";

export function FormularioEntrar() {
  const [error, accion, enviando] = useActionState(entrar, null);
  return (
    <form action={accion} className="mt-10">
      <label htmlFor="contrasenia" className="text-sm text-tenue">Contraseña</label>
      <input
        id="contrasenia" name="contrasenia" type="password" autoFocus required autoComplete="current-password"
        className="mt-1 block w-full border-b border-linea bg-transparent py-2 text-lg outline-none focus:border-tinta"
      />
      {error && <p className="mt-2 text-sm text-acento">{error}</p>}
      <button disabled={enviando} className="mt-6 text-sm font-medium underline underline-offset-4 disabled:opacity-50">
        {enviando ? "Entrando…" : "Entrar →"}
      </button>
    </form>
  );
}
