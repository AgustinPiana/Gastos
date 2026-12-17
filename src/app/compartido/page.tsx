import { ArrowUpRight, Plus } from "lucide-react";
import { io } from "next/cache";
import { FilasQueQuedan } from "@/components/filas-que-quedan";
import Link from "next/link";
import { Suspense } from "react";
import { Filtros } from "@/components/filtros";
import { plata, SelectorMes } from "@/components/ui";
import { exigirAcceso, type Rol } from "@/lib/acceso";
import { categoriasPara, LISTA_CATEGORIAS, SIN_CATEGORIA } from "@/lib/categorias";
import { apodoDelOtro } from "@/lib/config";
import { coincide, esIntermediario, nombreDeGasto } from "@/lib/nombres";
import { filasDeSaldo, hayPlanilla, historialCompartido, periodosDe } from "@/lib/repositorio";
import { aporte, calcularSaldo, type FilaSaldo } from "@/lib/saldo";
import { NOMBRES_FUENTE } from "@/lib/tipos";
import { FilaCompartida, type FilaVista } from "./fila";
import { BotonSaldar, FormularioPlanilla } from "./formularios";

export const metadata = { title: "Compartidos · Linguini" };

const fechaCorta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;

export default function Compartido({ searchParams }: PageProps<"/compartido">) {
  return (
    <Suspense fallback={<p className="mt-6 text-tenue">Cargando…</p>}>
      <Cuenta searchParams={searchParams} />
    </Suspense>
  );
}

/** Un movimiento compartido contado desde quien mira. */
function vista(f: FilaSaldo, rol: Rol, otro: string): FilaVista {
  const signo = rol === "yo" ? 1 : -1;
  const esPlata = f.tipo === "pago_pareja";
  const miParte = rol === "yo" ? f.parteMia : 100 - f.parteMia;
  const reparto = miParte === 50 ? "mitad cada uno" : miParte === 100 ? "todo tuyo" : miParte === 0 ? `todo de ${otro}` : `tu parte ${miParte} %`;
  const emisor = f.monto > 0 ? "yo" : "pareja";
  return {
    id: f.id,
    fecha: f.fecha,
    descripcion: nombreDeGasto(f),
    original: nombreDeGasto({ ...f, nota: null }),
    detalle: esPlata
      ? emisor === rol ? `le pasaste a ${otro}` : `${otro} te pasó`
      : `${f.pagadoPor === rol ? "pagaste vos" : `pagó ${otro}`} · ${reparto}${f.fuente === "manual" ? "" : ` · ${NOMBRES_FUENTE[f.fuente]}`}`
        + (!f.nota && esIntermediario(f.descripcion) && f.referencia ? ` · op. ${f.referencia}` : ""),
    categoria: f.categoria,
    efecto: signo * aporte(f),
    total: Math.abs(f.montoArs),
    esPlata,
    editable: true,
    borrable: f.fuente === "manual",
  };
}

async function Cuenta({ searchParams }: Pick<PageProps<"/compartido">, "searchParams">) {
  await io(); // la base (PGlite) lee la hora: se consulta en cada request, no al prerenderizar
  const rol = await exigirAcceso();
  const otro = apodoDelOtro(rol);
  const { mes, q, cat, pago, clase } = await searchParams;
  const texto = typeof q === "string" ? q : "";
  const categoria = typeof cat === "string" && (LISTA_CATEGORIAS as readonly string[]).includes(cat) ? cat : "";
  const quien = pago === "yo" || pago === "otro" ? pago : "";
  const tipo = clase === "gastos" || clase === "plata" ? clase : "";
  const [s, conPlanilla, periodos] = await Promise.all([filasDeSaldo().then(calcularSaldo), hayPlanilla(), periodosDe(rol, "compartido")]);
  const periodo = typeof mes === "string" && periodos.includes(mes) ? mes : periodos[0];
  // misma regla que el saldo: hasta el corte vale la planilla vieja; después, lo de la app
  const historial = (periodo ? await historialCompartido(periodo) : [])
    .filter((f) => f.fuente === "planilla" || !s.corte || f.fecha > s.corte)
    .filter((f) => {
      const esPlata = f.tipo === "pago_pareja";
      const pagoQuien = esPlata ? (f.monto > 0 ? "yo" : "pareja") : f.pagadoPor;
      return coincide(texto, nombreDeGasto(f), f.descripcion, f.nota, f.referencia)
        && (!categoria || (!esPlata && (f.categoria ?? SIN_CATEGORIA) === categoria))
        && (!quien || (pagoQuien === rol) === (quien === "yo"))
        && (!tipo || esPlata === (tipo === "plata"));
    });
  const filtrando = Boolean(texto || categoria || quien || tipo);
  const conFiltros = (p: string) => {
    const u = new URLSearchParams({ mes: p });
    for (const [k, v] of [["q", texto], ["cat", categoria], ["pago", quien], ["clase", tipo]]) if (v) u.set(k, v);
    return `/compartido?${u}`;
  };

  // el saldo se guarda desde el titular: positivo = la pareja le debe
  // se redondea el valor absoluto: los dos ven la misma cifra, con el signo de cada lado
  const redondo = (n: number, dec = 0) => (Math.sign(n) * Math.round(Math.abs(n) * 10 ** dec)) / 10 ** dec;
  const ars = redondo(rol === "yo" ? s.ars : -s.ars);
  const usd = redondo(rol === "yo" ? s.usd : -s.usd, 2);
  const aMano = ars === 0 && usd === 0;

  const gastos = historial.filter((f) => f.tipo !== "pago_pareja");
  const totalMes = gastos.reduce((t, f) => t + f.montoArs, 0);
  const pagueYo = gastos.filter((f) => f.pagadoPor === rol).reduce((t, f) => t + f.montoArs, 0);
  const miParte = gastos.reduce((t, f) => t + (f.montoArs * (rol === "yo" ? f.parteMia : 100 - f.parteMia)) / 100, 0);

  return (
    <div className="space-y-4">
      {/* Saldo */}
      <section className={`panel ${aMano ? "" : ars >= 0 ? "bg-linear-to-br from-compartido/20 to-superficie" : "bg-linear-to-br from-acento/20 to-superficie"}`}>
        <p className="text-sm font-medium text-tenue">Cuenta con {otro}</p>
        <p className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">
          {aMano ? "Están a mano" : ars > 0 ? <>{otro} te debe <span className="cifra text-compartido">{plata(ars)}</span></> : ars < 0 ? <>Le debés <span className="cifra text-acento">{plata(-ars)}</span></> : null}
        </p>
        {usd !== 0 && (
          <p className="mt-2 text-lg">
            {usd > 0 ? `${ars === 0 ? `${otro} te debe` : "y"} ` : `${ars === 0 ? "Le debés" : "y le debés"} `}
            <span className={`cifra ${usd > 0 ? "text-compartido" : "text-acento"}`}>{plata(Math.abs(usd), "USD")}</span>
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-2">
          {!aMano && <BotonSaldar />}
          <Link href="/cargar?tipo=compartido" className="btn-sec"><Plus className="size-4" />Gasto compartido</Link>
          <Link href="/cargar?tipo=plata" className="btn-sec"><ArrowUpRight className="size-4" />Préstamo o transferencia</Link>
        </div>
      </section>

      {/* Historial */}
      <section className="panel">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Historial</h2>
          {periodo && <SelectorMes periodos={periodos} actual={periodo} href={conFiltros} />}
        </div>
        {periodo && (
          <div className="mb-4">
            <Filtros
              key={`${texto}|${categoria}|${quien}|${tipo}|${periodo}`}
              accion="/compartido" fijos={{ mes: periodo }} texto={texto}
              filtros={[
                { nombre: "clase", todas: "Gastos y plata", actual: tipo, opciones: [{ valor: "gastos", texto: "Solo gastos" }, { valor: "plata", texto: `Plata entre ustedes` }] },
                { nombre: "pago", todas: "Pagó cualquiera", actual: quien, opciones: [{ valor: "yo", texto: "Pagaste vos" }, { valor: "otro", texto: `Pagó ${otro}` }] },
                { nombre: "cat", todas: "Todas las categorías", actual: categoria, opciones: categoriasPara("yo", categoria).map((c) => ({ valor: c, texto: c })) },
              ]}
            />
          </div>
        )}
        {periodo && gastos.length > 0 && (
          <dl className="mb-4 grid grid-cols-3 gap-2 text-sm">
            <Dato rotulo="Gastaron juntos" valor={plata(totalMes)} />
            <Dato rotulo="Pagaste vos" valor={plata(pagueYo)} />
            <Dato rotulo="Te tocaba" valor={plata(miParte)} />
          </dl>
        )}
        {historial.length === 0 ? (
          <p className="py-6 text-sm text-tenue">{filtrando ? "Nada con esos filtros en este mes." : "Nada cargado todavía. Empezá con «Gasto compartido»."}</p>
        ) : (
          <ul className="text-sm">
            <FilasQueQuedan clave={`${periodo}|${texto}|${categoria}|${quien}|${tipo}`} filas={historial.map((f) => ({ id: f.id, nodo: <FilaCompartida key={f.id} f={vista(f, rol, otro)} /> }))} />
          </ul>
        )}
        <p className="mt-3 text-xs text-tenue">
          <span className="text-compartido">+</span> suma a lo que {otro} te debe · <span className="text-acento">−</span> suma a lo que le debés.
          {s.corte && <> Lo anterior al {fechaCorta(s.corte)} viene de la planilla vieja.</>}
        </p>
      </section>

      {rol === "yo" && (
        <details className="panel group">
          <summary className="cursor-pointer text-sm font-semibold">{conPlanilla ? "Volver a importar la planilla vieja" : "Importar la planilla vieja"}</summary>
          <p className="mt-2 mb-5 text-xs text-tenue">
            Trae el historial de la planilla de Google como saldo inicial. Tiene que estar compartida como «cualquier persona con el link puede ver».
            {conPlanilla && " Reemplaza lo importado antes: no duplica."}
          </p>
          <div className="max-w-xl"><FormularioPlanilla /></div>
        </details>
      )}
    </div>
  );
}

function Dato({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-xl bg-superficie-2 px-3 py-2.5">
      <dt className="text-xs text-tenue">{rotulo}</dt>
      <dd className="cifra mt-0.5 font-semibold">{valor}</dd>
    </div>
  );
}
