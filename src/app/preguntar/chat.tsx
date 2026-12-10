"use client";

import { ArrowUp, Sparkles } from "lucide-react";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import type { Mensaje } from "@/lib/agente/gemini";
import { preguntar } from "./acciones";

const EJEMPLOS = [
  "¿Cuánto gasto en promedio en salidas y delivery? ¿Por qué se me disparó el último mes?",
  "¿En qué gasté más este mes?",
  "¿Cuánto nos debemos con el saldo compartido?",
];

/** **negrita** dentro de una línea */
function enLinea(texto: string) {
  return texto.split(/(\*\*[^*]+\*\*)/g).map((t, i) =>
    t.startsWith("**") && t.endsWith("**") ? <strong key={i} className="font-semibold text-tinta">{t.slice(2, -2)}</strong> : <Fragment key={i}>{t}</Fragment>,
  );
}

/** Lo justo de markdown: párrafos, listas con "- " o "* ", y negrita. */
function Texto({ texto }: { texto: string }) {
  const bloques: React.ReactNode[] = [];
  let lista: string[] = [];
  const cerrarLista = () => {
    if (lista.length) bloques.push(<ul key={bloques.length} className="list-disc space-y-1 pl-5">{lista.map((l, i) => <li key={i}>{enLinea(l)}</li>)}</ul>);
    lista = [];
  };
  for (const linea of texto.split("\n")) {
    const item = linea.match(/^\s*[-*]\s+(.*)$/);
    if (item) { lista.push(item[1]); continue; }
    cerrarLista();
    if (linea.trim()) bloques.push(<p key={bloques.length}>{enLinea(linea)}</p>);
  }
  cerrarLista();
  return <div className="space-y-2">{bloques}</div>;
}

export function Chat({ quien }: { quien: string }) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pensando, empezar] = useTransition();
  const [borrador, setBorrador] = useState("");
  const final = useRef<HTMLDivElement>(null);

  // con llaves: scrollIntoView ahora devuelve una promesa y React la tomaría como función de limpieza
  useEffect(() => {
    final.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensajes, pensando]);

  function enviar(texto: string) {
    const pregunta = texto.trim();
    if (!pregunta || pensando) return;
    const historial: Mensaje[] = [...mensajes, { rol: "usuario", texto: pregunta }];
    setMensajes(historial);
    setBorrador("");
    setError(null);
    empezar(async () => {
      const r = await preguntar(historial);
      if (r.ok) setMensajes([...historial, { rol: "agente", texto: r.texto }]);
      else setError(r.error);
    });
  }

  return (
    <div className="flex min-h-[60vh] flex-col">
      <div className="flex-1 space-y-5 pb-4">
        {mensajes.length === 0 && (
          <div className="max-w-xl space-y-3 pt-2 text-sm text-tenue">
            <p>Hola, {quien}. Preguntame lo que quieras de tus gastos. Por ejemplo:</p>
            <ul className="space-y-1.5">
              {EJEMPLOS.map((e) => (
                <li key={e}>
                  <button onClick={() => enviar(e)} className="text-left text-tinta underline decoration-linea underline-offset-4 hover:decoration-marca">
                    {e}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {mensajes.map((m, i) =>
          m.rol === "usuario" ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-marca px-4 py-2.5 text-sm text-sobre-marca">{m.texto}</p>
            </div>
          ) : (
            <div key={i} className="flex gap-3">
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-marca/15 text-marca"><Sparkles className="size-3.5" /></span>
              <div className="min-w-0 max-w-[85%] text-sm leading-relaxed text-tinta/90"><Texto texto={m.texto} /></div>
            </div>
          ),
        )}
        {pensando && (
          <div className="flex items-center gap-3 text-sm text-tenue">
            <span className="grid size-7 place-items-center rounded-full bg-marca/15 text-marca"><Sparkles className="size-3.5 animate-pulse" /></span>
            Mirando tus gastos…
          </div>
        )}
        {error && <p className="rounded-xl bg-acento/15 px-4 py-3 text-sm text-acento">{error}</p>}
        <div ref={final} />
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); enviar(borrador); }}
        className="sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] flex items-end gap-2 rounded-3xl bg-superficie-2 p-2 shadow-2xl shadow-black/40 lg:bottom-6"
      >
        <textarea
          value={borrador} onChange={(e) => setBorrador(e.target.value)} rows={1} maxLength={2000}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(borrador); } }}
          placeholder="Preguntá algo de tus gastos" aria-label="Pregunta"
          className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-3 py-2 text-sm outline-none [field-sizing:content] placeholder:text-tenue/70"
        />
        <button aria-label="Enviar" disabled={pensando || !borrador.trim()} className="grid size-10 shrink-0 place-items-center rounded-full bg-marca text-sobre-marca transition disabled:opacity-40">
          <ArrowUp className="size-5" strokeWidth={2.5} />
        </button>
      </form>
      <p className="mt-2 text-center text-[11px] text-tenue/70">Responde Gemini (Google) con tus gastos del último año: comercios, categorías y montos, sin nombres de personas.</p>
    </div>
  );
}
