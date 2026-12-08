"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { LISTA_CATEGORIAS, type Categoria } from "@/lib/categorias";
import { pesos } from "@/lib/formato";
import type { Destino } from "@/lib/reglas";
import type { MovimientoConfirmado, ReglaNueva } from "@/lib/repositorio";
import type { TipoMovimiento } from "@/lib/tipos";
import { confirmarImportacion, leerArchivos, type Confirmacion, type FilaPropuesta, type Lectura } from "./acciones";

interface Decision {
  destino: Destino;
  categoria: Categoria;
  /** Porcentaje que te toca: 100 personal; en compartido 50 (mitad) o 0 (todo de tu pareja). */
  parteMia: number;
  /** Ya la miraste (la tocaste, o siguió a una corrección del mismo comercio). */
  resuelta: boolean;
  /** La cambiaste vos en esta fila: de acá sale la regla. */
  tocada: boolean;
  recordar: boolean;
}

type Filtro = "revisar" | "todo" | "compartido" | "personal" | "nocuentan" | "cargados";

const FUENTES = { mercadopago: "Mercado Pago", santander: "Santander", macro: "Macro" } as const;

const NO_CUENTAN: Partial<Record<TipoMovimiento, string>> = {
  transferencia_propia: "A tu cuenta",
  ahorro: "Ahorro",
  ingreso: "Ingreso",
  pago_pareja: "Entre ustedes",
};

const fechaCorta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function decisionInicial(f: FilaPropuesta): Decision | null {
  if (!f.propuesta) return null;
  const { destino, categoria, revisar, reglaId } = f.propuesta;
  return {
    destino,
    categoria: categoria as Categoria,
    parteMia: destino === "compartido" ? 50 : 100,
    resuelta: !revisar,
    tocada: false,
    // Si vino de una regla "preguntar" (Coto, etc.), decidir esta vez no la cambia.
    recordar: !(revisar && reglaId !== null),
  };
}

export function Validacion({ apodo }: { apodo: string }) {
  const [lectura, setLectura] = useState<Lectura | null>(null);
  const [decisiones, setDecisiones] = useState<Record<string, Decision>>({});
  const [filtro, setFiltro] = useState<Filtro>("revisar");
  const [resultado, setResultado] = useState<Confirmacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leyendo, empezarLectura] = useTransition();
  const [guardando, empezarGuardado] = useTransition();

  function leer(form: FormData) {
    setError(null);
    setResultado(null);
    empezarLectura(async () => {
      try {
        const l = await leerArchivos(form);
        const d: Record<string, Decision> = {};
        for (const f of l.filas) {
          const inicial = decisionInicial(f);
          if (inicial) d[f.mov.id] = inicial;
        }
        setLectura(l);
        setDecisiones(d);
        setFiltro(l.filas.some((f) => !f.yaCargado && d[f.mov.id] && !d[f.mov.id].resuelta) ? "revisar" : "todo");
      } catch (e) {
        setError((e as Error).message);
      }
    });
  }

  /** Cambia una fila y arrastra el cambio a las demás del mismo comercio que no tocaste. */
  function cambiar(fila: FilaPropuesta, cambio: Partial<Pick<Decision, "destino" | "categoria" | "parteMia">>) {
    setDecisiones((prev) => {
      const sig = { ...prev };
      const ajustarParte = (d: Decision): Decision =>
        cambio.destino && cambio.destino !== d.destino ? { ...d, parteMia: cambio.destino === "compartido" ? 50 : 100 } : d;
      const propia = prev[fila.mov.id];
      sig[fila.mov.id] = { ...ajustarParte(propia), ...cambio, resuelta: true, tocada: true };
      if (cambio.destino || cambio.categoria) {
        for (const f of lectura?.filas ?? []) {
          const d = prev[f.mov.id];
          if (f === fila || !d || d.tocada || f.yaCargado || f.mov.tipo === "impuesto" || f.mov.comercio !== fila.mov.comercio) continue;
          // la parte (mitad / todo de tu pareja) es de cada gasto: no se arrastra
          sig[f.mov.id] = {
            ...ajustarParte(d),
            destino: cambio.destino ?? d.destino,
            categoria: cambio.categoria ?? d.categoria,
            resuelta: true,
          };
        }
      }
      return sig;
    });
  }

  const pendientes = useMemo(() => lectura?.filas.filter((f) => !f.yaCargado) ?? [], [lectura]);
  const cuentas = useMemo(() => {
    const c = { revisar: 0, compartido: 0, personal: 0, nocuentan: 0, totalPersonal: 0, totalCompartido: 0 };
    for (const f of pendientes) {
      const d = decisiones[f.mov.id];
      if (!d) { c.nocuentan++; continue; }
      if (!d.resuelta) c.revisar++;
      const monto = f.mov.montoArs ?? 0;
      if (d.destino === "compartido") { c.compartido++; c.totalCompartido += monto; }
      else { c.personal++; c.totalPersonal += monto; }
    }
    return c;
  }, [pendientes, decisiones]);

  const visibles = useMemo(() => {
    if (!lectura) return [];
    if (filtro === "cargados") return lectura.filas.filter((f) => f.yaCargado);
    return pendientes.filter((f) => {
      const d = decisiones[f.mov.id];
      if (filtro === "nocuentan") return !d;
      if (!d) return false;
      if (filtro === "revisar") return !d.resuelta;
      if (filtro === "compartido" || filtro === "personal") return d.destino === filtro;
      return true;
    });
  }, [lectura, pendientes, decisiones, filtro]);

  function guardar() {
    const movs: MovimientoConfirmado[] = pendientes.map((f) => {
      const d = decisiones[f.mov.id];
      return {
        ...f.mov,
        destino: d?.destino ?? null,
        categoria: d?.categoria ?? null,
        pagadoPor: "yo",
        parteMia: d?.parteMia ?? 100,
      };
    });
    const reglas = new Map<string, ReglaNueva>();
    for (const f of pendientes) {
      const d = decisiones[f.mov.id];
      if (!d?.tocada || !d.recordar || !f.mov.comercio) continue;
      reglas.set(f.mov.comercio, {
        patron: f.mov.comercio, coincidencia: "contiene", fuente: null,
        destino: d.destino, categoria: d.categoria, origen: "aprendida",
      });
    }
    setError(null);
    empezarGuardado(async () => {
      try {
        setResultado(await confirmarImportacion(movs, [...reglas.values()]));
        setLectura(null);
      } catch (e) {
        setError((e as Error).message);
      }
    });
  }

  return (
    <div>
      <form action={leer} className="flex flex-wrap items-end gap-x-6 gap-y-3 border-b border-linea pb-6">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-tenue">Resúmenes del mes: PDF de Santander, .txt de Macro, CSV de Mercado Pago</span>
          <input
            name="archivos" type="file" multiple required accept=".pdf,.csv,.txt"
            className="text-sm file:mr-4 file:cursor-pointer file:border-0 file:border-b file:border-tinta file:bg-transparent file:px-0 file:py-1 file:font-medium"
          />
        </label>
        <button disabled={leyendo} className="text-sm font-medium underline underline-offset-4 disabled:opacity-50">
          {leyendo ? "Leyendo…" : "Leer archivos →"}
        </button>
      </form>

      {error && <p className="mt-4 text-sm text-acento">{error}</p>}

      {resultado && (
        <p className="mt-8 text-lg">
          Listo: {resultado.nuevos} movimientos guardados
          {resultado.repetidos > 0 && `, ${resultado.repetidos} ya estaban`}
          {resultado.reglas > 0 && `, ${resultado.reglas} reglas aprendidas`}.{" "}
          <Link href="/" className="underline underline-offset-4">Ver el resumen →</Link>
        </p>
      )}

      {lectura && (
        <>
          <ul className="mt-6 space-y-3 text-sm">
            {lectura.archivos.map((a) => (
              <li key={a.archivo}>
                <span className="font-medium">{a.fuente ? FUENTES[a.fuente] : "Sin reconocer"}</span>
                <span className="text-tenue"> · {a.archivo.split(/[\\/]/).pop()} · {a.cantidad} movimientos</span>
                {a.controles.map((c) => <div key={c} className="text-tenue">✓ {c}</div>)}
                {a.advertencias.map((c) => <div key={c} className="text-acento">! {c}</div>)}
              </li>
            ))}
            {lectura.repetidosEnLoSubido > 0 && (
              <li className="text-tenue">{lectura.repetidosEnLoSubido} movimientos estaban repetidos entre los archivos y se cuentan una vez.</li>
            )}
          </ul>

          <div className="mt-10 flex flex-wrap items-baseline gap-x-10 gap-y-2 border-y border-linea py-4">
            <Cifra rotulo="Personal" valor={cuentas.totalPersonal} />
            <Cifra rotulo="Compartido" valor={cuentas.totalCompartido} color="text-compartido" />
            <div>
              <div className="text-sm text-tenue">Para revisar</div>
              <div className={`cifra text-2xl ${cuentas.revisar ? "text-acento" : ""}`}>{cuentas.revisar}</div>
            </div>
          </div>

          <nav className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {([
              ["revisar", `Para revisar (${cuentas.revisar})`],
              ["todo", `Todos los gastos (${cuentas.compartido + cuentas.personal})`],
              ["compartido", `Compartido (${cuentas.compartido})`],
              ["personal", `Personal (${cuentas.personal})`],
              ["nocuentan", `No son gasto (${cuentas.nocuentan})`],
              ["cargados", `Ya cargados (${lectura.filas.length - pendientes.length})`],
            ] as [Filtro, string][]).map(([f, texto]) => (
              <button key={f} onClick={() => setFiltro(f)} className={filtro === f ? "underline underline-offset-[6px]" : "text-tenue hover:text-tinta"}>
                {texto}
              </button>
            ))}
          </nav>

          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="border-b border-linea text-left text-tenue">
                <th className="py-2 pr-3 font-normal">Fecha</th>
                <th className="py-2 pr-3 font-normal">Descripción</th>
                <th className="py-2 pr-6 text-right font-normal">Monto</th>
                <th className="py-2 pr-3 font-normal">Va a</th>
                <th className="py-2 pr-3 font-normal">Categoría</th>
                <th className="py-2 font-normal">Recordar</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => (
                <Fila key={f.mov.id} fila={f} decision={decisiones[f.mov.id]} apodo={apodo} cambiar={cambiar}
                  setRecordar={(v) => setDecisiones((p) => ({ ...p, [f.mov.id]: { ...p[f.mov.id], recordar: v } }))} />
              ))}
            </tbody>
          </table>
          {visibles.length === 0 && (
            <p className="py-8 text-tenue">{filtro === "revisar" ? "No queda nada por revisar." : "Nada en esta lista."}</p>
          )}

          <div className="sticky bottom-0 mt-8 flex items-baseline gap-6 border-t border-linea bg-papel py-4">
            <button onClick={guardar} disabled={guardando || pendientes.length === 0}
              className="text-base font-medium underline underline-offset-4 disabled:opacity-50">
              {guardando ? "Guardando…" : `Guardar ${pendientes.length} movimientos →`}
            </button>
            {cuentas.revisar > 0 && (
              <span className="text-sm text-tenue">
                Quedan {cuentas.revisar} sin revisar: se guardan como están (personal, Otros) y los podés corregir después.
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Cifra({ rotulo, valor, color = "" }: { rotulo: string; valor: number; color?: string }) {
  return (
    <div>
      <div className="text-sm text-tenue">{rotulo}</div>
      <div className={`cifra text-2xl ${color}`}>{pesos(valor)}</div>
    </div>
  );
}

function Fila({ fila, decision: d, apodo, cambiar, setRecordar }: {
  fila: FilaPropuesta;
  decision: Decision | undefined;
  apodo: string;
  cambiar: (f: FilaPropuesta, c: Partial<Pick<Decision, "destino" | "categoria" | "parteMia">>) => void;
  setRecordar: (v: boolean) => void;
}) {
  const m = fila.mov;
  const apagada = !d || fila.yaCargado;
  return (
    <tr className={`border-b border-linea/60 align-top ${apagada ? "text-tenue" : ""}`}>
      <td className="cifra py-2 pr-3">{fechaCorta(m.fecha)}</td>
      <td className="py-2 pr-3">
        <div className="flex items-baseline gap-2">
          {d && !d.resuelta && !fila.yaCargado && <span className="text-acento" title="Para revisar">●</span>}
          <span>{m.descripcion}</span>
        </div>
        <div className="text-xs text-tenue">
          {FUENTES[m.fuente]}
          {m.cuota && ` · cuota ${m.cuota.actual}/${m.cuota.total}`}
          {m.moneda === "USD" && ` · U$S ${m.monto.toLocaleString("es-AR")} a $ ${m.cambio?.tc.toLocaleString("es-AR")}${m.cambio?.estimado ? " (estimado)" : ""}`}
          {!d && ` · ${NO_CUENTAN[m.tipo] ?? m.tipo}`}
        </div>
      </td>
      <td className={`cifra py-2 pr-6 text-right ${(m.montoArs ?? 0) < 0 ? "text-compartido" : ""}`}>
        {m.montoArs === null ? "—" : pesos(m.montoArs)}
      </td>
      {d && !fila.yaCargado ? (
        <>
          <td className="py-2 pr-3">
            <div className="flex gap-3">
              {(["personal", "compartido"] as const).map((dest) => (
                <button key={dest} aria-pressed={d.destino === dest} onClick={() => cambiar(fila, { destino: dest })}
                  className={d.destino === dest
                    ? `font-medium underline underline-offset-4 ${dest === "compartido" ? "text-compartido" : ""}`
                    : "text-tenue hover:text-tinta"}>
                  {dest === "personal" ? "Personal" : "Compartido"}
                </button>
              ))}
            </div>
            {d.destino === "compartido" && (
              <select value={d.parteMia} onChange={(e) => cambiar(fila, { parteMia: Number(e.target.value) })}
                className="mt-1 bg-transparent text-xs text-tenue outline-none">
                <option value={50}>mitad cada uno</option>
                <option value={0}>todo de {apodo}</option>
              </select>
            )}
          </td>
          <td className="py-2 pr-3">
            <select value={d.categoria} onChange={(e) => cambiar(fila, { categoria: e.target.value as Categoria })}
              disabled={m.tipo === "impuesto"}
              className="border-b border-transparent bg-transparent outline-none hover:border-linea focus:border-tinta disabled:text-tenue">
              {LISTA_CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </td>
          <td className="py-2">
            {d.tocada && m.comercio && (
              <label className="flex items-center gap-1 text-xs text-tenue" title={`Próxima vez que aparezca "${m.comercio}", clasificarlo igual`}>
                <input type="checkbox" checked={d.recordar} onChange={(e) => setRecordar(e.target.checked)} />
                siempre
              </label>
            )}
          </td>
        </>
      ) : (
        <td colSpan={3} className="py-2 text-xs">{fila.yaCargado ? "Ya estaba cargado" : ""}</td>
      )}
    </tr>
  );
}
