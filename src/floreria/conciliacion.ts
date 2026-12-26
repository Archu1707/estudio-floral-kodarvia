import { cotizarEncargo, resumenCierre } from "./calculo";
import { fotoDe } from "./comandos";
import { mesDe } from "./fechas";
import { calcularMetricas } from "./metricas";
import type { Entidades, Estado, Snapshot } from "./tipos";

/* ---------- Exportación ---------- */

/** Una fila por encargo del periodo. Lo que no aplica va vacío (null), nunca en cero. */
export interface FilaExportada {
  id: string;
  pareja: string;
  salon: string;
  fechaEvento: string;
  estado: Estado;
  importe: number | null;
  costoPrevisto: number | null;
  costoReal: number | null;
  margenReal: number | null;
  horasReales: number | null;
}

export function filasDeExportacion(ent: Entidades, meses: string[]): FilaExportada[] {
  return ent.encargos
    .filter((e) => meses.includes(mesDe(e.fechaEvento)))
    .sort((a, b) => (a.fechaEvento < b.fechaEvento ? -1 : 1))
    .map((e) => {
      const q = e.piezas.length ? cotizarEncargo(e, ent) : null;
      const r = e.cierre ? resumenCierre(e, ent, e.cierre) : null;
      return {
        id: e.id,
        pareja: e.pareja,
        salon: e.salon,
        fechaEvento: e.fechaEvento,
        estado: e.estado,
        importe: q?.total ?? null,
        costoPrevisto: q?.costo ?? null,
        costoReal: r?.costoReal ?? null,
        margenReal: r?.margenReal ?? null,
        horasReales: r?.horasReales ?? null,
      };
    });
}

const COLUMNAS: [keyof FilaExportada, string][] = [
  ["id", "Encargo"],
  ["pareja", "Pareja"],
  ["salon", "Salón"],
  ["fechaEvento", "Fecha del evento"],
  ["estado", "Estado"],
  ["importe", "Importe"],
  ["costoPrevisto", "Costo previsto"],
  ["costoReal", "Costo real"],
  ["margenReal", "Margen real"],
  ["horasReales", "Horas reales"],
];

const celda = (v: string | number | null) => {
  if (v === null) return "";
  if (typeof v === "number") return String(Number(v.toFixed(2)));
  // Una planilla no debe ejecutar como fórmula un nombre que empiece con = + - @
  const texto = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
};

export const aCsv = (filas: FilaExportada[]) =>
  [COLUMNAS.map(([, t]) => t), ...filas.map((f) => COLUMNAS.map(([k]) => celda(f[k])))]
    .map((r) => r.join(","))
    .join("\r\n");

/* ---------- Conciliación ---------- */

export interface Comparacion {
  concepto: string;
  tipo: "pesos" | "conteo" | "texto";
  a: number | string | null;
  b: number | string | null;
  coincide: boolean;
}

const comparar = (
  concepto: string,
  tipo: Comparacion["tipo"],
  a: Comparacion["a"],
  b: Comparacion["b"],
): Comparacion => ({
  concepto,
  tipo,
  a,
  b,
  coincide: typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 0.01 : a === b,
});

/** El panel contra la suma de las filas que se exportan con el mismo filtro de meses. */
export function conciliarPanel(ent: Entidades, meses: string[]): Comparacion[] {
  const m = calcularMetricas(ent, meses);
  const filas = filasDeExportacion(ent, meses);
  const cerradas = filas.filter((f) => f.estado === "Cerrado");
  const total = (k: "importe" | "costoReal" | "margenReal") =>
    cerradas.length ? cerradas.reduce((s, f) => s + (f[k] ?? 0), 0) : null;
  return [
    comparar("Facturación", "pesos", m.facturacion, total("importe")),
    comparar("Costo real", "pesos", m.costoReal, total("costoReal")),
    comparar("Margen real", "pesos", m.margenReal, total("margenReal")),
    ...m.porEstado
      .filter((x) => x.cantidad || filas.some((f) => f.estado === x.estado))
      .map((x) =>
        comparar(x.estado, "conteo", x.cantidad, filas.filter((f) => f.estado === x.estado).length),
      ),
  ];
}

const SEGUIDOS = [
  ["Estado", "estado", "texto"],
  ["Importe", "importe", "pesos"],
  ["Anticipo", "anticipo", "pesos"],
  ["Costo real", "costoReal", "pesos"],
] as const;

/**
 * Rehace el caso desde sus eventos y suma lo que movió cada uno. Parte de la confirmación si la hay,
 * porque antes de congelarse el importe también se mueve con el catálogo. null cuando el encargo no tiene eventos (antecedentes de la semilla o datos de la versión 1).
 */
export function reconstruirCaso(snap: Snapshot, encargoId: string): Comparacion[] | null {
  const todos = snap.eventos.filter((e) => e.entidadId === encargoId);
  const desde = todos.findIndex((e) => e.tipo === "EncargoConfirmado");
  const eventos = todos.slice(Math.max(desde, 0));
  const ficha = fotoDe(snap.entidades, encargoId);
  if (!eventos.length || !ficha) return null;
  return SEGUIDOS.map(([concepto, campo, tipo]) => {
    if (tipo === "texto")
      return comparar(concepto, tipo, eventos.at(-1)!.despues[campo] ?? null, ficha[campo] ?? null);
    const n = (v: unknown) => (typeof v === "number" ? v : 0);
    const suma = eventos
      .slice(1)
      .reduce(
        (s, e) => s + n(e.despues[campo]) - n(e.antes?.[campo]),
        n(eventos[0]!.despues[campo]),
      );
    return comparar(concepto, tipo, suma, n(ficha[campo]));
  });
}
