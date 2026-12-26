import { buscar, consumoDeReceta, contextoDe, cotizarEncargo, resumenCierre } from "./calculo";
import { mesDe, sumarMeses } from "./fechas";
import type { Entidades, Estado } from "./tipos";

/**
 * Regla única del panel: solo se factura lo Cerrado, y cada encargo cuenta en el mes de su boda.
 * Los porcentajes sin base son null y la pantalla los escribe como «Sin datos».
 */
export interface MargenTipo {
  recetaId: string;
  nombre: string;
  piezas: number;
  ingreso: number;
  costo: number;
  margen: number;
  margenPct: number | null;
}
export interface DesvioInsumo {
  insumoId: string;
  nombre: string;
  previsto: number;
  real: number;
  diferencia: number;
  diferenciaPct: number | null;
}
export interface Metricas {
  cerrados: number;
  facturacion: number | null;
  insumosPrevisto: number | null;
  insumosReal: number | null;
  manoObraPrevista: number | null;
  manoObraReal: number | null;
  montaje: number | null;
  ajustes: number | null;
  costoPrevisto: number | null;
  costoReal: number | null;
  margenPrevisto: number | null;
  margenReal: number | null;
  margenPrevistoPct: number | null;
  margenRealPct: number | null;
  horasPrevistas: number | null;
  horasReales: number | null;
  porTipo: MargenTipo[];
  desvios: DesvioInsumo[];
  porEstado: { estado: Estado; cantidad: number }[];
  encargos: number;
}

const ESTADOS: Estado[] = [
  "Cotizado",
  "Confirmado",
  "En producción",
  "Montado",
  "Cerrado",
  "Cancelado",
];

const MONTAJE = "montaje";

export function calcularMetricas(ent: Entidades, meses: string[]): Metricas {
  const delPeriodo = ent.encargos.filter((e) => meses.includes(mesDe(e.fechaEvento)));
  const cerrados = delPeriodo.filter((e) => e.estado === "Cerrado" && e.cierre);
  const tipos = new Map<string, MargenTipo>();
  const desvios = new Map<string, DesvioInsumo>();
  let ingreso = 0,
    insP = 0,
    insR = 0,
    moP = 0,
    moR = 0,
    mon = 0,
    aj = 0,
    hP = 0,
    hR = 0;

  for (const e of cerrados) {
    const ctx = contextoDe(e, ent);
    const r = resumenCierre(e, ent, e.cierre!);
    const q = cotizarEncargo(e, ent);
    ingreso += r.ingreso;
    aj += r.ajustes;
    hP += r.horasPrevistas;
    hR += r.horasReales;
    moP += r.manoObra.previsto;
    moR += r.manoObra.real;
    mon += r.montaje;
    for (const f of r.filas) {
      insP += f.previsto;
      insR += f.real;
      const d = desvios.get(f.id) ?? {
        insumoId: f.id,
        nombre: f.nombre,
        previsto: 0,
        real: 0,
        diferencia: 0,
        diferenciaPct: null,
      };
      d.previsto += f.previsto;
      d.real += f.real;
      desvios.set(f.id, d);
    }
    // El importe (incluido el complemento al mínimo), las horas reales y los ajustes se reparten entre
    // las piezas en proporción a lo previsto, para que la suma por tipo dé exactamente el total.
    for (const l of q.lineas) {
      const insumos = consumoDeReceta(
        buscar(ctx.recetas, l.recetaId),
        ctx.insumos,
        l.cantidad,
      ).reduce(
        (s, c) =>
          s +
          c.bruta * (e.cierre!.preciosReales[c.insumoId] ?? buscar(ctx.insumos, c.insumoId).precio),
        0,
      );
      const parteHoras = q.horas ? l.horas / q.horas : 1 / q.lineas.length;
      const t = tipos.get(l.recetaId) ?? {
        recetaId: l.recetaId,
        nombre: l.nombre,
        piezas: 0,
        ingreso: 0,
        costo: 0,
        margen: 0,
        margenPct: null,
      };
      t.piezas += l.cantidad;
      t.ingreso += l.importe + (l.importe / q.subtotal) * q.ajusteMinimo;
      t.costo +=
        insumos + r.manoObra.real * parteHoras + r.ajustes * (l.costo / (q.costo - q.montajeCosto));
      tipos.set(l.recetaId, t);
    }
    if (q.montajePrecio || q.montajeCosto) {
      const t = tipos.get(MONTAJE) ?? {
        recetaId: MONTAJE,
        nombre: "Montaje y retiro",
        piezas: 0,
        ingreso: 0,
        costo: 0,
        margen: 0,
        margenPct: null,
      };
      t.piezas += 1;
      t.ingreso += q.montajePrecio;
      t.costo += q.montajeCosto;
      tipos.set(MONTAJE, t);
    }
  }

  const hay = cerrados.length > 0;
  const si = (v: number) => (hay ? v : null);
  const parte = (m: number) => (ingreso > 0 ? (m / ingreso) * 100 : null);
  const costoP = insP + moP + mon,
    costoR = insR + moR + mon + aj;
  for (const t of tipos.values()) {
    t.margen = t.ingreso - t.costo;
    t.margenPct = t.ingreso ? (t.margen / t.ingreso) * 100 : null;
  }
  for (const d of desvios.values()) {
    d.diferencia = d.real - d.previsto;
    d.diferenciaPct = d.previsto ? (d.diferencia / d.previsto) * 100 : null;
  }

  return {
    cerrados: cerrados.length,
    facturacion: si(ingreso),
    insumosPrevisto: si(insP),
    insumosReal: si(insR),
    manoObraPrevista: si(moP),
    manoObraReal: si(moR),
    montaje: si(mon),
    ajustes: si(aj),
    costoPrevisto: si(costoP),
    costoReal: si(costoR),
    margenPrevisto: si(ingreso - costoP),
    margenReal: si(ingreso - costoR),
    margenPrevistoPct: parte(ingreso - costoP),
    margenRealPct: parte(ingreso - costoR),
    horasPrevistas: si(hP),
    horasReales: si(hR),
    porTipo: [...tipos.values()].sort((a, b) => b.margen - a.margen),
    desvios: [...desvios.values()]
      .filter((d) => Math.abs(d.diferencia) > 0.005)
      .sort((a, b) => Math.abs(b.diferencia) - Math.abs(a.diferencia))
      .slice(0, 5),
    porEstado: ESTADOS.map((estado) => ({
      estado,
      cantidad: delPeriodo.filter((e) => e.estado === estado).length,
    })),
    encargos: delPeriodo.length,
  };
}

export const ultimosMeses = (hasta: string, n = 6) =>
  Array.from({ length: n }, (_, i) => sumarMeses(hasta, i - n + 1));

export const serieMensual = (ent: Entidades, hasta: string) =>
  ultimosMeses(hasta).map((mes) => {
    const m = calcularMetricas(ent, [mes]);
    return { mes, facturado: m.facturacion, costoReal: m.costoReal, encargos: m.encargos };
  });
