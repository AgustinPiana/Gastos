"use client";

import { AlertTriangle, CheckCircle2, FileText, Upload } from "lucide-react";
import { diaYFecha } from "@/lib/fechas";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import type { Rol } from "@/lib/acceso";
import { categoriasPara, SIN_CATEGORIA, type Categoria } from "@/lib/categorias";
import { pesos } from "@/lib/formato";
import type { Destino } from "@/lib/reglas";
import type { MovimientoConfirmado, ReglaNueva } from "@/lib/repositorio";
import { NOMBRES_FUENTE, type TipoMovimiento } from "@/lib/tipos";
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
  /** false: "No cuenta" (un viaje con amigos…): se guarda pero no suma */
  cuenta: boolean;
}

type Filtro = "revisar" | "todo" | "compartido" | "personal" | "nocuentan" | "cargados";


const NO_CUENTAN: Partial<Record<TipoMovimiento, string>> = {
  transferencia_propia: "A tu cuenta",
  ahorro: "Ahorro",
  ingreso: "Ingreso",
  pago_pareja: "Entre ustedes",
};

const fechaCorta = diaYFecha;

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
    cuenta: true,
  };
}

export function Validacion({ rol, apodo, formatos }: { rol: Rol; apodo: string; formatos: string }) {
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
  function cambiar(fila: FilaPropuesta, cambio: Partial<Pick<Decision, "destino" | "categoria" | "parteMia" | "cuenta">>) {
    setDecisiones((prev) => {
      const sig = { ...prev };
      const ajustarParte = (d: Decision): Decision =>
        cambio.destino && cambio.destino !== d.destino ? { ...d, parteMia: cambio.destino === "compartido" ? 50 : 100 } : d;
      const propia = prev[fila.mov.id];
      sig[fila.mov.id] = { ...ajustarParte(propia), ...(cambio.destino ? { cuenta: true } : {}), ...cambio, resuelta: true, tocada: true };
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
      if (!d || !d.cuenta) { c.nocuentan++; continue; }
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
      if (filtro === "nocuentan") return !d || !d.cuenta;
      if (!d || !d.cuenta) return false;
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
        nota: f.propuesta?.nombre ?? null,
        ...(d && !d.cuenta ? { tipo: "excluido" as const, tipoAntes: f.mov.tipo } : {}),
        pagadoPor: "yo",
        parteMia: d?.parteMia ?? 100,
      };
    });
    const reglas = new Map<string, ReglaNueva>();
    for (const f of pendientes) {
      const d = decisiones[f.mov.id];
      // "No cuenta" es de ese gasto puntual: no se aprende
      if (!d?.tocada || !d.recordar || !d.cuenta || !f.mov.comercio) continue;
      reglas.set(f.mov.comercio, {
        patron: f.mov.comercio, coincidencia: "contiene", fuente: null,
        // se recuerda la categoría; personal o compartido se elige en cada gasto
        destino: "libre", categoria: d.categoria, origen: "aprendida",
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
      <form action={leer} className="panel flex flex-wrap items-center gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-marca/15 text-marca"><Upload className="size-5" /></span>
        <label className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="text-sm font-medium">Resúmenes del mes</span>
          <span className="text-xs text-tenue">{formatos}</span>
          <input
            name="archivos" type="file" multiple required accept=".pdf,.csv,.txt"
            className="mt-1 text-sm text-tenue file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-superficie-2 file:px-4 file:py-2 file:text-sm file:font-medium file:text-tinta hover:file:bg-linea"
          />
        </label>
        <button disabled={leyendo} className="btn">
          {leyendo ? "Leyendo…" : "Leer archivos"}
        </button>
      </form>

      {error && <p className="mt-4 flex items-center gap-2 rounded-xl bg-acento/15 px-4 py-3 text-sm text-acento"><AlertTriangle className="size-4 shrink-0" />{error}</p>}

      {resultado && (
        <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-compartido/15 px-5 py-4 text-sm">
          <CheckCircle2 className="size-5 text-compartido" />
          Listo: {resultado.nuevos} movimientos guardados
          {resultado.repetidos > 0 && `, ${resultado.repetidos} ya estaban`}
          {resultado.reglas > 0 && `, ${resultado.reglas} reglas aprendidas`}.{" "}
          <Link href="/" className="font-medium text-marca hover:underline">Ver el resumen</Link>
        </p>
      )}

      {lectura && (
        <>
          <ul className="mt-4 grid gap-3 text-sm md:grid-cols-2">
            {lectura.archivos.map((a) => (
              <li key={a.archivo} className="panel !p-4">
                <div className="flex items-center gap-2">
                  <FileText className="size-4 text-tenue" />
                  <span className="font-medium">{a.fuente ? NOMBRES_FUENTE[a.fuente] : "Sin reconocer"}</span>
                  <span className="chip ml-auto bg-superficie-2 text-tenue">{a.cantidad} movimientos</span>
                </div>
                <div className="mt-1 truncate text-xs text-tenue">{a.archivo.split(/[\\/]/).pop()}</div>
                {a.controles.map((c) => <div key={c} className="mt-1.5 flex gap-1.5 text-xs text-compartido"><CheckCircle2 className="size-3.5 shrink-0" />{c}</div>)}
                {a.advertencias.map((c) => <div key={c} className="mt-1.5 flex gap-1.5 text-xs text-acento"><AlertTriangle className="size-3.5 shrink-0" />{c}</div>)}
              </li>
            ))}
            {lectura.repetidosEnLoSubido > 0 && (
              <li className="text-tenue">{lectura.repetidosEnLoSubido} movimientos estaban repetidos entre los archivos y se cuentan una vez.</li>
            )}
          </ul>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <Cifra rotulo="Personal" valor={cuentas.totalPersonal} />
            <Cifra rotulo="Compartido" valor={cuentas.totalCompartido} color="text-compartido" />
            <div className="panel !p-4">
              <div className="text-xs text-tenue">Para revisar</div>
              <div className={`cifra mt-1 text-xl font-semibold sm:text-2xl ${cuentas.revisar ? "text-acento" : ""}`}>{cuentas.revisar}</div>
            </div>
          </div>

          <nav className="mt-6 flex gap-1.5 overflow-x-auto pb-1 text-sm">
            {([
              ["revisar", `Para revisar (${cuentas.revisar})`],
              ["todo", `Todos los gastos (${cuentas.compartido + cuentas.personal})`],
              ["compartido", `Compartido (${cuentas.compartido})`],
              ["personal", `Personal (${cuentas.personal})`],
              ["nocuentan", `No cuentan (${cuentas.nocuentan})`],
              ["cargados", `Ya cargados (${lectura.filas.length - pendientes.length})`],
            ] as [Filtro, string][]).map(([f, texto]) => (
              <button key={f} onClick={() => setFiltro(f)} className={`shrink-0 rounded-full px-3.5 py-1.5 font-medium transition ${filtro === f ? "bg-marca text-sobre-marca" : "bg-superficie text-tenue hover:text-tinta"}`}>
                {texto}
              </button>
            ))}
          </nav>

          <div className="panel mt-3 overflow-x-auto !px-3 sm:!px-5">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-tenue">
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
                <Fila key={f.mov.id} fila={f} decision={decisiones[f.mov.id]} rol={rol} apodo={apodo} cambiar={cambiar}
                  setRecordar={(v) => setDecisiones((p) => ({ ...p, [f.mov.id]: { ...p[f.mov.id], recordar: v } }))} />
              ))}
            </tbody>
          </table>
          {visibles.length === 0 && (
            <p className="px-2 py-8 text-tenue">{filtro === "revisar" ? "No queda nada por revisar." : "Nada en esta lista."}</p>
          )}
          </div>

          <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl bg-superficie-2/95 px-5 py-4 shadow-2xl shadow-black/40 backdrop-blur-md lg:bottom-4">
            <button onClick={guardar} disabled={guardando || pendientes.length === 0}
              className="btn">
              {guardando ? "Guardando…" : `Guardar ${pendientes.length} movimientos`}
            </button>
            {cuentas.revisar > 0 && (
              <span className="text-xs text-tenue">
                ¿Apurado? Guardá igual: los {cuentas.revisar} sin revisar quedan «Sin categoría» y los clasificás después desde Movimientos o Personales.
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
    <div className="panel min-w-0 !p-4">
      <div className="text-xs text-tenue">{rotulo}</div>
      <div className={`cifra mt-1 truncate text-xl font-semibold sm:text-2xl ${color}`}>{pesos(valor)}</div>
    </div>
  );
}

function Fila({ fila, decision: d, rol, apodo, cambiar, setRecordar }: {
  fila: FilaPropuesta;
  rol: Rol;
  decision: Decision | undefined;
  apodo: string;
  cambiar: (f: FilaPropuesta, c: Partial<Pick<Decision, "destino" | "categoria" | "parteMia" | "cuenta">>) => void;
  setRecordar: (v: boolean) => void;
}) {
  const m = fila.mov;
  const apagada = !d || fila.yaCargado;
  return (
    <tr className={`fila-tabla align-top ${apagada ? "text-tenue" : ""}`}>
      <td className="cifra px-2 py-3 text-xs text-tenue">{fechaCorta(m.fecha)}</td>
      <td className="px-2 py-3">
        <div className="flex items-baseline gap-2">
          {d && !d.resuelta && !fila.yaCargado && <span className="size-2 shrink-0 translate-y-[-1px] rounded-full bg-acento" title="Para revisar" />}
          <span>{fila.propuesta?.nombre ?? m.descripcion}</span>
        </div>
        <div className="text-xs text-tenue">
          {NOMBRES_FUENTE[m.fuente]}
          {fila.propuesta?.nombre && ` · ${m.descripcion}`}
          {m.cuota && ` · cuota ${m.cuota.actual}/${m.cuota.total}`}
          {m.moneda === "USD" && ` · U$S ${m.monto.toLocaleString("es-AR")} a $ ${m.cambio?.tc.toLocaleString("es-AR")}${m.cambio?.estimado ? " (estimado)" : ""}`}
          {!d && ` · ${NO_CUENTAN[m.tipo] ?? m.tipo}`}
        </div>
      </td>
      <td className={`cifra px-2 py-3 pr-4 text-right font-medium ${d && !d.cuenta ? "text-tenue line-through" : (m.montoArs ?? 0) < 0 ? "text-compartido" : ""}`}>
        {m.montoArs === null ? "—" : pesos(m.montoArs)}
      </td>
      {d && !fila.yaCargado ? (
        <>
          <td className="px-2 py-2.5">
            <div className="inline-flex rounded-full bg-superficie-2 p-0.5">
              {(["personal", "compartido"] as const).map((dest) => (
                <button key={dest} aria-pressed={d.cuenta && d.destino === dest} onClick={() => cambiar(fila, { destino: dest, cuenta: true })}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${d.cuenta && d.destino === dest
                    ? dest === "compartido" ? "bg-compartido text-sobre-marca" : "bg-serie-personal text-sobre-marca"
                    : "text-tenue hover:text-tinta"}`}>
                  {dest === "personal" ? "Personal" : "Compartido"}
                </button>
              ))}
              <button aria-pressed={!d.cuenta} onClick={() => cambiar(fila, { cuenta: false })} title="Ni tuyo ni compartido: se guarda pero no suma"
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${!d.cuenta ? "bg-tenue text-sobre-marca" : "text-tenue hover:text-tinta"}`}>
                No cuenta
              </button>
            </div>
            {d.cuenta && d.destino === "compartido" && (
              <select value={d.parteMia} onChange={(e) => cambiar(fila, { parteMia: Number(e.target.value) })}
                className="sel mt-1 block text-xs text-tenue">
                <option value={50}>mitad cada uno</option>
                <option value={0}>todo de {apodo}</option>
              </select>
            )}
          </td>
          <td className="px-2 py-2.5">
            <select value={d.categoria} onChange={(e) => cambiar(fila, { categoria: e.target.value as Categoria })}
              disabled={m.tipo === "impuesto"}
              className={`sel disabled:text-tenue ${d.categoria === SIN_CATEGORIA && m.tipo !== "impuesto" ? "rounded-full bg-marca/15 font-medium text-marca" : ""}`}>
              {categoriasPara(d.destino === "compartido" ? "yo" : rol, d.categoria).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </td>
          <td className="px-2 py-3">
            {d.tocada && d.cuenta && m.comercio && (
              <label className="flex items-center gap-1 text-xs text-tenue" title={`Próxima vez que aparezca "${m.comercio}", clasificarlo igual`}>
                <input type="checkbox" className="accent-marca" checked={d.recordar} onChange={(e) => setRecordar(e.target.checked)} />
                siempre
              </label>
            )}
          </td>
        </>
      ) : (
        <td colSpan={3} className="px-2 py-3 text-xs">{fila.borrado ? "Está borrado: se recupera desde Movimientos" : fila.cargadoAMano ? "Ya lo cargaron a mano en la app" : fila.delOtroResumen ? `Ya entró con el Mercado Pago de ${apodo}` : fila.yaCargado ? "Ya estaba cargado" : ""}</td>
      )}
    </tr>
  );
}
