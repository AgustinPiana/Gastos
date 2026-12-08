"use client";

import { useActionState, useTransition } from "react";
import { LISTA_CATEGORIAS } from "@/lib/categorias";
import { cargarGasto, importarPlanilla, saldar } from "./acciones";

const campo = "campo";
const etiqueta = "etiqueta";
const boton = "btn";

export function BotonSaldar() {
  const [enviando, empezar] = useTransition();
  return (
    <button
      disabled={enviando}
      onClick={() => {
        if (confirm("¿Registrar que saldaron la cuenta? Queda en cero desde hoy.")) empezar(() => saldar());
      }}
      className={`mt-6 ${boton}`}
    >
      {enviando ? "Guardando…" : "Saldamos"}
    </button>
  );
}

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function FormularioGasto({ apodo }: { apodo: string }) {
  const [res, accion, enviando] = useActionState(cargarGasto, null);
  return (
    <form action={accion} className="grid grid-cols-2 gap-x-3 gap-y-4 text-sm">
      <label className="col-span-2">
        <span className={etiqueta}>Qué</span>
        <input name="descripcion" required placeholder="Verdulería, regalo para…" className={campo} />
      </label>
      <label>
        <span className={etiqueta}>Monto</span>
        <input name="monto" required inputMode="decimal" placeholder="$ 0" className={`cifra ${campo}`} />
      </label>
      <label>
        <span className={etiqueta}>Fecha</span>
        <input name="fecha" type="date" required defaultValue={hoy()} className={campo} />
      </label>
      <label>
        <span className={etiqueta}>Pagó</span>
        <select name="pagadoPor" defaultValue="pareja" className={campo}>
          <option value="pareja">{apodo}</option>
          <option value="yo">Vos</option>
        </select>
      </label>
      <label>
        <span className={etiqueta}>Se reparte</span>
        <select name="reparto" defaultValue="mitad" className={campo}>
          <option value="mitad">Mitad cada uno</option>
          <option value="mio">Todo tuyo</option>
          <option value="suyo">Todo de {apodo}</option>
        </select>
      </label>
      <label className="col-span-2">
        <span className={etiqueta}>Categoría</span>
        <select name="categoria" defaultValue="Alimentos" className={campo}>
          {LISTA_CATEGORIAS.filter((c) => c !== "Impuestos y comisiones").map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <div className="col-span-2 flex flex-wrap items-center gap-4 pt-1">
        <button disabled={enviando} className={boton}>{enviando ? "Guardando…" : "Cargar gasto"}</button>
        {res && <span className={`text-xs ${res.ok ? "text-compartido" : "text-acento"}`}>{res.ok ? res.mensaje : res.error}</span>}
      </div>
    </form>
  );
}

export function FormularioPlanilla() {
  const [res, accion, enviando] = useActionState(importarPlanilla, null);
  return (
    <form action={accion} className="grid grid-cols-2 gap-x-3 gap-y-4 text-sm">
      <label className="col-span-2">
        <span className={etiqueta}>Link de la planilla</span>
        <input name="link" required placeholder="https://docs.google.com/spreadsheets/d/…" className={campo} />
      </label>
      <label>
        <span className={etiqueta}>Cómo figurás en «pagó»</span>
        <input name="yo" required placeholder="Tu nombre" className={campo} />
      </label>
      <label>
        <span className={etiqueta}>Año de la planilla</span>
        <input name="anio" type="number" required defaultValue={new Date().getFullYear()} className={campo} />
      </label>
      <label>
        <span className={etiqueta}>Hoja</span>
        <input name="hoja" defaultValue="Gastos compartidos" className={campo} />
      </label>
      <label>
        <span className={etiqueta}>Saldo en dólares (opcional)</span>
        <input name="usd" inputMode="decimal" placeholder="105 a tu favor; −105 en contra" className={`cifra ${campo}`} />
      </label>
      <div className="col-span-2 flex flex-wrap items-center gap-4 pt-1">
        <button disabled={enviando} className={boton}>{enviando ? "Leyendo la planilla…" : "Importar planilla"}</button>
        {res && <span className={`text-xs ${res.ok ? "text-compartido" : "text-acento"}`}>{res.ok ? res.mensaje : res.error}</span>}
      </div>
    </form>
  );
}
