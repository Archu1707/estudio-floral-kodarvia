import { unidadesPara } from "./calculo";
import { COSTEO } from "./catalogo";
import { SCHEMA_VERSION } from "./config";
import { esFecha, lunesDe } from "./fechas";
import type { Costeo, Encargo, Insumo, Receta, Snapshot, UnidadInventario } from "./tipos";

/** El contenido guardado o la copia no se puede usar. Nada se escribe cuando esto ocurre. */
export class DatosInvalidos extends Error {}

type Obj = Record<string, unknown>;
const falla = (donde: string, que: string): never => {
  throw new DatosInvalidos(`${donde}: ${que}`);
};
const pide = (ok: unknown, donde: string, que: string) => {
  if (!ok) falla(donde, que);
};
const obj = (v: unknown, donde: string): Obj =>
  v && typeof v === "object" && !Array.isArray(v)
    ? (v as Obj)
    : falla(donde, "se esperaba un objeto");
const lista = (v: unknown, donde: string): Obj[] =>
  Array.isArray(v)
    ? v.map((x, i) => obj(x, `${donde}[${i}]`))
    : falla(donde, "se esperaba una lista");
const texto = (o: Obj, k: string, donde: string) =>
  pide(typeof o[k] === "string" && o[k] !== "", donde, `falta «${k}»`);
const num = (o: Obj, k: string, donde: string, min = 0, max = Infinity) => {
  const v = o[k];
  pide(
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max,
    donde,
    `«${k}» no es un número válido`,
  );
};
const uno = (o: Obj, k: string, donde: string, valores: string[]) =>
  pide(valores.includes(o[k] as string), donde, `«${k}» tiene un valor desconocido`);
const nulo = (v: unknown) => v === null;
const unicos = (xs: Obj[], donde: string) =>
  pide(new Set(xs.map((x) => x["id"])).size === xs.length, donde, "hay ids repetidos");
const fecha = (o: Obj, k: string, donde: string) =>
  pide(
    typeof o[k] === "string" && !Number.isNaN(Date.parse(o[k] as string)),
    donde,
    `«${k}» no es una fecha`,
  );

const ROLES = ["Coordinación", "Taller", "Dirección"];
const ESTADOS = ["Cotizado", "Confirmado", "En producción", "Montado", "Cerrado", "Cancelado"];
const ETAPAS = ["Pendiente", "En Lista", "En proceso", "Montada"];
const CASI_100 = 99.999;

function catalogo(o: Obj, donde: string) {
  const insumos = lista(o["insumos"], `${donde}.insumos`);
  unicos(insumos, `${donde}.insumos`);
  for (const i of insumos) {
    const d = `insumo ${String(i["id"])}`;
    ["id", "nombre", "plural"].forEach((k) => texto(i, k, d));
    uno(i, "unidad", d, ["tallo", "pieza", "m", "kg"]);
    num(i, "precio", d);
    num(i, "mermaPct", d, 0, CASI_100);
    num(i, "paquete", d, 1e-6);
  }
  const recetas = lista(o["recetas"], `${donde}.recetas`);
  unicos(recetas, `${donde}.recetas`);
  for (const r of recetas) {
    const d = `receta ${String(r["id"])}`;
    ["id", "nombre"].forEach((k) => texto(r, k, d));
    num(r, "horas", d);
    num(r, "margenPct", d, 0, CASI_100);
    for (const l of lista(r["lineas"], d)) {
      const i = insumos.find((x) => x["id"] === l["insumoId"]);
      pide(i, d, `usa un insumo que no existe (${String(l["insumoId"])})`);
      num(l, "cantidad", d, 1e-9);
      uno(l, "unidad", d, unidadesPara(i!["unidad"] as UnidadInventario));
    }
  }
  const c = obj(o["costeo"], `${donde}.costeo`);
  num(c, "tarifaHora", "costeo");
  num(c, "minimoEncargo", "costeo", 1);
  num(c, "montajeCosto", "costeo");
  num(c, "montajePrecio", "costeo");
  num(c, "diasMinimos", "costeo");
  num(c, "anticipoPct", "costeo", 0, 100);
  return { insumos, recetas };
}

/** Comprueba forma, rangos y referencias. Devuelve el mismo dato ya tipado o lanza DatosInvalidos. */
export function validar(v: unknown): Snapshot {
  const s = obj(v, "copia");
  pide(
    s["schemaVersion"] === SCHEMA_VERSION,
    "copia",
    `se esperaba la versión ${SCHEMA_VERSION} del esquema`,
  );
  pide(
    Number.isInteger(s["revision"]) && (s["revision"] as number) >= 0,
    "copia",
    "«revision» no es válida",
  );
  const ent = obj(s["entidades"], "entidades");
  const cat = catalogo(ent, "entidades");

  const encargos = lista(ent["encargos"], "encargos");
  unicos(encargos, "encargos");
  for (const e of encargos) {
    const d = `encargo ${String(e["id"])}`;
    ["id", "pareja", "email", "salon"].forEach((k) => texto(e, k, d));
    pide(esFecha(e["fechaEvento"]), d, "la fecha del evento no es válida");
    fecha(e, "creado", d);
    uno(e, "estado", d, ESTADOS);
    const recetas = nulo(e["congelado"])
      ? cat.recetas
      : catalogo(obj(e["congelado"], d), d).recetas;
    pide(
      !nulo(e["congelado"]) || ["Cotizado", "Cancelado"].includes(e["estado"] as string),
      d,
      "está confirmado pero no tiene precios congelados",
    );
    const piezas = lista(e["piezas"], d);
    unicos(piezas, d);
    for (const p of piezas) {
      texto(p, "id", d);
      pide(
        recetas.some((r) => r["id"] === p["recetaId"]),
        d,
        "tiene una pieza sin receta",
      );
      num(p, "cantidad", d, 1);
      num(p, "hechas", d, 0, p["cantidad"] as number);
      pide(
        Number.isInteger(p["cantidad"]) && Number.isInteger(p["hechas"]),
        d,
        "las unidades deben ser enteras",
      );
      uno(p, "etapa", d, ETAPAS);
    }
    pide(
      piezas.length || ["Cotizado", "Cancelado"].includes(e["estado"] as string),
      d,
      "no tiene piezas",
    );
    if (!nulo(e["anticipo"])) {
      const a = obj(e["anticipo"], d);
      num(a, "monto", d);
      fecha(a, "fecha", d);
    }
    pide(
      (e["estado"] === "Cerrado") === !nulo(e["cierre"]),
      d,
      "el estado y el cierre no coinciden",
    );
    if (!nulo(e["cierre"])) {
      const c = obj(e["cierre"], d);
      fecha(c, "fecha", d);
      num(c, "horasReales", d);
      const precios = obj(c["preciosReales"], d);
      Object.keys(precios).forEach((k) => num(precios, k, d));
      for (const a of lista(c["ajustes"], d)) {
        texto(a, "id", d);
        texto(a, "motivo", d);
        fecha(a, "fecha", d);
        num(a, "monto", d, -Infinity);
      }
    }
    pide(
      nulo(e["motivoCancelacion"]) || typeof e["motivoCancelacion"] === "string",
      d,
      "«motivoCancelacion» no es válido",
    );
  }

  const conocidos = new Set([
    ...cat.insumos.map((i) => i["id"]),
    ...(encargos as unknown as Encargo[]).flatMap(
      (e) => e.congelado?.insumos.map((i) => i.id) ?? [],
    ),
  ]);
  for (const c of lista(ent["compras"], "compras")) {
    pide(
      esFecha(c["semana"]) && lunesDe(c["semana"] as string) === c["semana"],
      "compras",
      "hay una semana que no empieza en lunes",
    );
    pide(conocidos.has(c["insumoId"]), "compras", "hay un insumo que no existe");
    num(c, "paquetes", "compras");
    if (!nulo(c["precioReal"])) num(c, "precioReal", "compras", 1e-9);
  }

  const comandos = lista(s["comandos"], "comandos");
  unicos(comandos, "comandos");
  for (const c of comandos) {
    ["id", "tipo", "huella"].forEach((k) => texto(c, k, "comandos"));
    uno(c, "rol", "comandos", ROLES);
    uno(c, "estado", "comandos", ["aplicado", "rechazado"]);
    fecha(c, "fecha", "comandos");
    pide(nulo(c["motivo"]) || typeof c["motivo"] === "string", "comandos", "«motivo» no es válido");
  }
  const ids = new Set(comandos.map((c) => c["id"]));
  const eventos = lista(s["eventos"], "eventos");
  unicos(eventos, "eventos");
  for (const e of eventos) {
    ["id", "tipo", "entidadId", "resumen"].forEach((k) => texto(e, k, "eventos"));
    uno(e, "rol", "eventos", ROLES);
    fecha(e, "fecha", "eventos");
    pide(ids.has(e["comandoId"]), "eventos", "hay un evento sin su comando");
  }
  const propuestas = lista(ent["propuestas"], "propuestas");
  unicos(propuestas, "propuestas");
  for (const p of propuestas) {
    ["id", "motivo"].forEach((k) => texto(p, k, "propuestas"));
    pide(
      cat.insumos.some((i) => i["id"] === p["insumoId"]),
      "propuestas",
      "hay un insumo que no existe",
    );
    pide(ids.has(p["comandoId"]), "propuestas", "hay una propuesta sin su comando");
    num(p, "precioActual", "propuestas");
    num(p, "precioPropuesto", "propuestas");
    fecha(p, "fecha", "propuestas");
    uno(p, "estado", "propuestas", ["Pendiente", "Aceptada", "Rechazada"]);
  }
  return v as Snapshot;
}

/* ---------- Migración v1 → v2 ---------- */

/**
 * v1 era plano: las entidades en la raíz, la merma y el margen como fracción (0.1), las piezas sin etapa
 * y sin comandos, eventos ni propuestas. Los ids y las cantidades pasan tal cual.
 */
export interface SnapshotV1 {
  schemaVersion: 1;
  revision?: number;
  insumos: (Omit<Insumo, "mermaPct" | "plural"> & { merma: number; plural?: string })[];
  recetas: (Omit<Receta, "margenPct"> & { margen: number })[];
  costeo?: Partial<Costeo>;
  encargos: (Pick<Encargo, "id" | "pareja" | "email" | "salon" | "fechaEvento" | "estado"> & {
    creado?: string;
    piezas: { id: string; recetaId: string; cantidad: number }[];
    cierre?: { fecha: string; preciosReales: Record<string, number>; horasReales: number };
  })[];
}

/** Lo guardado antes de que existiera el montaje se conserva sin él, para no mover importes ya dados. */
const SIN_MONTAJE = { montajeCosto: 0, montajePrecio: 0 };

function completarMontaje(dato: unknown) {
  const ent = (dato as Snapshot | null)?.entidades;
  const completar = (x: { costeo: Costeo } | null | undefined) => {
    if (x?.costeo) x.costeo = { ...SIN_MONTAJE, ...x.costeo };
  };
  completar(ent);
  if (Array.isArray(ent?.encargos)) ent.encargos.forEach((e) => completar(e?.congelado));
}

export function migrarV1(v1: SnapshotV1): unknown {
  const pct = (f: number) => Number((f * 100).toFixed(6));
  const insumos = v1.insumos.map(({ merma, plural, ...i }) => ({
    ...i,
    plural: plural ?? i.nombre.toLowerCase(),
    mermaPct: pct(merma),
  }));
  const recetas = v1.recetas.map(({ margen, ...r }) => ({ ...r, margenPct: pct(margen) }));
  const costeo = { ...COSTEO, ...SIN_MONTAJE, ...v1.costeo };
  const encargos = v1.encargos.map((e) => {
    const creado = e.creado ?? `${e.fechaEvento}T12:00:00.000Z`;
    const abierto = e.estado === "Cotizado" || e.estado === "Cancelado";
    const montado = e.estado === "Montado" || e.estado === "Cerrado";
    return {
      ...e,
      creado,
      piezas: e.piezas.map((p) => ({
        ...p,
        etapa: montado ? "Montada" : "Pendiente",
        hechas: montado ? p.cantidad : 0,
      })),
      // v1 no congelaba precios: se congelan con el catálogo que traía la propia copia.
      congelado: abierto ? null : { fecha: creado, insumos, recetas, costeo },
      anticipo: null,
      cierre: e.cierre ? { ...e.cierre, ajustes: [] } : null,
      motivoCancelacion: null,
    };
  });
  return {
    schemaVersion: 2,
    revision: v1.revision ?? 0,
    entidades: { insumos, recetas, costeo, encargos, compras: [], propuestas: [] },
    eventos: [],
    comandos: [],
  };
}

/** Texto guardado o copia → snapshot vigente y validado. */
export function interpretar(crudo: string): Snapshot {
  let dato: unknown;
  try {
    dato = JSON.parse(crudo);
  } catch {
    throw new DatosInvalidos("El archivo no es un JSON legible");
  }
  const version = obj(dato, "copia")["schemaVersion"];
  if (typeof version === "number" && version > SCHEMA_VERSION)
    throw new DatosInvalidos("La copia es de una versión más nueva de la app");
  if (version === 1) {
    try {
      dato = migrarV1(dato as SnapshotV1);
    } catch {
      throw new DatosInvalidos("La copia de la versión 1 está incompleta");
    }
  }
  completarMontaje(dato);
  return validar(dato);
}
