import { Banknote, CreditCard, Smartphone } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Encabezado, nombreMes, plata } from "@/components/ui";
import { exigirAcceso } from "@/lib/acceso";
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
      {meses.length > 0 && <MesesDePlanilla meses={meses} />}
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
      {h.desde > hoy && (
        <p className="rounded-xl bg-marca/15 px-4 py-3 text-sm text-marca">
          Empieza a contar el {diaYMes(h.desde)}. Si ese día tenés otro monto, corregilo abajo.
        </p>
      )}

      <section className="panel">
        <p className="text-sm text-tenue">Tenés en total</p>
        <p className={`cifra mt-1 text-4xl font-semibold tracking-tight sm:text-6xl ${h.total < 0 ? "text-acento" : ""}`}>{plata(h.total)}</p>
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Dato Icono={Banknote} rotulo="Efectivo" valor={h.efectivo} />
          <Dato Icono={Smartphone} rotulo="Mercado Pago" valor={h.mercadopago} />
          <div className="col-span-2 rounded-xl bg-superficie-2 px-4 py-3 sm:col-span-1">
            <dt className="flex items-center gap-2 text-xs text-tenue"><CreditCard className="size-3.5 text-acento" />{h.credito < 0 ? "Crédito a favor" : "Debés de crédito"}</dt>
            <dd className={`cifra mt-1 text-lg font-semibold ${h.credito > 0 ? "text-acento" : ""}`}>{plata(Math.abs(h.credito))}</dd>
          </div>
        </dl>
        {h.credito > 0 && (
          <p className="mt-4 text-sm text-tenue">
            {neto >= 0 ? <>Si pagaras hoy todo el crédito, te quedarían <span className="cifra text-tinta">{plata(neto)}</span>.</>
              : <>Para pagar hoy todo el crédito te faltarían <span className="cifra text-acento">{plata(-neto)}</span>.</>}
          </p>
        )}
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
function MesesDePlanilla({ meses }: { meses: MesDePlanilla[] }) {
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
      <p className="mt-3 text-xs leading-relaxed text-tenue">Lo que guardaste en reservas y dólares cuenta como salida, igual que en tu planilla. Es historia: no cambia lo que tenés hoy.</p>
    </section>
  );
}

function Dato({ Icono, rotulo, valor }: { Icono: typeof Banknote; rotulo: string; valor: number }) {
  return (
    <div className="rounded-xl bg-superficie-2 px-4 py-3">
      <dt className="flex items-center gap-2 text-xs text-tenue"><Icono className="size-3.5 text-compartido" />{rotulo}</dt>
      <dd className={`cifra mt-1 text-lg font-semibold ${valor < 0 ? "text-acento" : ""}`}>{plata(valor)}</dd>
    </div>
  );
}
