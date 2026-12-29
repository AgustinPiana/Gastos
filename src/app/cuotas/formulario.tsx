"use client";

import { Plus, Trash2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { categoriasPara } from "@/lib/categorias";
import { borrarCuotas, cargarCuotas } from "./acciones";

export function CargarCuotas({ meses, otro, titular, abierto }: { meses: [string, string][]; otro: string; titular: boolean; abierto: boolean }) {
  const [res, accion, enviando] = useActionState(cargarCuotas, null);
  const [compartido, setCompartido] = useState(false);
  return (
    <details className="panel group" open={abierto}>
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <Plus className="size-4 text-marca transition group-open:rotate-45" />Cargar una compra en cuotas
      </summary>
      <form action={accion} className="mt-4 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className="etiqueta">Qué compraste</span>
            <input name="nombre" required maxLength={60} placeholder="Zapatillas, heladera…" className="campo" />
          </label>
          <label>
            <span className="etiqueta">Cuánto pagás por mes</span>
            <input name="monto" required inputMode="decimal" autoComplete="off" placeholder="$ 0" className="campo cifra" />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label>
            <span className="etiqueta">Cuotas en total</span>
            <input name="total" required type="number" inputMode="numeric" min={1} max={60} placeholder="6" className="campo cifra" />
          </label>
          <label>
            <span className="etiqueta">Próxima cuota (nº)</span>
            <input name="proxima" required type="number" inputMode="numeric" min={1} max={60} defaultValue={1} className="campo cifra" />
          </label>
          <label className="col-span-2 sm:col-span-1">
            <span className="etiqueta">La pagás en</span>
            <select name="periodo" defaultValue={meses[1][0]} className="campo">
              {meses.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </label>
        </div>
        <label className="block">
          <span className="etiqueta">Categoría</span>
          <select name="categoria" defaultValue="Otros" className="campo">
            {categoriasPara(titular || compartido ? "yo" : "pareja").filter((c) => c !== "Impuestos y comisiones").map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <div className="flex rounded-xl bg-superficie-2 p-1">
          <input type="hidden" name="destino" value={compartido ? "compartido" : "personal"} />
          {([[false, "Es mía"], [true, `A medias con ${otro}`]] as const).map(([v, t]) => (
            <button key={t} type="button" aria-pressed={compartido === v} onClick={() => setCompartido(v)}
              className={`flex-1 rounded-lg px-2 py-2 text-sm font-medium transition ${compartido === v ? "bg-tinta text-papel" : "text-tenue hover:text-tinta"}`}>{t}</button>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-tenue">
          {compartido ? `${otro} va a ver su mitad. ` : `${otro} no la ve. `}
          Cada cuota cuenta sola como gasto en su mes{compartido && ", y la mitad entra en Compartidos"}: no la cargues de nuevo.
          {titular && " Las de Santander y Macro no las cargues: salen solas del resumen."}
          {!titular && " En Haber se agrega entera a lo que debés, y baja cuando anotás que la pagaste."}
        </p>
        <button disabled={enviando} className="btn w-full !py-3">{enviando ? "Guardando…" : "Guardar"}</button>
        {res && <p role="status" className={`rounded-xl px-4 py-3 text-sm ${res.ok ? "bg-compartido/15 text-compartido" : "bg-acento/15 text-acento"}`}>{res.ok ? res.mensaje : res.error}</p>}
      </form>
    </details>
  );
}

export function BorrarCuotas({ id, nombre }: { id: number; nombre: string }) {
  const [seguro, setSeguro] = useState(false);
  const [borrando, empezar] = useTransition();
  return seguro ? (
    <button disabled={borrando} onClick={() => empezar(() => borrarCuotas(id))} onBlur={() => setSeguro(false)}
      className="chip bg-acento/15 py-1 text-acento">{borrando ? "Borrando…" : "¿Borrar las que faltan?"}</button>
  ) : (
    <button onClick={() => setSeguro(true)} aria-label={`Borrar ${nombre}`} className="grid size-8 place-items-center rounded-full text-tenue hover:bg-superficie-2 hover:text-acento">
      <Trash2 className="size-4" />
    </button>
  );
}
