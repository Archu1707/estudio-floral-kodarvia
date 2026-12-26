const P0 = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });
const P2 = new Intl.NumberFormat("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const N = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

export const SIN_DATOS = "Sin datos";
const conSigno = (v: number, texto: string) => (v < 0 ? `−$${texto}` : `$${texto}`);

/** Pesos sin centavos, salvo que se pidan. null siempre es «Sin datos», nunca cero. */
export const pesos = (v: number | null, centavos = false) =>
  v === null
    ? SIN_DATOS
    : !Number.isFinite(v)
      ? "—"
      : conSigno(Math.abs(v) < 0.005 ? 0 : v, (centavos ? P2 : P0).format(Math.abs(v)));
export const pct = (v: number | null) =>
  v === null ? SIN_DATOS : `${v <= -0.05 ? "−" : ""}${Math.abs(v).toFixed(1)}\u00a0%`;
export const numero = (v: number) => N.format(v);
export const diferencia = (v: number, f: (n: number) => string) => (v > 0.005 ? `+${f(v)}` : f(v));

const PLURAL: Record<string, string> = { tallo: "tallos", pieza: "piezas" };
/** «1 tallo», «28 piezas», «3.8 m» */
export const conUnidad = (v: number, unidad: string) =>
  `${numero(v)} ${v === 1 ? unidad : (PLURAL[unidad] ?? unidad)}`;
