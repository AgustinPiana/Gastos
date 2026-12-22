"use client";

import { useActionState } from "react";
import type { Ajustes } from "@/lib/proyeccion";
import { ajustar } from "./acciones";

const texto = (n: number | null) => (n === null ? "" : n.toLocaleString("es-AR", { maximumFractionDigits: 2 }));

export function FormAjustes({ ajustes, ingreso, gasto }: { ajustes: Ajustes; ingreso: string; gasto: string }) {
  const [res, accion, enviando] = useActionState(ajustar, null);
  return (
    <form action={accion} key={JSON.stringify(ajustes)} className="space-y-4">
      <label className="block">
        <span className="etiqueta">Cuánto te entra por mes</span>
        <input name="ingreso" inputMode="decimal" autoComplete="off" defaultValue={texto(ajustes.ingreso)} placeholder={ingreso} className="campo cifra" />
      </label>
      <label className="block">
        <span className="etiqueta">Cuánto gastás por mes, sin cuotas</span>
        <input name="gasto" inputMode="decimal" autoComplete="off" defaultValue={texto(ajustes.gasto)} placeholder={gasto} className="campo cifra" />
      </label>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" name="aguinaldo" defaultChecked={ajustes.aguinaldo} className="size-4 accent-marca" />
        Sumar aguinaldo en junio y diciembre
      </label>
      <button disabled={enviando} className="btn-sec w-full">{enviando ? "Guardando…" : "Recalcular"}</button>
      {res && !res.ok && <p role="alert" className="text-sm text-acento">{res.error}</p>}
      <p className="text-xs text-tenue">Si lo dejás vacío, lo calcula Linguini.</p>
    </form>
  );
}
