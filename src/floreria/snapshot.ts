import { unidadesPara } from "./calculo";
import { SCHEMA_VERSION } from "./config";
import { esFecha, lunesDe } from "./fechas";
import type { Encargo, Snapshot, UnidadInventario } from "./tipos";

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
    pide(
      i["archivado"] === undefined || typeof i["archivado"] === "boolean",
      d,
      "«archivado» no es válido",
    );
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
      pide(
        !["Montado", "Cerrado"].includes(e["estado"] as string) || p["etapa"] === "Montada",
        d,
        "está terminado pero tiene piezas sin montar",
      );
      pide(
        p["etapa"] !== "Montada" || p["hechas"] === p["cantidad"],
        d,
        "tiene una pieza montada con el conteo incompleto",
      );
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
        texto(a, "propuestaId", d);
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
    ["id", "tipo", "entidadId", "actor"].forEach((k) => texto(c, k, "comandos"));
    num(c, "revisionEsperada", "comandos");
    obj(c["datos"], "comandos");
    uno(c, "rol", "comandos", ROLES);
    uno(c, "estado", "comandos", ["aplicado", "rechazado"]);
    fecha(c, "fecha", "comandos");
    pide(nulo(c["motivo"]) || typeof c["motivo"] === "string", "comandos", "«motivo» no es válido");
  }
  const ids = new Set(comandos.map((c) => c["id"]));
  const eventos = lista(s["eventos"], "eventos");
  unicos(eventos, "eventos");
  for (const e of eventos) {
    ["id", "tipo", "entidadId", "actor", "efecto"].forEach((k) => texto(e, k, "eventos"));
    pide(nulo(e["antes"]) || obj(e["antes"], "eventos"), "eventos", "«antes» no es válido");
    obj(e["despues"], "eventos");
    uno(e, "rol", "eventos", ROLES);
    fecha(e, "fecha", "eventos");
    pide(ids.has(e["comandoId"]), "eventos", "hay un evento sin su comando");
  }
  const propuestas = lista(ent["propuestas"], "propuestas");
  unicos(propuestas, "propuestas");
  for (const p of propuestas) {
    ["id", "motivo", "creador"].forEach((k) => texto(p, k, "propuestas"));
    uno(p, "tipo", "propuestas", ["precio", "ajuste"]);
    uno(p, "estado", "propuestas", ["Pendiente", "Aceptada", "Rechazada", "Reemplazada"]);
    fecha(p, "fecha", "propuestas");
    num(p, "versionPartida", "propuestas");
    const deSuTipo = p["tipo"] === "precio" ? cat.insumos : encargos;
    pide(
      deSuTipo.some((x) => x["id"] === p["registroId"]),
      "propuestas",
      "hay una propuesta sobre un registro que no existe",
    );
    const conComando = (x: Obj) =>
      pide(
        nulo(x["comandoId"]) || ids.has(x["comandoId"]),
        "propuestas",
        "hay una propuesta sin su comando",
      );
    conComando(p);
    const cambios = lista(p["cambios"], "propuestas");
    pide(cambios.length, "propuestas", "hay una propuesta sin cambios");
    for (const c of cambios) {
      uno(c, "campo", "propuestas", [p["tipo"] === "precio" ? "precio" : "costoReal"]);
      num(c, "antes", "propuestas", -Infinity);
      num(c, "despues", "propuestas", -Infinity);
    }
    pide(
      (p["estado"] === "Pendiente") === nulo(p["decision"]),
      "propuestas",
      "el estado y la decisión no coinciden",
    );
    if (!nulo(p["decision"])) {
      const d = obj(p["decision"], "propuestas");
      texto(d, "decisor", "propuestas");
      fecha(d, "fecha", "propuestas");
      conComando(d);
    }
  }
  const aceptadas = new Set(
    propuestas.filter((p) => p["estado"] === "Aceptada").map((p) => p["id"]),
  );
  for (const e of encargos as unknown as Encargo[])
    for (const a of e.cierre?.ajustes ?? [])
      pide(aceptadas.has(a.propuestaId), `encargo ${e.id}`, "tiene un ajuste sin su propuesta");
  return v as Snapshot;
}

/* ---------- Migración v1 → v2 ---------- */

/**
 * v1 trae las mismas entidades que la semilla, sin eventos ni comandos. Migrar agrega la revisión 1 y
 * las dos listas vacías; las entidades pasan tal cual, con sus ids y cantidades. Lo único que se
 * suelta es la referencia de cada propuesta a su comando, porque v1 no los guardaba.
 */
export function migrarV1(v1: Obj): unknown {
  const ent = obj(v1["entidades"], "entidades");
  const sinComando = (x: Obj): Obj => ({ ...x, comandoId: null });
  return {
    schemaVersion: 2,
    revision: 1,
    entidades: {
      ...ent,
      propuestas: lista(ent["propuestas"], "propuestas").map((p) => ({
        ...sinComando(p),
        decision: p["decision"] ? sinComando(obj(p["decision"], "propuestas")) : null,
      })),
    },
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
  const copia = obj(dato, "copia");
  const version = copia["schemaVersion"];
  if (typeof version === "number" && version > SCHEMA_VERSION)
    throw new DatosInvalidos("La copia es de una versión más nueva de la app");
  return validar(version === 1 ? migrarV1(copia) : copia);
}
