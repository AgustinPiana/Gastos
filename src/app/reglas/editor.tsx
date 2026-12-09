"use client";

import { MessageCircleQuestion, Pencil, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { LISTA_CATEGORIAS, type Categoria } from "@/lib/categorias";
import { noSeAprende, type Regla } from "@/lib/reglas";
import type { ReglaNueva } from "@/lib/repositorio";
import { NOMBRES_FUENTE, type Fuente } from "@/lib/tipos";
import { eliminarRegla, guardarRegla } from "./acciones";

const campo = "campo";
const DESTINOS = { libre: "Solo la categoría", personal: "Personal", compartido: "Compartido", preguntar: "Preguntar cada vez" } as const;
const FUENTES: Fuente[] = ["mercadopago", "santander", "macro"];

const vacia: ReglaNueva = { patron: "", coincidencia: "contiene", fuente: null, destino: "libre", categoria: null, origen: "aprendida" };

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
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="min-w-72 flex-1">
        <span className="etiqueta">Si el comercio</span>
        <span className="flex gap-2">
          <select aria-label="Coincidencia" value={r.coincidencia} onChange={(e) => setR({ ...r, coincidencia: e.target.value as ReglaNueva["coincidencia"] })} className={`${campo} !w-auto shrink-0`}>
            <option value="contiene">contiene</option>
            <option value="exacto">es exactamente</option>
          </select>
          <input
            aria-label="Texto" value={r.patron} autoFocus={id !== null} placeholder="ej.: farmacity"
            onChange={(e) => setR({ ...r, patron: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && guardar()}
            className={`${campo} min-w-32 flex-1`}
          />
        </span>
      </label>
      <label>
        <span className="etiqueta">En</span>
        <select value={r.fuente ?? ""} onChange={(e) => setR({ ...r, fuente: (e.target.value || null) as Fuente | null })} className={campo}>
          <option value="">Cualquier fuente</option>
          {FUENTES.map((f) => <option key={f} value={f}>{NOMBRES_FUENTE[f]}</option>)}
        </select>
      </label>
      <label>
        <span className="etiqueta">Va a</span>
        <select value={r.destino} onChange={(e) => setR({ ...r, destino: e.target.value as ReglaNueva["destino"] })} className={campo}>
          {Object.entries(DESTINOS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </label>
      <label>
        <span className="etiqueta">Categoría</span>
        <select value={r.categoria ?? ""} onChange={(e) => setR({ ...r, categoria: (e.target.value || null) as Categoria | null })} className={campo}>
          <option value="">Sin cambiar</option>
          {LISTA_CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="w-36">
        <span className="etiqueta">Se llama</span>
        <input
          value={r.nombre ?? ""} maxLength={60} placeholder="como venga"
          onChange={(e) => setR({ ...r, nombre: e.target.value || null })}
          onKeyDown={(e) => e.key === "Enter" && guardar()}
          className={campo}
        />
      </label>
      <label className="flex h-[38px] cursor-pointer items-center gap-2 rounded-lg bg-superficie-2 px-3 text-xs text-tenue">
        <input type="checkbox" className="accent-marca" checked={aplicar} onChange={(e) => setAplicar(e.target.checked)} />
        aplicar a lo ya cargado
      </label>
      <span className="flex items-center gap-2">
        <button onClick={guardar} disabled={guardando || !r.patron.trim()} className="btn h-[38px]">
          {guardando ? "Guardando…" : id === null ? "Agregar" : "Guardar"}
        </button>
        {id !== null && <button onClick={alTerminar} className="btn-sec h-[38px]">Cancelar</button>}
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
  const [destino, setDestino] = useState("");
  const [categoria, setCategoria] = useState("");
  const [quitando, empezar] = useTransition();
  const q = filtro.toLowerCase();
  const visibles = reglas.filter((r) =>
    (!q || r.patron.includes(q) || (r.nombre ?? "").toLowerCase().includes(q) || (r.categoria ?? "").toLowerCase().includes(q))
    && (!destino || (destino === "nunca" ? noSeAprende(r) : r.destino === destino && !noSeAprende(r)))
    && (!categoria || (categoria === "-" ? !r.categoria : r.categoria === categoria)));
  const chip = (activo: boolean) => `rounded-full px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-marca/60 ${activo ? "bg-marca/15 font-medium text-marca" : "bg-superficie-2 text-tenue"}`;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder={`Buscar entre ${reglas.length} reglas`}
          className={`${campo} !mt-0 max-w-xs !rounded-full !py-1.5`}
        />
        <select aria-label="Va a" value={destino} onChange={(e) => setDestino(e.target.value)} className={chip(Boolean(destino))}>
          <option value="">Va a cualquier lado</option>
          {Object.entries(DESTINOS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          <option value="nunca">Pregunta siempre (no se aprende)</option>
        </select>
        <select aria-label="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value)} className={chip(Boolean(categoria))}>
          <option value="">Todas las categorías</option>
          {LISTA_CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
          <option value="-">Sin categoría en la regla</option>
        </select>
        {(filtro || destino || categoria) && (
          <span className="text-xs text-tenue">{visibles.length} de {reglas.length}</span>
        )}
      </div>
      <ul className={`text-sm ${quitando ? "opacity-60" : ""}`}>
        {visibles.map((r) =>
          editando === r.id ? (
            <li key={r.id} className="fila-tabla rounded-xl bg-superficie-2/60 p-3 my-2">
              <Formulario id={r.id} inicial={r} alTerminar={() => setEditando(null)} />
            </li>
          ) : (
            <li key={r.id} className="fila-tabla grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.5fr)_auto]">
              <span className="min-w-0 font-medium">
                {r.patron}
                <span className="font-normal text-tenue">
                  {r.nombre && <> → <span className="text-tinta">{r.nombre}</span></>}
                  {r.coincidencia === "exacto" && " (exacto)"}
                  {r.fuente && ` · solo ${NOMBRES_FUENTE[r.fuente]}`}
                  {noSeAprende(r) ? " · pregunta siempre, no se aprende" : r.origen === "aprendida" && " · aprendida"}
                </span>
              </span>
              <span className="hidden sm:block"><ChipDestino d={r.destino} /></span>
              <span className="hidden sm:block">{r.categoria ?? <span className="text-tenue">—</span>}</span>
              <span className="flex gap-1">
                {!noSeAprende(r) && (
                  <button
                    onClick={() => confirm(`¿Que «${r.patron}» pregunte siempre? Linguini lo olvida y no lo vuelve a aprender: cada vez elegís vos. Lo ya cargado no cambia.`)
                      && empezar(async () => { await guardarRegla(r.id, { ...r, destino: "preguntar", categoria: null, nombre: r.nombre ?? null }, false); })}
                    aria-label={`Que ${r.patron} pregunte siempre`} title="Olvidar: que pregunte siempre"
                    className="grid size-8 place-items-center rounded-full text-tenue hover:bg-superficie-2 hover:text-tinta"
                  >
                    <MessageCircleQuestion className="size-4" />
                  </button>
                )}
                <button onClick={() => setEditando(r.id)} aria-label={`Editar ${r.patron}`} className="grid size-8 place-items-center rounded-full text-tenue hover:bg-superficie-2 hover:text-tinta"><Pencil className="size-4" /></button>
                <button
                  onClick={() => confirm(`¿Borrar la regla «${r.patron}»? Lo ya cargado no cambia.`) && empezar(() => eliminarRegla(r.id))}
                  aria-label={`Borrar ${r.patron}`}
                  className="grid size-8 place-items-center rounded-full text-tenue hover:bg-acento/15 hover:text-acento"
                >
                  <Trash2 className="size-4" />
                </button>
              </span>
              <span className="col-span-2 mt-1 flex items-center gap-2 text-xs text-tenue sm:hidden">
                <ChipDestino d={r.destino} />{r.categoria}
              </span>
            </li>
          ),
        )}
      </ul>
    </>
  );
}

function ChipDestino({ d }: { d: Regla["destino"] }) {
  const color = d === "compartido" ? "bg-compartido/15 text-compartido" : d === "preguntar" ? "bg-acento/15 text-acento" : d === "libre" ? "bg-superficie-2 text-tenue" : "bg-serie-personal/15 text-serie-personal";
  return <span className={`chip ${color}`}>{DESTINOS[d]}</span>;
}
