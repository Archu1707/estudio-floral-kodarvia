import type { Costeo, Insumo, LineaReceta, Receta, UnidadInventario, UnidadReceta } from "./tipos";

/**
 * CATÁLOGO PROVISIONAL.
 * Los nombres, precios, mermas, paquetes, recetas, horas y márgenes de este archivo son
 * valores supuestos hasta tener el briefing. Es el único lugar que hay que tocar para sustituirlos.
 * Cuando sean los definitivos, pon CATALOGO_ES_PROVISIONAL en false y desaparece el aviso del Catálogo.
 */
export const CATALOGO_ES_PROVISIONAL = true;

const ins = (
  id: string,
  nombre: string,
  plural: string,
  unidad: UnidadInventario,
  precio: number,
  mermaPct: number,
  paquete: number,
): Insumo => ({ id, nombre, plural, unidad, precio, mermaPct, paquete });

export const INSUMOS: Insumo[] = [
  ins("rosa", "Rosa", "rosas", "tallo", 20, 10, 25),
  ins("hortensia", "Hortensia", "hortensias", "tallo", 65, 12, 10),
  ins("lisianthus", "Lisianthus", "lisianthus", "tallo", 28, 10, 10),
  ins("ranunculo", "Ranúnculo", "ranúnculos", "tallo", 32, 15, 10),
  ins("nube", "Nube", "nube", "tallo", 15, 8, 10),
  ins("eucalipto", "Eucalipto", "eucalipto", "tallo", 12, 5, 20),
  ins("ruscus", "Ruscus", "ruscus", "tallo", 10, 5, 20),
  ins("helecho", "Helecho", "helecho", "tallo", 6, 10, 25),
  ins("uva", "Uva", "uva", "kg", 95, 10, 2),
  ins("higo", "Higo", "higos", "kg", 120, 15, 1),
  ins("naranja", "Naranja", "naranjas", "kg", 28, 5, 5),
  ins("espuma", "Espuma floral", "espuma floral", "pieza", 35, 3, 20),
  ins("base-alta", "Base alta", "bases altas", "pieza", 180, 2, 4),
  ins("base-baja", "Base baja", "bases bajas", "pieza", 70, 2, 6),
  ins("liston", "Listón satinado", "listón", "m", 8, 5, 25),
  ins("cinta", "Cinta floral", "cinta floral", "m", 2.5, 0, 30),
  ins("alambre", "Alambre", "alambre", "pieza", 3, 0, 50),
  ins("alfiler", "Alfiler", "alfileres", "pieza", 1.5, 0, 50),
];

const l = (insumoId: string, cantidad: number, unidad: UnidadReceta): LineaReceta => ({
  insumoId,
  cantidad,
  unidad,
});

export const RECETAS: Receta[] = [
  {
    id: "ramo-novia",
    nombre: "Ramo de novia",
    horas: 1.5,
    margenPct: 45,
    lineas: [
      l("rosa", 1, "docena"),
      l("ranunculo", 6, "tallo"),
      l("eucalipto", 5, "tallo"),
      l("liston", 80, "cm"),
      l("cinta", 50, "cm"),
    ],
  },
  {
    id: "centro-alto",
    nombre: "Centro alto",
    horas: 1.2,
    margenPct: 40,
    lineas: [
      l("hortensia", 5, "tallo"),
      l("rosa", 10, "tallo"),
      l("eucalipto", 8, "tallo"),
      l("espuma", 1, "pieza"),
      l("base-alta", 1, "pieza"),
    ],
  },
  {
    id: "centro-bajo",
    nombre: "Centro bajo",
    horas: 0.6,
    margenPct: 40,
    lineas: [
      l("rosa", 3, "tallo"),
      l("lisianthus", 5, "tallo"),
      l("nube", 3, "tallo"),
      l("helecho", 5, "tallo"),
      l("espuma", 1, "pieza"),
      l("base-baja", 1, "pieza"),
    ],
  },
  {
    id: "arco",
    nombre: "Arco",
    horas: 6,
    margenPct: 42,
    lineas: [
      l("rosa", 4, "docena"),
      l("hortensia", 12, "tallo"),
      l("eucalipto", 30, "tallo"),
      l("ruscus", 30, "tallo"),
      l("espuma", 8, "pieza"),
      l("alambre", 20, "pieza"),
    ],
  },
  {
    id: "corsage",
    nombre: "Corsage",
    horas: 0.3,
    margenPct: 50,
    lineas: [
      l("rosa", 1, "tallo"),
      l("nube", 1, "tallo"),
      l("liston", 30, "cm"),
      l("alfiler", 2, "pieza"),
    ],
  },
  {
    id: "tocado",
    nombre: "Tocado",
    horas: 0.8,
    margenPct: 50,
    lineas: [
      l("ranunculo", 4, "tallo"),
      l("nube", 2, "tallo"),
      l("alambre", 4, "pieza"),
      l("cinta", 40, "cm"),
    ],
  },
  {
    id: "decoracion-auto",
    nombre: "Decoración auto",
    horas: 1.3,
    margenPct: 45,
    lineas: [
      l("rosa", 1, "docena"),
      l("ruscus", 10, "tallo"),
      l("liston", 6, "m"),
      l("cinta", 1, "m"),
    ],
  },
  {
    id: "arreglo-frutal",
    nombre: "Arreglo frutal",
    horas: 0.9,
    margenPct: 38,
    lineas: [
      l("uva", 600, "g"),
      l("higo", 300, "g"),
      l("naranja", 800, "g"),
      l("eucalipto", 4, "tallo"),
      l("base-baja", 1, "pieza"),
    ],
  },
];

/** Estos cuatro valores sí vienen del encargo de la app: $180/h, mínimo $15,000, 10 días y anticipo de 50 %. */
export const COSTEO: Costeo = {
  tarifaHora: 180,
  minimoEncargo: 15000,
  diasMinimos: 10,
  anticipoPct: 50,
};
