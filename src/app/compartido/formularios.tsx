"use client";

import { useActionState, useTransition } from "react";
import { importarPlanilla, saldar } from "./acciones";

const campo = "campo";
const etiqueta = "etiqueta";
const boton = "btn";

export function BotonSaldar() {
  const [enviando, empezar] = useTransition();
  return (
    <button
      disabled={enviando}
      onClick={() => {
        if (confirm("¿Registrar que saldaron la cuenta? Queda en cero desde hoy.")) empezar(() => saldar());
      }}
      className={boton}
    >
      {enviando ? "Guardando…" : "Saldamos"}
    </button>
  );
}

export function FormularioPlanilla() {
  const [res, accion, enviando] = useActionState(importarPlanilla, null);
  return (
    <form action={accion} className="grid grid-cols-2 gap-x-3 gap-y-4 text-sm">
      <label className="col-span-2">
        <span className={etiqueta}>Link de la planilla</span>
        <input name="link" required placeholder="https://docs.google.com/spreadsheets/d/…" className={campo} />
      </label>
      <label>
        <span className={etiqueta}>Cómo figurás en «pagó»</span>
        <input name="yo" required placeholder="Tu nombre" className={campo} />
      </label>
      <label>
        <span className={etiqueta}>Año de la planilla</span>
        <input name="anio" type="number" required defaultValue={new Date().getFullYear()} className={campo} />
      </label>
      <label>
        <span className={etiqueta}>Hoja</span>
        <input name="hoja" defaultValue="Gastos compartidos" className={campo} />
      </label>
      <label>
        <span className={etiqueta}>Saldo en dólares (opcional)</span>
        <input name="usd" inputMode="decimal" placeholder="105 a tu favor; −105 en contra" className={`cifra ${campo}`} />
      </label>
      <div className="col-span-2 flex flex-wrap items-center gap-4 pt-1">
        <button disabled={enviando} className={boton}>{enviando ? "Leyendo la planilla…" : "Importar planilla"}</button>
        {res && <span className={`text-xs ${res.ok ? "text-compartido" : "text-acento"}`}>{res.ok ? res.mensaje : res.error}</span>}
      </div>
    </form>
  );
}
