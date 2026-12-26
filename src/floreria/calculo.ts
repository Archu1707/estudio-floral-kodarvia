import { lunesDe } from "./fechas";
import type {
  Cierre,
  Costeo,
  Encargo,
  Entidades,
  Insumo,
  Pieza,
  Receta,
  UnidadInventario,
  UnidadReceta,
} from "./tipos";

/* ---------- Unidades ---------- */

const FACTORES: Record<UnidadInventario, Partial<Record<UnidadReceta, number>>> = {
  tallo: { tallo: 1, docena: 12 },
  pieza: { pieza: 1, docena: 12 },
  m: { m: 1, cm: 0.01 },
  kg: { kg: 1, g: 0.001 },
};

export const unidadesPara = (u: UnidadInventario): UnidadReceta[] => [
  ...(Object.keys(FACTORES[u]) as UnidadReceta[]),
  "paquete",
];

/** Pasa una cantidad de la unidad en que se escribe la receta a la unidad en que se compra. */
export function aInventario(cantidad: number, unidad: UnidadReceta, insumo: Insumo): number {
  const factor = unidad === "paquete" ? insumo.paquete : FACTORES[insumo.unidad][unidad];
  if (factor === undefined) throw new Error(`${insumo.nombre} no se puede medir en «${unidad}»`);
  return cantidad * factor;
}

/* ---------- Costeo ---------- */

export interface Contexto {
  insumos: Insumo[];
  recetas: Receta[];
  costeo: Costeo;
}

export const buscar = <T extends { id: string }>(lista: T[], id: string): T => {
  const x = lista.find((e) => e.id === id);
  if (!x) throw new Error(`No existe «${id}»`);
  return x;
};

/** Un encargo confirmado se calcula siempre con lo que quedó congelado; uno cotizado, con el catálogo vigente. */
export const contextoDe = (e: Encargo, ent: Entidades): Contexto => e.congelado ?? ent;

export interface Consumo {
  insumoId: string;
  neta: number;
  bruta: number;
  costo: number;
}

export function consumoDeReceta(receta: Receta, insumos: Insumo[], piezas = 1): Consumo[] {
  return receta.lineas.map((linea) => {
    const insumo = buscar(insumos, linea.insumoId);
    const neta = aInventario(linea.cantidad * piezas, linea.unidad, insumo);
    const conMerma = 1 - insumo.mermaPct / 100;
    return {
      insumoId: insumo.id,
      neta,
      bruta: neta / conMerma,
      costo: (neta * insumo.precio) / conMerma,
    };
  });
}

const suma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Σ(cantidad·precio/(1−merma)) + horas·tarifa */
export function costoPieza(receta: Receta, ctx: Pick<Contexto, "insumos" | "costeo">): number {
  return (
    suma(consumoDeReceta(receta, ctx.insumos).map((c) => c.costo)) +
    receta.horas * ctx.costeo.tarifaHora
  );
}

export const precioSugerido = (costo: number, margenPct: number) =>
  Math.round(Number((costo / (1 - margenPct / 100) / 10).toFixed(6))) * 10;

export interface LineaCotizada {
  piezaId: string;
  recetaId: string;
  nombre: string;
  cantidad: number;
  costoUnitario: number;
  precioUnitario: number;
  costo: number;
  importe: number;
  horas: number;
}
export interface Cotizacion {
  lineas: LineaCotizada[];
  insumos: Consumo[];
  costoInsumos: number;
  horas: number;
  manoObra: number;
  montajeCosto: number;
  costo: number;
  /** Suma de piezas, sin montaje. */
  subtotal: number;
  montajePrecio: number;
  ajusteMinimo: number;
  total: number;
  anticipo: number;
  margen: number;
  margenPct: number;
}

export function acumular(consumos: Consumo[]): Consumo[] {
  const m = new Map<string, Consumo>();
  for (const c of consumos) {
    const a = m.get(c.insumoId);
    if (a) {
      a.neta += c.neta;
      a.bruta += c.bruta;
      a.costo += c.costo;
    } else m.set(c.insumoId, { ...c });
  }
  return [...m.values()];
}

export function cotizar(
  piezas: Pick<Pieza, "id" | "recetaId" | "cantidad">[],
  ctx: Contexto,
): Cotizacion {
  const consumos: Consumo[] = [];
  const lineas = piezas.map((p): LineaCotizada => {
    const receta = buscar(ctx.recetas, p.recetaId);
    consumos.push(...consumoDeReceta(receta, ctx.insumos, p.cantidad));
    const costoUnitario = costoPieza(receta, ctx);
    const precioUnitario = precioSugerido(costoUnitario, receta.margenPct);
    return {
      piezaId: p.id,
      recetaId: p.recetaId,
      nombre: receta.nombre,
      cantidad: p.cantidad,
      costoUnitario,
      precioUnitario,
      costo: costoUnitario * p.cantidad,
      importe: precioUnitario * p.cantidad,
      horas: receta.horas * p.cantidad,
    };
  });
  const insumos = acumular(consumos);
  const costoInsumos = suma(insumos.map((c) => c.costo));
  const horas = suma(lineas.map((l) => l.horas));
  const manoObra = horas * ctx.costeo.tarifaHora;
  const { montajeCosto, montajePrecio, minimoEncargo } = ctx.costeo;
  const costo = costoInsumos + manoObra + montajeCosto;
  const subtotal = suma(lineas.map((l) => l.importe));
  const total = Math.max(subtotal + montajePrecio, minimoEncargo);
  return {
    lineas,
    insumos,
    costoInsumos,
    horas,
    manoObra,
    montajeCosto,
    costo,
    subtotal,
    montajePrecio,
    total,
    ajusteMinimo: total - subtotal - montajePrecio,
    anticipo: Math.round(total * ctx.costeo.anticipoPct) / 100,
    margen: total - costo,
    margenPct: ((total - costo) / total) * 100,
  };
}

export const cotizarEncargo = (e: Encargo, ent: Entidades) => cotizar(e.piezas, contextoDe(e, ent));

/* ---------- Compras de la semana ---------- */

const redondeoArriba = (x: number) => Math.ceil(Number(x.toFixed(6)));

export interface LineaCompra {
  insumo: Insumo;
  /** Unidades de inventario que piden las bodas activas, con merma. */
  unidades: number;
  /** Lo mismo, redondeado hacia arriba a paquetes completos. */
  paquetes: number;
  faltan: number;
  comprado: boolean;
  precioReal: number | null;
  estimado: number;
  /** Unidades compradas esta semana, en paquetes completos. */
  compradas: number;
  /** Con merma: lo que piden las piezas sin armar y lo que ya se fue en las armadas. */
  apartadas: number;
  usadas: number;
}

const ACTIVOS = ["Confirmado", "En producción"];
/** Lo ya montado también gastó paquetes de esa semana, así que cuenta al revisar si lo comprado alcanza. */
const CON_CONSUMO = [...ACTIVOS, "Montado", "Cerrado"];

const deSemana = (ent: Entidades, semana: string, estados: string[]) =>
  ent.encargos.filter((e) => estados.includes(e.estado) && lunesDe(e.fechaEvento) === semana);

export const encargosDeSemana = (ent: Entidades, semana: string) => deSemana(ent, semana, ACTIVOS);

function necesidad(ent: Entidades, semana: string, estados: string[]): Map<string, number> {
  const todos = deSemana(ent, semana, estados).flatMap((e) => cotizarEncargo(e, ent).insumos);
  return new Map(acumular(todos).map((c) => [c.insumoId, c.bruta]));
}

export const insumoVigente = (ent: Entidades, id: string): Insumo =>
  ent.insumos.find((i) => i.id === id) ??
  ent.encargos.flatMap((e) => e.congelado?.insumos ?? []).find((i) => i.id === id) ??
  buscar(ent.insumos, id);

/** Lo gastado sale de las unidades contadas en Producción; no se guarda en ningún contador aparte. */
function usoDeSemana(ent: Entidades, semana: string): Map<string, number> {
  const todos = deSemana(ent, semana, CON_CONSUMO).flatMap((e) => {
    const ctx = contextoDe(e, ent);
    return e.piezas.flatMap((p) =>
      consumoDeReceta(buscar(ctx.recetas, p.recetaId), ctx.insumos, p.hechas),
    );
  });
  return new Map(acumular(todos).map((c) => [c.insumoId, c.bruta]));
}

export function listaDeCompras(ent: Entidades, semana: string): LineaCompra[] {
  const uso = usoDeSemana(ent, semana);
  const consumoTotal = necesidad(ent, semana, CON_CONSUMO);
  return [...necesidad(ent, semana, ACTIVOS)]
    .map(([id, unidades]) => {
      const insumo = insumoVigente(ent, id);
      const compra = ent.compras.find((c) => c.semana === semana && c.insumoId === id);
      const paquetes = redondeoArriba(unidades / insumo.paquete);
      const requeridos = redondeoArriba(consumoTotal.get(id)! / insumo.paquete);
      const faltan = Math.min(paquetes, Math.max(0, requeridos - (compra?.paquetes ?? 0)));
      const precioReal = compra?.precioReal ?? null;
      return {
        insumo,
        unidades,
        paquetes,
        faltan,
        comprado: faltan === 0,
        precioReal,
        estimado: paquetes * insumo.paquete * (precioReal ?? insumo.precio),
        compradas: (compra?.paquetes ?? 0) * insumo.paquete,
        apartadas: Math.max(0, consumoTotal.get(id)! - (uso.get(id) ?? 0)),
        usadas: uso.get(id) ?? 0,
      };
    })
    .sort((a, b) => a.insumo.nombre.localeCompare(b.insumo.nombre, "es"));
}

export function paquetesRequeridos(ent: Entidades, semana: string, insumoId: string): number {
  const unidades = necesidad(ent, semana, CON_CONSUMO).get(insumoId) ?? 0;
  return redondeoArriba(unidades / insumoVigente(ent, insumoId).paquete);
}

/** Insumos que todavía no están comprados para poder armar esta pieza. */
export function faltantesDePieza(ent: Entidades, e: Encargo, p: Pieza): LineaCompra[] {
  const usa = new Set(buscar(contextoDe(e, ent).recetas, p.recetaId).lineas.map((l) => l.insumoId));
  return listaDeCompras(ent, lunesDe(e.fechaEvento)).filter(
    (l) => usa.has(l.insumo.id) && !l.comprado,
  );
}

export interface RenglonCubeta {
  insumo: Insumo;
  /** Tallos o unidades que lleva la boda completa y las que faltan poner, sin merma. */
  total: number;
  restan: number;
}
/** La hoja que va pegada en la cubeta de cada boda. */
export function hojaDeCubeta(e: Encargo, ent: Entidades): RenglonCubeta[] {
  const ctx = contextoDe(e, ent);
  const consumo = (unidades: (p: Pieza) => number) =>
    acumular(
      e.piezas.flatMap((p) =>
        consumoDeReceta(buscar(ctx.recetas, p.recetaId), ctx.insumos, unidades(p)),
      ),
    );
  const restan = consumo((p) => p.cantidad - p.hechas);
  return consumo((p) => p.cantidad).map((c) => ({
    insumo: buscar(ctx.insumos, c.insumoId),
    total: c.neta,
    restan: Number(buscarConsumo(restan, c.insumoId).toFixed(6)),
  }));
}
const buscarConsumo = (xs: Consumo[], id: string) => xs.find((c) => c.insumoId === id)?.neta ?? 0;

/* ---------- Cierre ---------- */

export interface FilaCierre {
  id: string;
  nombre: string;
  detalle: string;
  previsto: number;
  real: number;
  diferencia: number;
  diferenciaPct: number | null;
}
export interface ResumenCierre {
  filas: FilaCierre[];
  manoObra: FilaCierre;
  /** Costo fijo por evento; si salió distinto se registra como ajuste. */
  montaje: number;
  ajustes: number;
  ingreso: number;
  costoPrevisto: number;
  costoReal: number;
  margenPrevisto: number;
  margenReal: number;
  margenPrevistoPct: number;
  margenRealPct: number;
  horasPrevistas: number;
  horasReales: number;
}

const fila = (
  id: string,
  nombre: string,
  detalle: string,
  previsto: number,
  real: number,
): FilaCierre => ({
  id,
  nombre,
  detalle,
  previsto,
  real,
  diferencia: real - previsto,
  diferenciaPct: previsto ? ((real - previsto) / previsto) * 100 : null,
});

export function resumenCierre(
  e: Encargo,
  ent: Entidades,
  c: Pick<Cierre, "preciosReales" | "horasReales" | "ajustes">,
): ResumenCierre {
  const ctx = contextoDe(e, ent);
  const q = cotizar(e.piezas, ctx);
  const filas = q.insumos.map((x) => {
    const i = buscar(ctx.insumos, x.insumoId);
    return fila(i.id, i.nombre, i.unidad, x.costo, x.bruta * (c.preciosReales[i.id] ?? i.precio));
  });
  const manoObra = fila(
    "mano-obra",
    "Mano de obra",
    "h",
    q.manoObra,
    c.horasReales * ctx.costeo.tarifaHora,
  );
  const ajustes = suma(c.ajustes.map((a) => a.monto));
  const costoReal = suma(filas.map((f) => f.real)) + manoObra.real + q.montajeCosto + ajustes;
  return {
    filas,
    manoObra,
    montaje: q.montajeCosto,
    ajustes,
    ingreso: q.total,
    costoPrevisto: q.costo,
    costoReal,
    margenPrevisto: q.total - q.costo,
    margenReal: q.total - costoReal,
    margenPrevistoPct: q.margenPct,
    margenRealPct: ((q.total - costoReal) / q.total) * 100,
    horasPrevistas: q.horas,
    horasReales: c.horasReales,
  };
}
