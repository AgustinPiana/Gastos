const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** "2026-12-13" → "dom". Al mediodía UTC, así ningún huso horario lo corre de día. */
export const diaSemana = (iso: string) => DIAS[new Date(`${iso.slice(0, 10)}T12:00:00Z`).getUTCDay()];

/** "2026-12-13" → "dom 13/12" */
export const diaYFecha = (iso: string) => `${diaSemana(iso)} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
