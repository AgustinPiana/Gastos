"use client";

import { ArrowLeftRight, Trash2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { MEDIOS, PASES, type Medio, type Pase } from "@/lib/medios";
import { borrar } from "../cargar/acciones";
import { decirCuantoTengo, elegirMedio, moverPlata, type Resultado } from "./acciones";

const plata = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
const texto = (n: number | undefined) => (n === undefined ? "" : n.toLocaleString("es-AR", { maximumFractionDigits: 2 }));

function Aviso({ res }: { res: Resultado }) {
  return res && <p role="status" className={`rounded-xl px-4 py-3 text-sm ${res.ok ? "bg-compartido/15 text-compartido" : "bg-acento/15 text-acento"}`}>{res.ok ? res.mensaje : res.error}</p>;
}

/** Cuánto tiene y cuánto debe: para empezar y para corregir. */
export function CuantoTengo({ actual, cuotas }: { actual?: { efectivo: number; mercadopago: number; credito: number }; cuotas: number }) {
  const [res, accion, enviando] = useActionState(decirCuantoTengo, null);
  return (
    <form action={accion} key={JSON.stringify(actual ?? null)} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label>
          <span className="etiqueta">Efectivo</span>
          <input name="efectivo" required inputMode="decimal" autoComplete="off" defaultValue={texto(actual?.efectivo)} placeholder="$ 0" className="campo cifra" />
        </label>
        <label>
          <span className="etiqueta">Mercado Pago</span>
          <input name="mercadopago" required inputMode="decimal" autoComplete="off" defaultValue={texto(actual?.mercadopago)} placeholder="$ 0" className="campo cifra" />
        </label>
        <label>
          <span className="etiqueta">Debo de crédito</span>
          <input name="credito" inputMode="decimal" autoComplete="off" defaultValue={texto(actual?.credito ?? (cuotas || undefined))} placeholder="$ 0" className="campo cifra" />
        </label>
      </div>
      <p className="text-xs leading-relaxed text-tenue">
        En crédito poné todo lo que te falta pagar{cuotas > 0 && <>, incluidos los {plata(cuotas)} que ya cargaste en Cuotas</>}.
        {" "}Si después vas a cargar una compra en Cuotas, no la sumes acá: se agrega sola.
      </p>
      <button disabled={enviando} className="btn w-full !py-3">{enviando ? "Guardando…" : actual ? "Corregir" : "Empezar"}</button>
      <Aviso res={res} />
    </form>
  );
}

export function MoverPlata({ hoy }: { hoy: string }) {
  const [res, accion, enviando] = useActionState(moverPlata, null);
  const [pase, setPase] = useState<Pase>("saque");
  return (
    <details className="panel group">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <ArrowLeftRight className="size-4 text-marca" />Saqué efectivo o pagué el crédito
      </summary>
      <form action={accion} className="mt-4 space-y-4">
        <input type="hidden" name="pase" value={pase} />
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(PASES) as Pase[]).map((p) => (
            <button key={p} type="button" aria-pressed={pase === p} onClick={() => setPase(p)}
              className={`rounded-xl px-4 py-3 text-left text-sm font-medium transition ${pase === p ? "bg-tinta text-papel" : "bg-superficie-2 hover:bg-linea"}`}>
              {PASES[p].texto}
              <span className={`block text-xs font-normal ${pase === p ? "text-papel/70" : "text-tenue"}`}>{PASES[p].detalle}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="etiqueta">Monto</span>
            <input name="monto" required inputMode="decimal" autoComplete="off" placeholder="$ 0" className="campo cifra" />
          </label>
          <label>
            <span className="etiqueta">Fecha</span>
            <input name="fecha" type="date" required defaultValue={hoy} max={hoy} className="campo" />
          </label>
        </div>
        <p className="text-xs text-tenue">No suma como gasto: es plata que cambia de lugar.</p>
        <button disabled={enviando} className="btn w-full !py-3">{enviando ? "Guardando…" : "Anotar"}</button>
        <Aviso res={res} />
      </form>
    </details>
  );
}

export interface FilaHaber {
  id: string;
  fecha: string;
  nombre: string;
  monto: number;
  medio: Medio | null;
  medioA: Medio | null;
  editable: boolean;
  conCredito: boolean;
}

export function FilaDeHaber({ f }: { f: FilaHaber }) {
  const [guardando, empezar] = useTransition();
  const [error, setError] = useState(false);
  const [quitada, setQuitada] = useState(false);
  if (quitada) return null;
  const opciones = (Object.keys(MEDIOS) as Medio[]).filter((m) => m !== "credito" || f.conCredito);
  const elegir = (m: string) => empezar(async () => {
    setError(false);
    try { await elegirMedio(f.id, m); } catch { setError(true); }
  });
  return (
    <li className={`fila-tabla flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-sm ${guardando ? "opacity-50" : ""}`}>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{f.nombre}</span>
        <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-tenue">
          <span className="cifra">{f.fecha}</span>
          {f.medioA ? <span>· {MEDIOS[f.medio!]} → {MEDIOS[f.medioA]}</span>
            : f.medio && f.editable ? (
              <select aria-label="Con qué" value={f.medio} disabled={guardando} onChange={(e) => elegir(e.target.value)} className="sel -my-1 !px-1 text-xs text-tenue">
                {opciones.map((m) => <option key={m} value={m}>{MEDIOS[m]}</option>)}
              </select>
            ) : f.medio && <span>· {MEDIOS[f.medio]}</span>}
        </span>
        {error && <span className="block text-xs text-acento">No se pudo guardar.</span>}
      </span>
      <span className={`cifra font-medium ${f.medioA ? "text-tenue" : f.monto > 0 ? "text-compartido" : ""}`}>{f.medioA ? plata(-f.monto) : `${f.monto > 0 ? "+" : "−"}${plata(Math.abs(f.monto))}`}</span>
      {f.medioA && (
        <button aria-label="Borrar" title="Borrar"
          onClick={() => { if (confirm(`¿Borrar «${f.nombre}»? Lo podés recuperar desde Movimientos.`)) { setQuitada(true); empezar(() => borrar(f.id)); } }}
          className="grid size-8 shrink-0 place-items-center rounded-full text-tenue hover:bg-acento/15 hover:text-acento">
          <Trash2 className="size-4" />
        </button>
      )}
      {!f.medio && (
        <span className="flex w-full flex-wrap gap-2">
          {opciones.map((m) => <button key={m} disabled={guardando} onClick={() => elegir(m)} className="btn-sec !px-3 !py-1.5">{MEDIOS[m]}</button>)}
        </span>
      )}
    </li>
  );
}
