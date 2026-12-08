"use client";

import { useState, useTransition } from "react";
import { LISTA_CATEGORIAS, type Categoria } from "@/lib/categorias";
import type { Regla } from "@/lib/reglas";
import type { ReglaNueva } from "@/lib/repositorio";
import { NOMBRES_FUENTE, type Fuente } from "@/lib/tipos";
import { eliminarRegla, guardarRegla } from "./acciones";

const campo = "border-b border-linea bg-transparent py-1 outline-none focus:border-tinta";
const DESTINOS = { personal: "Personal", compartido: "Compartido", preguntar: "Preguntar cada vez" } as const;
const FUENTES: Fuente[] = ["mercadopago", "santander", "macro"];

const vacia: ReglaNueva = { patron: "", coincidencia: "contiene", fuente: null, destino: "personal", categoria: null, origen: "aprendida" };

/** Una regla en modo edición (o una nueva, con id null). */
function Formulario({ id, inicial, alTerminar }: { id: number | null; inicial: ReglaNueva; alTerminar: () => void }) {
  const [r, setR] = useState(inicial);
  const [aplicar, setAplicar] = useState(true);
  const [guardando, empezar] = useTransition();
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  const guardar = () =>
    empezar(async () => {
      try {
        const { aplicadaA } = await guardarRegla(id, r, aplicar);
        setMensaje({ ok: true, texto: aplicar ? `Guardada. Corregí ${aplicadaA} gasto${aplicadaA === 1 ? "" : "s"} ya cargado${aplicadaA === 1 ? "" : "s"}.` : "Guardada." });
        if (id === null) setR(vacia);
        else alTerminar();
      } catch (e) {
        setMensaje({ ok: false, texto: e instanceof Error ? e.message : "No se pudo guardar." });
      }
    });

  return (
    <div className="flex flex-wrap items-end gap-x-5 gap-y-3 text-sm">
      <label className="min-w-40 flex-1">
        <span className="block text-xs text-tenue">Si el comercio</span>
        <span className="flex items-baseline gap-2">
          <select aria-label="Coincidencia" value={r.coincidencia} onChange={(e) => setR({ ...r, coincidencia: e.target.value as ReglaNueva["coincidencia"] })} className={campo}>
            <option value="contiene">contiene</option>
            <option value="exacto">es exactamente</option>
          </select>
          <input
            aria-label="Texto" value={r.patron} autoFocus={id !== null} placeholder="ej.: farmacity"
            onChange={(e) => setR({ ...r, patron: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && guardar()}
            className={`min-w-0 flex-1 ${campo}`}
          />
        </span>
      </label>
      <label>
        <span className="block text-xs text-tenue">En</span>
        <select value={r.fuente ?? ""} onChange={(e) => setR({ ...r, fuente: (e.target.value || null) as Fuente | null })} className={campo}>
          <option value="">Cualquier fuente</option>
          {FUENTES.map((f) => <option key={f} value={f}>{NOMBRES_FUENTE[f]}</option>)}
        </select>
      </label>
      <label>
        <span className="block text-xs text-tenue">Va a</span>
        <select value={r.destino} onChange={(e) => setR({ ...r, destino: e.target.value as ReglaNueva["destino"] })} className={campo}>
          {Object.entries(DESTINOS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </label>
      <label>
        <span className="block text-xs text-tenue">Categoría</span>
        <select value={r.categoria ?? ""} onChange={(e) => setR({ ...r, categoria: (e.target.value || null) as Categoria | null })} className={campo}>
          <option value="">Sin cambiar</option>
          {LISTA_CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-2 py-1 text-xs text-tenue">
        <input type="checkbox" checked={aplicar} onChange={(e) => setAplicar(e.target.checked)} />
        aplicar a lo ya cargado
      </label>
      <span className="flex gap-4 py-1">
        <button onClick={guardar} disabled={guardando || !r.patron.trim()} className="font-medium underline underline-offset-4 disabled:opacity-50">
          {guardando ? "Guardando…" : id === null ? "Agregar" : "Guardar"}
        </button>
        {id !== null && <button onClick={alTerminar} className="text-tenue hover:text-tinta">Cancelar</button>}
      </span>
      {mensaje && <p className={`w-full text-xs ${mensaje.ok ? "text-compartido" : "text-acento"}`}>{mensaje.texto}</p>}
    </div>
  );
}

export function NuevaRegla() {
  return <Formulario id={null} inicial={vacia} alTerminar={() => {}} />;
}

export function ListaReglas({ reglas }: { reglas: Regla[] }) {
  const [editando, setEditando] = useState<number | null>(null);
  const [filtro, setFiltro] = useState("");
  const [quitando, empezar] = useTransition();
  const visibles = reglas.filter((r) => !filtro || r.patron.includes(filtro.toLowerCase()) || (r.categoria ?? "").toLowerCase().includes(filtro.toLowerCase()));

  return (
    <>
      <input
        value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder={`Buscar entre ${reglas.length} reglas`}
        className={`mb-4 w-full max-w-xs text-sm ${campo}`}
      />
      <ul className={`max-w-4xl text-sm ${quitando ? "opacity-60" : ""}`}>
        {visibles.map((r) =>
          editando === r.id ? (
            <li key={r.id} className="border-b border-linea py-4">
              <Formulario id={r.id} inicial={r} alTerminar={() => setEditando(null)} />
            </li>
          ) : (
            <li key={r.id} className="group grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-b border-linea/60 py-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.5fr)_auto]">
              <span className="min-w-0">
                {r.patron}
                <span className="text-tenue">
                  {r.coincidencia === "exacto" && " (exacto)"}
                  {r.fuente && ` · solo ${NOMBRES_FUENTE[r.fuente]}`}
                  {r.origen === "aprendida" && " · aprendida"}
                </span>
              </span>
              <span className={`hidden sm:block ${r.destino === "compartido" ? "text-compartido" : r.destino === "preguntar" ? "text-acento" : ""}`}>
                {DESTINOS[r.destino]}
              </span>
              <span className="hidden sm:block">{r.categoria ?? <span className="text-tenue">—</span>}</span>
              <span className="flex gap-4 text-xs">
                <button onClick={() => setEditando(r.id)} className="text-tenue underline underline-offset-4 hover:text-tinta">Editar</button>
                <button
                  onClick={() => confirm(`¿Borrar la regla «${r.patron}»? Lo ya cargado no cambia.`) && empezar(() => eliminarRegla(r.id))}
                  className="text-tenue underline underline-offset-4 hover:text-acento"
                >
                  Borrar
                </button>
              </span>
              <span className="col-span-2 text-xs text-tenue sm:hidden">
                {DESTINOS[r.destino]}{r.categoria && ` · ${r.categoria}`}
              </span>
            </li>
          ),
        )}
      </ul>
    </>
  );
}
