import { Banknote, CreditCard, Smartphone } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Encabezado, nombreMes, plata } from "@/components/ui";
import { exigirAcceso } from "@/lib/acceso";
import { apodoDelOtro } from "@/lib/config";
import { diaYFecha } from "@/lib/fechas";
import { cuotasDelHaber, haberDe, type Flujo } from "@/lib/haber";
import { hoyAR } from "@/lib/manual";
import { sigueHaber } from "@/lib/medios";
import { mesesDePlanillaPropia, type MesDePlanilla } from "@/lib/repositorio";
import { TraerPlanilla } from "./planilla";
import { CuantoTengo, FilaDeHaber, MoverPlata, type FilaHaber } from "./formularios";

export const metadata = { title: "Haber · Linguini" };

export default function Haber() {
  return (
    <>
      <Encabezado titulo="Haber" bajada="Cuánta plata tenés y cuánto debés de crédito." />
      <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </>
  );
}

const diaYMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const fila = (f: Flujo): FilaHaber => ({
  id: f.id, fecha: diaYFecha(f.fecha), nombre: f.nombre, monto: f.monto, medio: f.medio, medioA: f.medioA, editable: f.editable,
  conCredito: f.tipo === "gasto" || f.tipo === "excluido",
});

async function Contenido() {
  await io();
  const rol = await exigirAcceso();
  if (!sigueHaber(rol)) redirect("/");
  const hoy = hoyAR();
  const [h, cuotas, meses] = await Promise.all([haberDe(rol), cuotasDelHaber(rol), mesesDePlanillaPropia(rol)]);
  const planilla = (
    <>
      {meses.length > 0 && <MesesDePlanilla meses={meses} otro={apodoDelOtro(rol)} />}
      <TraerPlanilla yaHay={meses.length > 0} />
    </>
  );
  const cierre = meses.at(-1)?.saldo;

  if (!h) {
    return (
      <div className="space-y-4">
        <section className="panel">
          <h2 className="text-lg font-semibold">¿Cuánto tenés hoy?</h2>
          <p className="mt-1 mb-5 text-sm text-tenue">
            Es el punto de partida. Después, cada cosa que cargues suma o resta sola.
            {cierre !== undefined && <> Según tu planilla, entre efectivo y Mercado Pago tendrías que tener <span className="cifra text-tinta">{plata(cierre)}</span>.</>}
          </p>
          <CuantoTengo cuotas={cuotas} />
        </section>
        {planilla}
      </div>
    );
  }

  const neto = h.total - h.credito;
  const conMedio = h.flujos.filter((f) => f.medio);
  return (
    <div className="space-y-4">
      <section className="panel">
        <dl>
          <Renglon Icono={Banknote} rotulo="Efectivo" detalle="La plata que tenés en mano" valor={h.efectivo} />
          <Renglon Icono={Smartphone} rotulo="Mercado Pago" detalle="Lo que tenés en la cuenta" valor={h.mercadopago} />
          <div className="my-2 flex flex-wrap items-center justify-between gap-x-4 rounded-xl bg-superficie-2 px-4 py-4">
            <dt>
              <span className="block font-semibold">Total de haber</span>
              <span className="block text-xs text-tenue">Efectivo + Mercado Pago</span>
            </dt>
            <dd className={`cifra text-3xl font-semibold tracking-tight sm:text-4xl ${h.total < 0 ? "text-acento" : ""}`}>{plata(h.total)}</dd>
          </div>
          <Renglon Icono={CreditCard} rotulo={h.credito < 0 ? "Crédito a favor" : "Crédito que debés"}
            detalle={h.credito < 0 ? "Pagaste de más" : h.cuotas > 0 ? "Tarjeta y cuotas que faltan pagar. No está restado del total" : "Lo que falta pagar. No está restado del total"}
            valor={Math.abs(h.credito)} deuda={h.credito > 0} />
          {h.credito > 0 && (
            <div className="flex items-center justify-between gap-4 border-t border-linea pt-3 text-sm">
              <dt className="text-tenue">{neto >= 0 ? "Te quedaría si pagás todo el crédito" : "Te faltaría para pagar todo el crédito"}</dt>
              <dd className={`cifra font-semibold ${neto < 0 ? "text-acento" : ""}`}>{plata(Math.abs(neto))}</dd>
            </div>
          )}
        </dl>
      </section>

      {h.sinMedio.length > 0 && (
        <section className="panel ring-1 ring-marca/40">
          <h2 className="text-sm font-semibold">¿Con qué fue?</h2>
          <p className="mt-1 mb-2 text-xs text-tenue">Todavía no están contados arriba, porque falta saber si fue en efectivo, por Mercado Pago o con crédito.</p>
          <ul>{h.sinMedio.map((f) => <FilaDeHaber key={f.id} f={fila(f)} />)}</ul>
        </section>
      )}

      <MoverPlata hoy={hoy} />

      <details className="panel">
        <summary className="cursor-pointer text-sm font-semibold">¿No coincide con lo que tenés? Corregilo</summary>
        <p className="mt-2 mb-4 text-xs text-tenue">Escribí lo que tenés de verdad ahora. La cuenta sigue desde ahí y lo anterior no se vuelve a sumar.</p>
        <CuantoTengo actual={{ efectivo: h.efectivo, mercadopago: h.mercadopago, credito: h.credito }} cuotas={h.cuotas} />
      </details>

      <section className="panel">
        <h2 className="titulo-panel">Qué lo movió desde el {diaYMes(h.desde)}</h2>
        {conMedio.length === 0 ? (
          <p className="text-sm text-tenue">Nada todavía. <Link href="/cargar" className="text-marca hover:underline">Cargá un gasto</Link> o <Link href="/cargar?tipo=ingreso" className="text-marca hover:underline">un ingreso</Link>.</p>
        ) : (
          <ul>{conMedio.slice(0, 60).map((f) => <FilaDeHaber key={f.id} f={fila(f)} />)}</ul>
        )}
        {conMedio.length > 60 && <p className="mt-3 text-xs text-tenue">Se muestran los últimos 60. El resto está en <Link href="/movimientos" className="text-marca hover:underline">Movimientos</Link>.</p>}
      </section>

      {planilla}
    </div>
  );
}

/** El debe y haber que trajo de su planilla, mes a mes. */
function MesesDePlanilla({ meses, otro }: { meses: MesDePlanilla[]; otro: string }) {
  const suma = (k: "entro" | "salio") => meses.reduce((s, m) => s + m[k], 0);
  return (
    <section className="panel">
      <h2 className="titulo-panel">Tu debe y haber de {meses[0].periodo.slice(0, 4)}</h2>
      <table className="w-full text-xs sm:text-sm">
        <thead>
          <tr className="text-right text-xs text-tenue">
            <th className="py-2 text-left font-medium">Mes</th><th className="py-2 font-medium">Entró</th><th className="py-2 font-medium">Salió</th><th className="py-2 font-medium">Quedó</th>
          </tr>
        </thead>
        <tbody>
          {meses.map((m) => (
            <tr key={m.periodo} className="fila-tabla text-right">
              <td className="py-2.5 text-left"><Link href={`/personales?mes=${m.periodo}`} className="inline-block first-letter:uppercase hover:text-marca">{nombreMes(m.periodo).split(" ")[0]}</Link></td>
              <td className="cifra py-2.5">{plata(m.entro)}</td>
              <td className="cifra py-2.5">{plata(m.salio)}</td>
              <td className={`cifra py-2.5 font-medium ${m.saldo < 0 ? "text-acento" : ""}`}>{plata(m.saldo)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="text-right font-semibold">
            <td className="pt-3 text-left">Total</td><td className="cifra pt-3">{plata(suma("entro"))}</td><td className="cifra pt-3">{plata(suma("salio"))}</td><td className="cifra pt-3">{plata(meses.at(-1)!.saldo)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="mt-3 text-xs leading-relaxed text-tenue">«Entró» incluye lo que te transfirió {otro} y «Salió», entero lo de la casa que pagaste vos. Lo que guardaste en reservas y dólares cuenta como salida, igual que en tu planilla. Es historia: no cambia lo que tenés hoy.</p>
    </section>
  );
}

function Renglon({ Icono, rotulo, detalle, valor, deuda = false }: { Icono: typeof Banknote; rotulo: string; detalle: string; valor: number; deuda?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="flex min-w-0 items-center gap-3">
        <span className={`grid size-9 shrink-0 place-items-center rounded-full bg-superficie-2 ${deuda ? "text-acento" : "text-compartido"}`}><Icono className="size-[18px]" /></span>
        <span className="min-w-0">
          <span className="block font-medium">{rotulo}</span>
          <span className="block text-xs text-tenue">{detalle}</span>
        </span>
      </dt>
      <dd className={`cifra shrink-0 text-lg font-semibold ${deuda || valor < 0 ? "text-acento" : ""}`}>{plata(valor)}</dd>
    </div>
  );
}
