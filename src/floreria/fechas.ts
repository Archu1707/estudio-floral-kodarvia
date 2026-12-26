import { ZONA_HORARIA } from "./config";

/** Fechas de calendario como texto AAAA-MM-DD; se operan en UTC para que el horario de verano no mueva días. */
const aUTC = (f: string) => {
  const [a, m, d] = f.split("-").map(Number);
  return Date.UTC(a!, m! - 1, d!);
};
const deUTC = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const DIA = 86_400_000;

const PARTES = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
/** Día del calendario del estudio en ese instante. */
export const fechaLocal = (d: Date): string => {
  const p = Object.fromEntries(PARTES.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p["year"]}-${p["month"]}-${p["day"]}`;
};
export const hoy = () => fechaLocal(new Date());

export const esFecha = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(aUTC(v)) &&
  deUTC(aUTC(v)) === v;

export const sumarDias = (f: string, n: number) => deUTC(aUTC(f) + n * DIA);
export const diasEntre = (desde: string, hasta: string) =>
  Math.round((aUTC(hasta) - aUTC(desde)) / DIA);
/** 0 = lunes … 6 = domingo */
export const diaSemana = (f: string) => (new Date(aUTC(f)).getUTCDay() + 6) % 7;
export const lunesDe = (f: string) => sumarDias(f, -diaSemana(f));
export const mesDe = (f: string) => f.slice(0, 7);
export const sumarMeses = (mes: string, n: number) => {
  const [a, m] = mes.split("-").map(Number);
  return deUTC(Date.UTC(a!, m! - 1 + n, 1)).slice(0, 7);
};

const fmt = (o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", ...o });
const LARGA = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const CORTA = fmt({ day: "numeric", month: "short" });
const DIA_MES = fmt({ weekday: "long", day: "numeric", month: "long" });
const MES = fmt({ month: "long", year: "numeric" });
const MES_CORTO = fmt({ month: "short" });

export const fechaLarga = (f: string) => LARGA.format(aUTC(f));
export const fechaCorta = (f: string) => CORTA.format(aUTC(f));
export const diaYMes = (f: string) => DIA_MES.format(aUTC(f)).replace(",", "");
export const nombreMes = (m: string) => MES.format(aUTC(`${m}-01`));
export const mesCorto = (m: string) => MES_CORTO.format(aUTC(`${m}-01`));
export const semanaTexto = (lunes: string) =>
  `${fechaCorta(lunes)} al ${fechaCorta(sumarDias(lunes, 6))}`;
export const momento = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", {
    timeZone: ZONA_HORARIA,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
