"use client";

import { useActionState } from "react";
import { entrar } from "./acciones";

export function FormularioEntrar() {
  const [error, accion, enviando] = useActionState(entrar, null);
  return (
    <form action={accion} className="mt-8">
      <label htmlFor="contrasenia" className="etiqueta">Contraseña</label>
      <input
        id="contrasenia" name="contrasenia" type="password" autoFocus required autoComplete="current-password"
        className="campo !py-2.5 text-base"
      />
      {error && <p className="mt-2 text-sm text-acento">{error}</p>}
      <button disabled={enviando} className="btn mt-6 w-full">
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
