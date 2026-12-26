/**
 * Clave de localStorage donde vive TODO el estado de la app.
 * Para cambiarla: edita este valor o define VITE_CLAVE_DATOS al compilar.
 * Al cambiarla la app arranca con datos de ejemplo nuevos; los anteriores siguen bajo la clave vieja.
 */
export const CLAVE_DATOS: string =
  import.meta.env?.["VITE_CLAVE_DATOS"] || "kodarvia.floreria.estudio";

export const CLAVE_ROL = `${CLAVE_DATOS}.rol`;
export const PREFIJO_BORRADOR = `${CLAVE_DATOS}.borrador.`;
export const SCHEMA_VERSION = 2;

/** Calendario del estudio: decide qué día es «hoy», sin depender del reloj del dispositivo. */
export const ZONA_HORARIA = "America/Mexico_City";

/** Desvío de precio (en %) a partir del cual una compra o un cierre genera una propuesta de precio. */
export const DESVIO_PROPUESTA_PCT = 10;
