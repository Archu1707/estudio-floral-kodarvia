import {
  buscar,
  contextoDe,
  cotizar,
  cotizarEncargo,
  faltantesDePieza,
  insumoVigente,
  listaDeCompras,
  paquetesRequeridos,
  unidadesPara,
} from "./calculo";
import { DESVIO_PROPUESTA_PCT } from "./config";
import { diasEntre, esFecha, fechaLocal, lunesDe } from "./fechas";
import { pesos } from "./formato";
import type {
  Cargas,
  Comando,
  DatosEncargo,
  Encargo,
  Entidades,
  Etapa,
  Evento,
  Rol,
  Snapshot,
  TipoComando,
} from "./tipos";

export type Resultado =
  | { estado: "aplicado"; snapshot: Snapshot }
  | { estado: "repetido"; original: "aplicado" | "rechazado"; motivo: string }
  | { estado: "rechazado"; motivo: string; snapshot: Snapshot }
  | { estado: "conflicto"; motivo: string }
  | { estado: "desactualizado"; motivo: string };

export const PERMISOS: Record<TipoComando, Rol[]> = {
  CrearEncargo: ["Coordinación", "Dirección"],
  EditarEncargo: ["Coordinación", "Dirección"],
  GuardarPiezas: ["Coordinación", "Dirección"],
  ConfirmarEncargo: ["Coordinación", "Dirección"],
  CancelarEncargo: ["Coordinación", "Dirección"],
  RegistrarCompra: ["Taller", "Dirección"],
  MoverPieza: ["Taller", "Dirección"],
  ContarUnidades: ["Taller", "Dirección"],
  CerrarEncargo: ["Dirección"],
  AjustarCierre: ["Dirección"],
  GuardarCatalogo: ["Dirección"],
  ResolverPropuesta: ["Dirección"],
};

class Rechazo extends Error {}
const exigir: (ok: unknown, motivo: string) => asserts ok = (ok, motivo) => {
  if (!ok) throw new Rechazo(motivo);
};
const finito = (v: unknown, min = 0): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min;
const entero = (v: unknown, min = 0): v is number => finito(v, min) && Number.isInteger(v);
const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** JSON con las claves en orden, para que el mismo contenido dé siempre la misma huella. */
export function huellaDe(c: Pick<Comando, "tipo" | "datos">): string {
  const ordenar = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(ordenar)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.entries(v)
              .sort(([a], [b]) => (a < b ? -1 : 1))
              .map(([k, x]) => [k, ordenar(x)]),
          )
        : v;
  return JSON.stringify(ordenar({ tipo: c.tipo, datos: c.datos }));
}

interface Paso {
  ent: Entidades;
  cmd: Comando;
  hoy: string;
  anotar: (tipo: string, entidadId: string, resumen: string) => void;
}
type Manejador<T extends TipoComando> = (p: Paso, d: Cargas[T]) => void;

const encargo = (ent: Entidades, id: string): Encargo => {
  const e = ent.encargos.find((x) => x.id === id);
  exigir(e, "Ese encargo ya no existe.");
  return e;
};

export const ETAPAS: Etapa[] = ["Pendiente", "En Lista", "En proceso", "Montada"];

function actualizarEstado(e: Encargo) {
  if (e.piezas.every((p) => p.etapa === "Montada")) e.estado = "Montado";
  else if (e.piezas.some((p) => p.etapa !== "Pendiente")) e.estado = "En producción";
  else e.estado = "Confirmado";
}

/** Una compra o un cierre con precio muy distinto al catálogo deja una propuesta para que Dirección decida. */
function proponerPrecio(
  { ent, cmd, anotar }: Paso,
  insumoId: string,
  precio: number,
  origen: string,
) {
  const insumo = ent.insumos.find((i) => i.id === insumoId);
  if (
    !insumo ||
    precio <= 0 ||
    Math.abs(precio - insumo.precio) / insumo.precio < DESVIO_PROPUESTA_PCT / 100
  )
    return;
  const datos = {
    precioActual: insumo.precio,
    precioPropuesto: precio,
    motivo: `${origen}: ${insumo.nombre} salió en ${pesos(precio, true)}`,
    comandoId: cmd.id,
    fecha: cmd.fecha,
  };
  const abierta = ent.propuestas.find((p) => p.insumoId === insumoId && p.estado === "Pendiente");
  if (abierta) Object.assign(abierta, datos);
  else
    ent.propuestas.push({
      id: `prop-${cmd.id}-${insumoId}`,
      insumoId,
      estado: "Pendiente",
      resueltaPor: null,
      ...datos,
    });
  anotar(
    "PropuestaDePrecio",
    insumoId,
    `Se propone ${pesos(precio, true)} para ${insumo.nombre} (hoy ${pesos(insumo.precio, true)})`,
  );
}

export const SUFIJO_EMAIL = "@example.com";

/** Mismas reglas al crear y al editar. Una fecha que no cambia no se vuelve a exigir con 10 días. */
function revisarDatos(
  ent: Entidades,
  hoy: string,
  d: DatosEncargo,
  fechaActual?: string,
): DatosEncargo {
  exigir(d.pareja.trim(), "Falta el nombre de la pareja.");
  exigir(
    /^[^\s@]+@example\.com$/i.test(d.email.trim()),
    `Usa un correo ficticio que termine en ${SUFIJO_EMAIL}; aquí no se guardan datos reales.`,
  );
  exigir(d.salon.trim(), "Falta el salón.");
  exigir(esFecha(d.fechaEvento), "Falta la fecha del evento.");
  if (d.fechaEvento !== fechaActual) {
    const dias = diasEntre(hoy, d.fechaEvento);
    exigir(
      dias >= ent.costeo.diasMinimos,
      dias < 0
        ? "Esa fecha ya pasó. Elige una fecha futura."
        : `Faltan ${dias} días para esa boda y el taller necesita al menos ${ent.costeo.diasMinimos}. Elige una fecha más adelante.`,
    );
  }
  return {
    pareja: d.pareja.trim(),
    email: d.email.trim(),
    salon: d.salon.trim(),
    fechaEvento: d.fechaEvento,
  };
}

const manejadores: { [T in TipoComando]: Manejador<T> } = {
  CrearEncargo({ ent, cmd, hoy, anotar }, d) {
    const datos = revisarDatos(ent, hoy, d);
    const id = `enc-${cmd.id}`;
    ent.encargos.push({
      id,
      ...datos,
      creado: cmd.fecha,
      estado: "Cotizado",
      piezas: [],
      congelado: null,
      anticipo: null,
      cierre: null,
      motivoCancelacion: null,
    });
    anotar("EncargoCreado", id, `Se abrió el encargo de ${d.pareja.trim()}`);
  },

  EditarEncargo({ ent, hoy, anotar }, d) {
    const e = encargo(ent, d.encargoId);
    exigir(
      e.estado === "Cotizado",
      "Solo se editan encargos cotizados; este ya no se puede cambiar.",
    );
    Object.assign(e, revisarDatos(ent, hoy, d, e.fechaEvento));
    anotar("EncargoEditado", e.id, `Datos actualizados: ${e.pareja}, ${e.salon}, ${e.fechaEvento}`);
  },

  GuardarPiezas({ ent, anotar }, d) {
    const e = encargo(ent, d.encargoId);
    exigir(
      e.estado === "Cotizado",
      "Este encargo ya está confirmado: sus piezas, recetas y precios quedaron congelados.",
    );
    exigir(
      new Set(d.piezas.map((p) => p.id)).size === d.piezas.length,
      "Hay piezas repetidas en la cotización.",
    );
    e.piezas = d.piezas.map((p) => {
      exigir(
        ent.recetas.some((r) => r.id === p.recetaId),
        "Una de las piezas ya no tiene receta.",
      );
      exigir(entero(p.cantidad, 1), "Cada pieza necesita una cantidad entera de 1 o más.");
      return {
        id: p.id,
        recetaId: p.recetaId,
        cantidad: p.cantidad,
        etapa: "Pendiente",
        hechas: 0,
      };
    });
    anotar(
      "PiezasGuardadas",
      e.id,
      `Cotización guardada con ${e.piezas.length} tipos de pieza por ${pesos(cotizarEncargo(e, ent).total)}`,
    );
  },

  ConfirmarEncargo({ ent, cmd, hoy, anotar }, d) {
    const e = encargo(ent, d.encargoId);
    exigir(e.estado === "Cotizado", `Este encargo ya está ${e.estado.toLowerCase()}.`);
    exigir(e.piezas.length, "Añade al menos una pieza antes de confirmar.");
    exigir(diasEntre(hoy, e.fechaEvento) >= 0, "La fecha de esta boda ya pasó.");
    const recetas = ent.recetas.filter((r) => e.piezas.some((p) => p.recetaId === r.id));
    const usados = new Set(recetas.flatMap((r) => r.lineas.map((l) => l.insumoId)));
    e.congelado = copia({
      fecha: cmd.fecha,
      recetas,
      insumos: ent.insumos.filter((i) => usados.has(i.id)),
      costeo: ent.costeo,
    });
    const { anticipo } = cotizar(e.piezas, contextoDe(e, ent));
    e.anticipo = { monto: anticipo, fecha: cmd.fecha };
    e.estado = "Confirmado";
    anotar(
      "EncargoConfirmado",
      e.id,
      `${e.pareja}: anticipo de ${pesos(anticipo, true)} registrado; recetas y precios congelados`,
    );
  },

  CancelarEncargo({ ent, anotar }, d) {
    const e = encargo(ent, d.encargoId);
    exigir(
      ["Cotizado", "Confirmado", "En producción"].includes(e.estado),
      `Un encargo ${e.estado.toLowerCase()} ya no se puede cancelar.`,
    );
    exigir(d.motivo.trim(), "Escribe el motivo de la cancelación.");
    e.estado = "Cancelado";
    e.motivoCancelacion = d.motivo.trim();
    anotar("EncargoCancelado", e.id, `${e.pareja}: ${d.motivo.trim()}`);
  },

  RegistrarCompra(paso, d) {
    const { ent, anotar } = paso;
    exigir(esFecha(d.semana) && lunesDe(d.semana) === d.semana, "La semana no es válida.");
    exigir(
      d.precioReal === null || (finito(d.precioReal) && d.precioReal > 0),
      "El precio real debe ser mayor que cero.",
    );
    const linea = listaDeCompras(ent, d.semana).find((l) => l.insumo.id === d.insumoId);
    exigir(linea, "Ese insumo ya no hace falta en esta semana.");
    let compra = ent.compras.find((c) => c.semana === d.semana && c.insumoId === d.insumoId);
    if (!d.comprado) {
      const enUso = ent.encargos.some(
        (e) =>
          ["Confirmado", "En producción"].includes(e.estado) &&
          lunesDe(e.fechaEvento) === d.semana &&
          e.piezas.some(
            (p) =>
              p.etapa !== "Pendiente" &&
              buscar(contextoDe(e, ent).recetas, p.recetaId).lineas.some(
                (l) => l.insumoId === d.insumoId,
              ),
          ),
      );
      exigir(
        !enUso,
        `${linea.insumo.nombre} ya se está usando en piezas de esta semana; regrésalas a Pendiente antes de desmarcar.`,
      );
    }
    if (!compra)
      ent.compras.push(
        (compra = { semana: d.semana, insumoId: d.insumoId, paquetes: 0, precioReal: null }),
      );
    compra.paquetes = d.comprado ? paquetesRequeridos(ent, d.semana, d.insumoId) : 0;
    compra.precioReal = d.precioReal;
    anotar(
      d.comprado ? "InsumoComprado" : "CompraDesmarcada",
      d.insumoId,
      d.comprado
        ? `${linea.insumo.nombre}: ${compra.paquetes} paquetes${d.precioReal ? ` a ${pesos(d.precioReal, true)} por ${linea.insumo.unidad}` : ""}`
        : `${linea.insumo.nombre} vuelve a estar pendiente`,
    );
    if (d.comprado && d.precioReal)
      proponerPrecio(paso, d.insumoId, d.precioReal, "Compra de la semana");
  },

  MoverPieza({ ent, anotar }, d) {
    const e = encargo(ent, d.encargoId);
    exigir(
      ["Confirmado", "En producción", "Montado"].includes(e.estado),
      "Este encargo no está en producción.",
    );
    const p = e.piezas.find((x) => x.id === d.piezaId);
    exigir(p, "Esa pieza ya no existe.");
    const de = ETAPAS.indexOf(p.etapa),
      a = ETAPAS.indexOf(d.etapa);
    exigir(
      a >= 0 && Math.abs(a - de) === 1,
      `De «${p.etapa}» no se puede pasar directo a «${d.etapa}».`,
    );
    if (d.etapa === "En Lista" && p.etapa === "Pendiente") {
      const faltan = faltantesDePieza(ent, e, p);
      exigir(
        !faltan.length,
        `Todavía falta comprar ${faltan.map((f) => f.insumo.nombre.toLowerCase()).join(", ")}.`,
      );
    }
    if (d.etapa === "Montada")
      exigir(
        p.hechas === p.cantidad,
        `Van ${p.hechas} de ${p.cantidad} unidades; termina el conteo antes de montar.`,
      );
    if (d.etapa === "En Lista") p.hechas = 0;
    p.etapa = d.etapa;
    actualizarEstado(e);
    anotar(
      "PiezaMovida",
      e.id,
      `${buscar(contextoDe(e, ent).recetas, p.recetaId).nombre} de ${e.pareja}: ${d.etapa}`,
    );
  },

  ContarUnidades({ ent, anotar }, d) {
    const e = encargo(ent, d.encargoId);
    const p = e.piezas.find((x) => x.id === d.piezaId);
    exigir(
      p && e.estado === "En producción" && p.etapa === "En proceso",
      "Solo se cuentan unidades de piezas en proceso.",
    );
    exigir(entero(d.hechas) && d.hechas <= p.cantidad, `El conteo va de 0 a ${p.cantidad}.`);
    p.hechas = d.hechas;
    anotar(
      "UnidadesContadas",
      e.id,
      `${buscar(contextoDe(e, ent).recetas, p.recetaId).nombre} de ${e.pareja}: ${d.hechas} de ${p.cantidad}`,
    );
  },

  CerrarEncargo(paso, d) {
    const { ent, cmd, anotar } = paso;
    const e = encargo(ent, d.encargoId);
    exigir(e.estado === "Montado", "Solo se cierra un encargo que ya está montado.");
    exigir(finito(d.horasReales), "Escribe las horas reales.");
    const insumos = cotizarEncargo(e, ent).insumos.map((c) => c.insumoId);
    exigir(
      insumos.every((id) => finito(d.preciosReales[id])) &&
        Object.keys(d.preciosReales).length === insumos.length,
      "Falta el precio real de algún insumo.",
    );
    e.cierre = {
      fecha: cmd.fecha,
      preciosReales: { ...d.preciosReales },
      horasReales: d.horasReales,
      ajustes: [],
    };
    e.estado = "Cerrado";
    anotar("EncargoCerrado", e.id, `${e.pareja}: cierre con ${d.horasReales} h reales`);
    for (const id of insumos)
      proponerPrecio(paso, id, d.preciosReales[id]!, `Cierre de ${e.pareja}`);
  },

  AjustarCierre({ ent, cmd, anotar }, d) {
    const e = encargo(ent, d.encargoId);
    exigir(e.estado === "Cerrado" && e.cierre, "Solo se ajusta un encargo cerrado.");
    exigir(
      typeof d.monto === "number" && Number.isFinite(d.monto) && d.monto !== 0,
      "Escribe un monto distinto de cero.",
    );
    exigir(d.motivo.trim(), "Escribe el motivo del ajuste.");
    e.cierre.ajustes.push({
      id: `aj-${cmd.id}`,
      fecha: cmd.fecha,
      monto: d.monto,
      motivo: d.motivo.trim(),
    });
    anotar(
      "CierreAjustado",
      e.id,
      `${e.pareja}: ${pesos(d.monto, true)} al costo real por ${d.motivo.trim()}`,
    );
  },

  GuardarCatalogo({ ent, anotar }, d) {
    for (const i of d.insumos) {
      exigir(i.nombre.trim(), "Todos los insumos necesitan nombre.");
      exigir(finito(i.precio), `${i.nombre}: el precio no puede ser negativo ni quedar vacío.`);
      exigir(
        finito(i.mermaPct) && i.mermaPct < 100,
        `${i.nombre}: la merma va de 0 a menos de 100 %.`,
      );
      exigir(finito(i.paquete) && i.paquete > 0, `${i.nombre}: el paquete debe traer más de 0.`);
      const k = ent.insumos.findIndex((x) => x.id === i.id);
      if (k >= 0) ent.insumos[k] = copia(i);
      else ent.insumos.push(copia(i));
    }
    for (const r of d.recetas) {
      const k = ent.recetas.findIndex((x) => x.id === r.id);
      exigir(k >= 0, "Esa receta no existe.");
      exigir(finito(r.horas), `${r.nombre}: revisa las horas.`);
      exigir(
        finito(r.margenPct) && r.margenPct < 100,
        `${r.nombre}: el margen va de 0 a menos de 100 %.`,
      );
      exigir(r.lineas.length, `${r.nombre}: la receta necesita al menos un insumo.`);
      ent.recetas[k] = copia(r);
    }
    ent.insumos = ent.insumos.filter((i) => !d.insumosEliminados.includes(i.id));
    for (const r of ent.recetas)
      for (const l of r.lineas) {
        const i = ent.insumos.find((x) => x.id === l.insumoId);
        exigir(i, `${r.nombre} usa un insumo que se quitaría del catálogo.`);
        exigir(
          finito(l.cantidad) && l.cantidad > 0,
          `${r.nombre}: la cantidad de ${i.nombre.toLowerCase()} debe ser mayor que cero.`,
        );
        exigir(
          unidadesPara(i.unidad).includes(l.unidad),
          `${r.nombre}: ${i.nombre.toLowerCase()} no se mide en ${l.unidad}.`,
        );
      }
    ent.propuestas = ent.propuestas.filter((p) => !d.insumosEliminados.includes(p.insumoId));
    if (d.costeo) {
      const c = d.costeo;
      exigir(
        finito(c.tarifaHora) &&
          finito(c.minimoEncargo, 1) &&
          finito(c.montajeCosto) &&
          finito(c.montajePrecio) &&
          entero(c.diasMinimos),
        "Revisa la tarifa, el mínimo, el montaje y los días de anticipación.",
      );
      exigir(finito(c.anticipoPct) && c.anticipoPct <= 100, "El anticipo va de 0 a 100 %.");
      ent.costeo = { ...c };
    }
    const cambios = [
      d.insumos.length && `${d.insumos.length} insumos`,
      d.insumosEliminados.length && `${d.insumosEliminados.length} insumos quitados`,
      d.recetas.length && `${d.recetas.length} recetas`,
      d.costeo && "valores de costeo",
    ].filter(Boolean);
    exigir(cambios.length, "No hay cambios que guardar.");
    anotar("CatalogoGuardado", "catalogo", `Catálogo actualizado: ${cambios.join(", ")}`);
  },

  ResolverPropuesta({ ent, cmd, anotar }, d) {
    const p = ent.propuestas.find((x) => x.id === d.propuestaId);
    exigir(p && p.estado === "Pendiente", "Esa propuesta ya se resolvió.");
    const i = insumoVigente(ent, p.insumoId);
    if (d.aceptar) i.precio = p.precioPropuesto;
    p.estado = d.aceptar ? "Aceptada" : "Rechazada";
    p.resueltaPor = cmd.id;
    anotar(
      d.aceptar ? "PropuestaAceptada" : "PropuestaRechazada",
      p.insumoId,
      `${i.nombre}: ${d.aceptar ? `nuevo precio ${pesos(p.precioPropuesto, true)}` : `se queda en ${pesos(i.precio, true)}`}`,
    );
  },
};

/**
 * Único punto por el que cambia el estado. Es una función pura: nunca modifica el snapshot recibido.
 * El id se revisa antes que la revisión para que reintentar un comando ya aplicado sea inofensivo.
 */
export function aplicar(snap: Snapshot, cmd: Comando): Resultado {
  const huella = huellaDe(cmd);
  const previo = snap.comandos.find((c) => c.id === cmd.id);
  if (previo) {
    return previo.huella === huella
      ? {
          estado: "repetido",
          original: previo.estado,
          motivo: previo.motivo ?? "Esta operación ya estaba registrada; no se repitió.",
        }
      : {
          estado: "conflicto",
          motivo: "Ese identificador ya se usó con otros datos. No se cambió nada.",
        };
  }
  if (cmd.revisionBase !== snap.revision) {
    return {
      estado: "desactualizado",
      motivo: "Los datos cambiaron en otra pestaña. No se guardó nada y tu borrador sigue aquí.",
    };
  }
  const nuevo = copia(snap);
  const eventos: Evento[] = [];
  const registro = { id: cmd.id, tipo: cmd.tipo, rol: cmd.rol, fecha: cmd.fecha, huella };
  try {
    exigir(PERMISOS[cmd.tipo].includes(cmd.rol), `${cmd.rol} no puede hacer este cambio.`);
    const paso: Paso = {
      ent: nuevo.entidades,
      cmd,
      hoy: fechaLocal(new Date(cmd.fecha)),
      anotar: (tipo, entidadId, resumen) =>
        eventos.push({
          id: `evt-${cmd.id}-${eventos.length + 1}`,
          comandoId: cmd.id,
          tipo,
          fecha: cmd.fecha,
          rol: cmd.rol,
          entidadId,
          resumen,
        }),
    };
    (manejadores[cmd.tipo] as (p: Paso, d: unknown) => void)(paso, cmd.datos);
  } catch (err) {
    if (!(err instanceof Rechazo)) throw err;
    const rechazado = copia(snap);
    rechazado.revision += 1;
    rechazado.comandos.push({ ...registro, estado: "rechazado", motivo: err.message });
    return { estado: "rechazado", motivo: err.message, snapshot: rechazado };
  }
  nuevo.revision += 1;
  nuevo.eventos.push(...eventos);
  nuevo.comandos.push({ ...registro, estado: "aplicado", motivo: null });
  return { estado: "aplicado", snapshot: nuevo };
}
