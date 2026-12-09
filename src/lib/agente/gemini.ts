import { DECLARACIONES, ejecutar, type Contexto } from "./herramientas";

/**
 * El agente: Gemini (nivel gratuito) con herramientas que calculan sobre la base.
 * La clave va en GEMINI_API_KEY (Vercel o .env.local); el modelo, opcional, en GEMINI_MODEL.
 */

export interface Mensaje {
  rol: "usuario" | "agente";
  texto: string;
}

type Parte = { text?: string; thought?: boolean; functionCall?: { id?: string; name: string; args?: Record<string, unknown> }; [k: string]: unknown };
type Contenido = { role: "user" | "model"; parts: Parte[] };

const URL_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_VUELTAS = 6;

export class ErrorAgente extends Error {}

export const agenteDisponible = () => Boolean(process.env.GEMINI_API_KEY);

function instrucciones(quien: string, otro: string, hoy: string): string {
  return `Sos el asistente de Linguini, la app de gastos de ${quien}. Hablás en español rioplatense, de vos, corto y claro.
Hoy es ${hoy}. El mes en curso todavía no terminó: avisalo si lo comparás con meses completos.
Todo lo que ves es desde el lado de ${quien}: sus gastos personales más su parte de lo que comparte con ${otro}.

Reglas:
- Los números salen SIEMPRE de las herramientas. Nunca inventes ni estimes montos; si no hay datos, decilo.
- Podés llamar varias herramientas antes de responder. Para "por qué subió", compará el mes contra los anteriores con comparar_meses y nombrá los comercios que explican la diferencia.
- "Delivery" es la categoría "Comida afuera y delivery". "Sin categoría" son gastos que todavía no se clasificaron.
- Montos en pesos con punto de miles y sin decimales: $ 12.345. Meses por su nombre: "noviembre", no "2026-11".
- Respondé en 2 a 6 frases o una lista corta. Podés usar **negrita** y listas con "- ". Nada de tablas.
- Solo hablás de los gastos de la app. Si te piden otra cosa, decí amablemente que no podés.`;
}

/**
 * Modelos a probar, en orden. Los "latest" y los más nuevos a veces no responden en el nivel gratuito:
 * si el primero falla o tarda, la charla sigue con el siguiente. GEMINI_MODEL fija uno.
 */
const modelos = () => (process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : ["gemini-3.5-flash-lite", "gemini-3.5-flash"]);

/** Error en el que vale la pena probar con otro modelo (no responde, no existe, se cayó). */
class ErrorDeModelo extends ErrorAgente {}

async function llamar(contenidos: Contenido[], sistema: string, modelo: string): Promise<Contenido> {
  const clave = process.env.GEMINI_API_KEY;
  if (!clave) throw new ErrorAgente("Falta la clave de Gemini (GEMINI_API_KEY).");
  const r = await fetch(`${URL_BASE}/${modelo}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": clave },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sistema }] },
      contents: contenidos,
      tools: [{ functionDeclarations: DECLARACIONES }],
      generationConfig: { temperature: 0.3, thinkingConfig: { thinkingLevel: "low" } },
    }),
    signal: AbortSignal.timeout(30_000),
  }).catch((e: Error) => {
    throw new ErrorDeModelo(e.name === "TimeoutError" ? "Gemini tardó demasiado en responder. Probá de nuevo." : "No se pudo conectar con Gemini.");
  });
  if (r.status === 429) throw new ErrorAgente("Se llegó al límite gratis de Gemini por ahora. Probá de nuevo en un minuto.");
  if (!r.ok) {
    const detalle = await r.text().catch(() => "");
    console.error("Gemini", modelo, r.status, detalle.slice(0, 500));
    const Clase = r.status === 404 || r.status >= 500 ? ErrorDeModelo : ErrorAgente;
    throw new Clase(`Gemini respondió con un error (${r.status}).`);
  }
  const datos = await r.json();
  const contenido = datos.candidates?.[0]?.content as Contenido | undefined;
  if (!contenido?.parts?.length) throw new ErrorAgente("Gemini no devolvió respuesta. Probá preguntarlo de otra forma.");
  return { role: "model", parts: contenido.parts };
}

/** Responde una pregunta con el historial de la charla. */
export async function responder(historial: Mensaje[], ctx: Contexto & { quien: string; hoy: string }): Promise<string> {
  const sistema = instrucciones(ctx.quien, ctx.otro, ctx.hoy);
  const contenidos: Contenido[] = historial.map((m) => ({ role: m.rol === "usuario" ? "user" : "model", parts: [{ text: m.texto }] }));

  // el modelo se elige en la primera vuelta y no cambia: las firmas de razonamiento son de cada modelo
  const candidatos = modelos();
  let modelo = candidatos[0];
  for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
    let respuesta: Contenido | undefined;
    for (let n = 0; !respuesta; n++) {
      try {
        respuesta = await llamar(contenidos, sistema, modelo);
      } catch (e) {
        if (vuelta > 0 || !(e instanceof ErrorDeModelo) || n + 1 >= candidatos.length) throw e;
        modelo = candidatos[n + 1];
      }
    }
    if (process.env.LINGUINI_DEBUG_AGENTE) console.log("vuelta", vuelta, modelo, JSON.stringify(respuesta.parts.map((p) => p.functionCall ?? (p.text ? "texto" : Object.keys(p)))));
    // se devuelve tal cual (con sus firmas de razonamiento) para la próxima vuelta
    contenidos.push(respuesta);
    const llamadas = respuesta.parts.filter((p) => p.functionCall);
    if (!llamadas.length) {
      const texto = respuesta.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("").trim();
      if (!texto) throw new ErrorAgente("Gemini no devolvió texto. Probá preguntarlo de otra forma.");
      return texto;
    }
    const resultados: Parte[] = [];
    for (const { functionCall: fc } of llamadas) {
      const resultado = await ejecutar(fc!.name, fc!.args ?? {}, ctx);
      resultados.push({ functionResponse: { ...(fc!.id ? { id: fc!.id } : {}), name: fc!.name, response: { resultado } } });
    }
    contenidos.push({ role: "user", parts: resultados });
  }
  throw new ErrorAgente("La pregunta necesitó demasiados pasos. Probá hacerla más concreta.");
}
