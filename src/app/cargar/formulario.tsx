"use client";

import { ArrowDownLeft, ArrowUpRight, CheckCircle2, HeartHandshake, User, Wallet } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import type { Rol } from "@/lib/acceso";
import { categoriasPara } from "@/lib/categorias";
import { CATEGORIAS_INGRESO, sigueIngresos } from "@/lib/ingresos";
import { MEDIOS, sigueHaber, type Medio } from "@/lib/medios";
import { cargarIngreso } from "../ingresos/acciones";
import { cargarGasto, cargarPlata, type Resultado } from "./acciones";

export type Modo = "personal" | "compartido" | "plata" | "ingreso";

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Botones tipo "segmento": eligen uno entre varios, con un input oculto para el formulario. */
function Segmento<T extends string>({ nombre, valor, setValor, opciones }: {
  nombre: string; valor: T; setValor: (v: T) => void; opciones: [T, string][];
}) {
  return (
    <div className="flex rounded-xl bg-superficie-2 p-1">
      <input type="hidden" name={nombre} value={valor} />
      {opciones.map(([v, t]) => (
        <button
          key={v} type="button" aria-pressed={valor === v} onClick={() => setValor(v)}
          className={`flex-1 rounded-lg px-2 py-2 text-sm font-medium transition ${valor === v ? "bg-tinta text-papel" : "text-tenue hover:text-tinta"}`}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

/** Con qué se pagó o dónde entró: de ahí sale el Haber. */
function CampoMedio({ pregunta, conCredito = false }: { pregunta: string; conCredito?: boolean }) {
  const [medio, setMedio] = useState<Medio>("mercadopago");
  const opciones = (Object.keys(MEDIOS) as Medio[]).filter((m) => m !== "credito" || conCredito);
  return (
    <div>
      <span className="etiqueta mb-1.5">{pregunta}</span>
      <Segmento nombre="medio" valor={medio} setValor={setMedio} opciones={opciones.map((m) => [m, MEDIOS[m]])} />
      {medio === "credito" && (
        <p className="mt-2 text-xs leading-relaxed text-tenue">
          Suma a lo que debés de crédito. Si lo pagás en cuotas, cargalo en <Link href="/cuotas" className="text-marca hover:underline">Cuotas</Link> y no acá.
        </p>
      )}
    </div>
  );
}

function Mensaje({ res }: { res: Resultado }) {
  if (!res) return null;
  return res.ok ? (
    <p className="flex items-center gap-2 rounded-xl bg-compartido/15 px-4 py-3 text-sm text-compartido">
      <CheckCircle2 className="size-4 shrink-0" />{res.mensaje}
    </p>
  ) : (
    <p className="rounded-xl bg-acento/15 px-4 py-3 text-sm text-acento">{res.error}</p>
  );
}

/** El monto, grande: es lo primero que se escribe. */
function CampoMonto() {
  return (
    <label className="block rounded-2xl bg-superficie-2 px-4 py-3 focus-within:ring-2 focus-within:ring-marca/60">
      <span className="etiqueta">Monto</span>
      <span className="mt-1 flex items-baseline gap-2">
        <span className="text-2xl text-tenue">$</span>
        <input name="monto" required inputMode="decimal" autoComplete="off" placeholder="0"
          className="cifra w-full bg-transparent text-4xl font-semibold outline-none placeholder:text-tenue/40" />
      </span>
    </label>
  );
}

export function FormularioCarga({ rol, otro, inicial }: { rol: Rol; otro: string; inicial: Modo }) {
  const [modo, setModo] = useState<Modo>(inicial);
  return (
    <div className="space-y-4">
      <div className={`grid gap-2 ${sigueIngresos(rol) ? "grid-cols-4" : "grid-cols-3"}`}>
        {([
          ["personal", "Gasto mío", User],
          ["compartido", "Compartido", HeartHandshake],
          ["plata", `Plata con ${otro}`, ArrowUpRight],
          ...(sigueIngresos(rol) ? [["ingreso", "Ingreso", Wallet] as const] : []),
        ] as const).map(([m, texto, Icono]) => (
          <button
            key={m} type="button" onClick={() => setModo(m)} aria-pressed={modo === m}
            className={`flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-xs font-medium transition sm:text-sm ${
              modo === m ? "bg-marca text-sobre-marca" : "bg-superficie text-tenue hover:text-tinta"
            }`}
          >
            <Icono className="size-5" />
            {texto}
          </button>
        ))}
      </div>
      {modo === "plata" ? <FormPlata rol={rol} otro={otro} /> : modo === "ingreso" ? <FormIngreso rol={rol} /> : <FormGasto key={modo} rol={rol} otro={otro} compartido={modo === "compartido"} />}
    </div>
  );
}

function FormGasto({ rol, otro, compartido }: { rol: Rol; otro: string; compartido: boolean }) {
  const [res, accion, enviando] = useActionState(cargarGasto, null);
  const [pago, setPago] = useState<"yo" | "otro">("yo");
  const [reparto, setReparto] = useState<"mitad" | "mio" | "otro">("mitad");
  return (
    <form action={accion} className="panel space-y-4">
      <input type="hidden" name="destino" value={compartido ? "compartido" : "personal"} />
      <CampoMonto />
      <label className="block">
        <span className="etiqueta">Qué fue</span>
        <input name="descripcion" required placeholder={compartido ? "Supermercado, luz, regalo…" : "Almuerzo, nafta, ropa…"} className="campo" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="etiqueta">Categoría</span>
          <select name="categoria" defaultValue={compartido ? "Alimentos" : "Delivery"} className="campo">
            {categoriasPara(compartido ? "yo" : rol).filter((c) => c !== "Impuestos y comisiones").map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>
          <span className="etiqueta">Fecha</span>
          <input name="fecha" type="date" required defaultValue={hoy()} className="campo" />
        </label>
      </div>
      {!compartido && sigueIngresos(rol) && (
        <label className="block">
          <span className="etiqueta">¿Pagaste por otros? (opcional)</span>
          <input name="deben" placeholder="Quiénes te deben: Sofi, Caro" className="campo" maxLength={200} />
          <span className="mt-1 block text-xs text-tenue">Se reparte en partes iguales y tu gasto queda en tu parte. Los montos se cambian en Personales.</span>
        </label>
      )}
      {compartido && (
        <>
          <div>
            <span className="etiqueta mb-1.5">¿Quién pagó?</span>
            <Segmento nombre="pago" valor={pago} setValor={setPago} opciones={[["yo", "Yo"], ["otro", otro]]} />
          </div>
          <div>
            <span className="etiqueta mb-1.5">¿Cómo se reparte?</span>
            <Segmento nombre="reparto" valor={reparto} setValor={setReparto} opciones={[["mitad", "Mitad cada uno"], ["mio", "Todo mío"], ["otro", `Todo de ${otro}`]]} />
          </div>
        </>
      )}
      {sigueHaber(rol) && (!compartido || pago === "yo") && <CampoMedio pregunta="¿Con qué lo pagaste?" conCredito />}
      <button disabled={enviando} className="btn w-full !py-3 !text-base">{enviando ? "Guardando…" : "Guardar gasto"}</button>
      <Mensaje res={res} />
      {res?.ok && (
        <p className="text-center text-xs text-tenue">
          Podés cargar otro, o ver <Link href={compartido ? "/compartido" : "/personales"} className="text-marca hover:underline">{compartido ? "los compartidos" : "tus gastos"}</Link>.
        </p>
      )}
    </form>
  );
}

function FormPlata({ rol, otro }: { rol: Rol; otro: string }) {
  const [res, accion, enviando] = useActionState(cargarPlata, null);
  const [direccion, setDireccion] = useState<"di" | "recibi">("di");
  const [motivo, setMotivo] = useState<"prestamo" | "devolucion" | "transferencia">("prestamo");
  return (
    <form action={accion} className="panel space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {([
          ["di", `Le pasé a ${otro}`, ArrowUpRight],
          ["recibi", `${otro} me pasó`, ArrowDownLeft],
        ] as const).map(([d, texto, Icono]) => (
          <button
            key={d} type="button" onClick={() => setDireccion(d)} aria-pressed={direccion === d}
            className={`flex items-center justify-center gap-2 rounded-xl px-2 py-3 text-sm font-medium transition ${
              direccion === d ? (d === "di" ? "bg-serie-personal/20 text-serie-personal" : "bg-compartido/20 text-compartido") : "bg-superficie-2 text-tenue"
            }`}
          >
            <Icono className="size-4" />{texto}
          </button>
        ))}
        <input type="hidden" name="direccion" value={direccion} />
      </div>
      <CampoMonto />
      <div>
        <span className="etiqueta mb-1.5">¿Qué es?</span>
        <Segmento nombre="motivo" valor={motivo} setValor={setMotivo} opciones={[["prestamo", "Préstamo"], ["devolucion", "Devolución"], ["transferencia", "Otra"]]} />
      </div>
      {sigueHaber(rol) && <CampoMedio pregunta="¿Cómo fue?" />}
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="etiqueta">Nota (opcional)</span>
          <input name="nota" placeholder="Para qué fue" className="campo" />
        </label>
        <label>
          <span className="etiqueta">Fecha</span>
          <input name="fecha" type="date" required defaultValue={hoy()} className="campo" />
        </label>
      </div>
      <p className="text-xs leading-relaxed text-tenue">
        {direccion === "di"
          ? motivo === "devolucion" ? `Le devolvés plata: baja lo que le debés a ${otro}.` : `${otro} te va a deber esta plata.`
          : motivo === "devolucion" ? `${otro} te devuelve: baja lo que te debía.` : `Vas a deberle esta plata a ${otro}.`}
        {" "}Entra en la cuenta de Compartidos.
      </p>
      <button disabled={enviando} className="btn w-full !py-3 !text-base">{enviando ? "Guardando…" : "Anotar"}</button>
      <Mensaje res={res} />
    </form>
  );
}

function FormIngreso({ rol }: { rol: Rol }) {
  const [res, accion, enviando] = useActionState(cargarIngreso, null);
  return (
    <form action={accion} className="panel space-y-4">
      <CampoMonto />
      <label className="block">
        <span className="etiqueta">Qué fue</span>
        <input name="descripcion" required placeholder="Sueldo, venta, regalo…" className="campo" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="etiqueta">Categoría</span>
          <select name="categoria" defaultValue="Sueldo" className="campo">
            {CATEGORIAS_INGRESO.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>
          <span className="etiqueta">Fecha</span>
          <input name="fecha" type="date" required defaultValue={hoy()} className="campo" />
        </label>
      </div>
      {sigueHaber(rol) && <CampoMedio pregunta="¿Dónde te entró?" />}
      <p className="text-xs leading-relaxed text-tenue">
        Si alguien te devuelve plata que le pusiste, no lo cargues acá: marcalo como pagado en <Link href="/ingresos" className="text-marca hover:underline">Ingresos → Te deben</Link>.
      </p>
      <button disabled={enviando} className="btn w-full !py-3 !text-base">{enviando ? "Guardando…" : "Guardar ingreso"}</button>
      <Mensaje res={res} />
    </form>
  );
}
