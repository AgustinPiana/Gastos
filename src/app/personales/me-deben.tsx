"use client";

import { Check, Plus, Undo2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { parteIgual } from "@/lib/ingresos";
import { deshacerCobro, guardarQuienesDeben } from "../ingresos/acciones";

export interface DeudaFila {
  id: number;
  quien: string;
  monto: number;
  cobrada: boolean;
}

const plata = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);

/** Debajo del nombre del gasto: quiénes te deben y si ya te pagaron. */
export function ResumenDeudas({ total, deudas }: { total: number; deudas: DeudaFila[] }) {
  if (!deudas.length) return null;
  return (
    <span className="block text-xs text-tenue">
      pagaste {plata(total)} · te deben{" "}
      {deudas.map((d, i) => (
        <span key={d.id} className={d.cobrada ? "text-compartido" : "text-acento"}>
          {i > 0 && ", "}{d.quien} {plata(d.monto)}{d.cobrada && " ✓"}
        </span>
      ))}
    </span>
  );
}

/** Editor de "me deben": quiénes, cuánto, y partes iguales con un toque. */
export function EditorDeudas({ movimientoId, total, deudas, cerrar }: {
  movimientoId: string; total: number; deudas: DeudaFila[]; cerrar: () => void;
}) {
  const cobradas = deudas.filter((d) => d.cobrada);
  const [filas, setFilas] = useState(() => {
    const pendientes = deudas.filter((d) => !d.cobrada).map((d) => ({ quien: d.quien, monto: String(d.monto) }));
    return pendientes.length || cobradas.length ? pendientes : [{ quien: "", monto: String(parteIgual(total, 1)) }];
  });
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();

  const cambiar = (i: number, c: Partial<(typeof filas)[number]>) => setFilas(filas.map((f, n) => (n === i ? { ...f, ...c } : f)));
  const iguales = (lista = filas) => {
    const parte = String(parteIgual(total, lista.length + cobradas.length));
    setFilas(lista.map((f) => ({ ...f, monto: parte })));
  };
  const leer = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
  const suma = filas.reduce((s, f) => s + (leer(f.monto) || 0), 0) + cobradas.reduce((s, d) => s + d.monto, 0);

  const guardar = () => empezar(async () => {
    setError(null);
    const lista = filas.filter((f) => f.quien.trim() || leer(f.monto)).map((f) => ({ quien: f.quien, monto: leer(f.monto) }));
    const e = await guardarQuienesDeben(movimientoId, lista);
    if (e) setError(e);
    else cerrar();
  });

  return (
    <div className="space-y-3 rounded-2xl bg-superficie-2 p-4">
      <p className="text-sm">
        Pagaste <span className="cifra font-medium">{plata(total)}</span>. ¿Quiénes te deben?
        <span className="block text-xs text-tenue">Tu gasto queda en lo que es tuyo; lo de ellos aparece en Ingresos hasta que te paguen.</span>
      </p>

      {cobradas.map((d) => (
        <div key={d.id} className="flex items-center gap-2 text-sm">
          <Check className="size-4 shrink-0 text-compartido" />
          <span className="flex-1">{d.quien} <span className="text-tenue">ya te pagó</span></span>
          <span className="cifra">{plata(d.monto)}</span>
          <button type="button" title="Todavía no me pagó" aria-label={`Deshacer el pago de ${d.quien}`}
            onClick={() => empezar(() => deshacerCobro(d.id))}
            className="grid size-8 place-items-center rounded-full text-tenue hover:bg-linea hover:text-tinta">
            <Undo2 className="size-4" />
          </button>
        </div>
      ))}

      {filas.map((f, i) => (
        <div key={i} className="flex items-center gap-2">
          <input value={f.quien} onChange={(e) => cambiar(i, { quien: e.target.value })} placeholder="Quién" aria-label="Quién te debe"
            className="campo !mt-0 min-w-0 flex-1 !bg-papel !py-2" maxLength={60} autoFocus={i === 0 && !f.quien} />
          <span className="flex items-center gap-1 text-tenue">$
            <input value={f.monto} onChange={(e) => cambiar(i, { monto: e.target.value })} inputMode="decimal" aria-label="Cuánto"
              className="campo cifra !mt-0 w-28 !bg-papel !py-2 text-right" />
          </span>
          <button type="button" aria-label="Sacar" onClick={() => setFilas(filas.filter((_, n) => n !== i))}
            className="grid size-8 shrink-0 place-items-center rounded-full text-tenue hover:bg-linea hover:text-tinta">
            <X className="size-4" />
          </button>
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" onClick={() => {
          // si venían en partes iguales, se vuelve a repartir; si no, se agrega vacío
          const enIguales = filas.every((x) => x.monto === String(parteIgual(total, filas.length + cobradas.length)));
          if (enIguales) iguales([...filas, { quien: "", monto: "" }]);
          else setFilas([...filas, { quien: "", monto: "" }]);
        }} className="btn-sec !py-1.5">
          <Plus className="size-4" />Alguien más
        </button>
        {filas.length > 0 && <button type="button" onClick={() => iguales()} className="btn-sec !py-1.5">Partes iguales</button>}
        <span className="ml-auto text-xs text-tenue">
          Tu parte: <span className={`cifra font-medium ${suma > total + 0.5 ? "text-acento" : "text-tinta"}`}>{plata(total - suma)}</span>
        </span>
      </div>

      {error && <p className="text-sm text-acento">{error}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={guardando} onClick={guardar} className="btn !py-2">{guardando ? "Guardando…" : "Guardar"}</button>
        <button type="button" onClick={cerrar} className="btn-sec !py-2">Cancelar</button>
      </div>
    </div>
  );
}
