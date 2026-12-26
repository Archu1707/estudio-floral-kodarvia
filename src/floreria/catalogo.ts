import type { Costeo, Insumo, LineaReceta, Receta, UnidadInventario, UnidadReceta } from "./tipos";

/** Catálogo y configuración inicial del briefing. Dirección puede editarlos después en la app. */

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
  ins("rosa-blanca", "Rosa blanca", "rosas blancas", "tallo", 18, 10, 25),
  ins("rosa-palida", "Rosa rosa pálido", "rosas rosa pálido", "tallo", 20, 10, 25),
  ins("lisianthus", "Lisianthus", "lisianthus", "tallo", 28, 15, 10),
  ins("peonia", "Peonía de temporada", "peonías", "tallo", 85, 20, 10),
  ins("hortensia", "Hortensia", "hortensias", "tallo", 65, 15, 5),
  ins("nube", "Nube", "nube", "tallo", 9, 10, 25),
  ins("eucalipto", "Eucalipto", "eucalipto", "tallo", 12, 5, 20),
  ins("ruscus", "Ruscus", "ruscus", "tallo", 8, 5, 20),
  ins("follaje", "Follaje verde mixto", "follaje verde", "tallo", 10, 5, 20),
  ins("espuma", "Espuma floral en bloque", "espuma floral", "pieza", 35, 0, 20),
  // Bases y estructura son reutilizables: su precio es la amortización por uso.
  ins("base-alta", "Base de vidrio alta", "bases de vidrio altas", "pieza", 140, 0, 1),
  ins("base-baja", "Base baja de cerámica", "bases bajas de cerámica", "pieza", 70, 0, 1),
  ins("cinta", "Cinta de satén", "cinta de satén", "m", 12, 10, 10),
  ins("alambre", "Alambre floral", "alambre floral", "pieza", 2, 5, 50),
  ins("estructura-arco", "Estructura de arco", "estructuras de arco", "pieza", 900, 0, 1),
  ins("fruta", "Fruta de temporada", "fruta de temporada", "kg", 45, 15, 5),
];

const l = (insumoId: string, cantidad: number, unidad: UnidadReceta = "tallo"): LineaReceta => ({
  insumoId,
  cantidad,
  unidad,
});
const receta = (
  id: string,
  nombre: string,
  horas: number,
  margenPct: number,
  lineas: LineaReceta[],
): Receta => ({ id, nombre, horas, margenPct, lineas });

/** Donde el briefing dice solo «rosas» se usa la rosa blanca. */
export const RECETAS: Receta[] = [
  receta("ramo-novia", "Ramo de novia redondo", 2, 55, [
    l("rosa-blanca", 15),
    l("lisianthus", 6),
    l("peonia", 3),
    l("eucalipto", 6),
    l("cinta", 2, "m"),
    l("alambre", 10, "pieza"),
  ]),
  receta("centro-alto", "Centro de mesa alto", 1, 45, [
    l("rosa-blanca", 12),
    l("lisianthus", 2),
    l("eucalipto", 4),
    l("ruscus", 3),
    l("espuma", 1, "pieza"),
    l("base-alta", 1, "pieza"),
  ]),
  receta("centro-bajo", "Centro de mesa bajo", 0.75, 45, [
    l("rosa-blanca", 8),
    l("hortensia", 2),
    l("nube", 3),
    l("follaje", 3),
    l("espuma", 1, "pieza"),
    l("base-baja", 1, "pieza"),
  ]),
  receta("arco", "Arco floral de ceremonia", 8, 40, [
    l("rosa-blanca", 30),
    l("hortensia", 10),
    l("eucalipto", 20),
    l("follaje", 15),
    l("espuma", 12, "pieza"),
    l("estructura-arco", 1, "pieza"),
  ]),
  receta("corsage", "Corsage", 0.25, 60, [
    l("rosa-blanca", 2),
    l("nube", 2),
    l("cinta", 0.5, "m"),
    l("alambre", 3, "pieza"),
  ]),
  receta("tocado", "Tocado floral", 0.5, 60, [
    l("rosa-palida", 3),
    l("nube", 4),
    l("eucalipto", 2),
    l("alambre", 6, "pieza"),
  ]),
  receta("decoracion-auto", "Decoración del auto", 1.5, 45, [
    l("rosa-blanca", 10),
    l("hortensia", 2),
    l("follaje", 4),
    l("espuma", 2, "pieza"),
    l("cinta", 3, "m"),
  ]),
  receta("arreglo-frutal", "Arreglo frutal de mesa de dulces", 1, 40, [
    l("fruta", 4, "kg"),
    l("follaje", 4),
    l("base-baja", 1, "pieza"),
  ]),
];

export const COSTEO: Costeo = {
  tarifaHora: 180,
  minimoEncargo: 15000,
  montajeCosto: 2500,
  montajePrecio: 4000,
  diasMinimos: 10,
  anticipoPct: 50,
};
