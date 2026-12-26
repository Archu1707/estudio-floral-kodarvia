import { buscar, cotizarEncargo, listaDeCompras } from "./calculo";
import { COSTEO, INSUMOS, RECETAS } from "./catalogo";
import { aplicar } from "./comandos";
import { SCHEMA_VERSION } from "./config";
import { diaSemana, hoy as hoyLocal, lunesDe, mesDe, sumarDias, sumarMeses } from "./fechas";
import type { Cargas, Comando, Encargo, Estado, Etapa, Rol, Snapshot, TipoComando } from "./tipos";

/*
 * Datos sintéticos. Las parejas, correos (example.com) y salones son inventados, y las fechas
 * se calculan desde el día en que se siembran para que siempre haya bodas esta semana y meses cerrados.
 */

type Pedido = [recetaId: string, cantidad: number][];

const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const alMediodia = (f: string) => `${f}T18:00:00.000Z`;
const primerSabado = (mes: string, semana: number) => {
  const uno = `${mes}-01`;
  return sumarDias(uno, ((5 - diaSemana(uno) + 7) % 7) + 7 * semana);
};
const correo = (pareja: string) =>
  `${pareja
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(" y ", ".")}@example.com`;

export function crearSemilla(hoy = hoyLocal()): Snapshot {
  let n = 0;
  const encargo = (
    pareja: string,
    salon: string,
    fechaEvento: string,
    estado: Estado,
    pedido: Pedido,
  ): Encargo => {
    const id = `enc-${String(++n).padStart(2, "0")}`;
    const creado = alMediodia(sumarDias(fechaEvento < hoy ? fechaEvento : hoy, -40 - n));
    const montado = estado === "Montado" || estado === "Cerrado";
    const e: Encargo = {
      id,
      pareja,
      email: correo(pareja),
      salon,
      fechaEvento,
      creado,
      estado,
      piezas: pedido.map(([recetaId, cantidad], i) => ({
        id: `${id}-p${i + 1}`,
        recetaId,
        cantidad,
        etapa: montado ? "Montada" : "Pendiente",
        hechas: montado ? cantidad : 0,
      })),
      congelado: null,
      anticipo: null,
      cierre: null,
      motivoCancelacion: null,
    };
    if (estado !== "Cotizado") congelar(e, alMediodia(sumarDias(creado.slice(0, 10), 5)));
    return e;
  };
  const base: Snapshot = {
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    eventos: [],
    comandos: [],
    entidades: {
      insumos: copia(INSUMOS),
      recetas: copia(RECETAS),
      costeo: { ...COSTEO },
      encargos: [],
      compras: [],
      propuestas: [],
    },
  };
  const ent = base.entidades;
  function congelar(e: Encargo, fecha: string) {
    e.congelado = copia({ fecha, insumos: INSUMOS, recetas: RECETAS, costeo: COSTEO });
    e.anticipo = { monto: cotizarEncargo(e, ent).anticipo, fecha };
  }
  /** Cierre histórico: multiplica precios por insumo y horas; lo que no se nombra salió como se previó. */
  const cerrado = (
    pareja: string,
    salon: string,
    fecha: string,
    pedido: Pedido,
    precios: Record<string, number>,
    factorHoras: number,
  ) => {
    const e = encargo(pareja, salon, fecha, "Cerrado", pedido);
    const q = cotizarEncargo(e, ent);
    e.cierre = {
      fecha: alMediodia(sumarDias(fecha, 3)),
      preciosReales: Object.fromEntries(
        q.insumos.map(({ insumoId }) => [
          insumoId,
          Number((buscar(INSUMOS, insumoId).precio * (precios[insumoId] ?? 1)).toFixed(2)),
        ]),
      ),
      horasReales: Math.round(q.horas * factorHoras * 2) / 2,
      ajustes: [],
    };
    return e;
  };

  const mes = mesDe(hoy);
  const sabado = sumarDias(hoy, ((5 - diaSemana(hoy) + 6) % 7) + 1); // el próximo, nunca hoy
  const sabadoPasado = sumarDias(sabado, -7) < hoy ? sumarDias(sabado, -7) : sumarDias(sabado, -14);
  const enMes = (atras: number, semana: number) => primerSabado(sumarMeses(mes, -atras), semana);
  const mesUno = enMes(1, 1);

  ent.encargos = [
    // 7 cerrados históricos (el octavo se cierra abajo, con su comando)
    cerrado(
      "Abril y Tomás",
      "Jardín con laguna",
      enMes(5, 1),
      [
        ["ramo-novia", 1],
        ["centro-bajo", 12],
        ["arco", 1],
        ["corsage", 6],
      ],
      { "rosa-blanca": 1.2, hortensia: 1.15 },
      1.1,
    ),
    cerrado(
      "Berenice e Iván",
      "Hacienda",
      enMes(4, 1),
      [
        ["ramo-novia", 1],
        ["centro-alto", 10],
        ["corsage", 8],
      ],
      { eucalipto: 0.9, "rosa-blanca": 0.95 },
      0.95,
    ),
    cerrado(
      "Clara y Hugo",
      "Terraza",
      enMes(4, 2),
      [
        ["ramo-novia", 1],
        ["centro-bajo", 15],
        ["tocado", 3],
      ],
      { lisianthus: 1.25, nube: 1.1 },
      1.15,
    ),
    cerrado(
      "Daniela y Óscar",
      "Salón principal",
      enMes(3, 1),
      [
        ["centro-alto", 14],
        ["arco", 1],
        ["ramo-novia", 1],
        ["decoracion-auto", 1],
      ],
      { hortensia: 1.18, "base-alta": 1.05 },
      1.05,
    ),
    cerrado(
      "Elena y Rubén",
      "Capilla y patio",
      enMes(2, 1),
      [
        ["ramo-novia", 1],
        ["centro-bajo", 10],
        ["arreglo-frutal", 4],
        ["corsage", 10],
      ],
      { fruta: 0.9, "rosa-blanca": 0.92 },
      1,
    ),
    cerrado(
      "Fernanda y Joel",
      "Hacienda",
      enMes(2, 2),
      [
        ["centro-alto", 12],
        ["ramo-novia", 1],
        ["arco", 1],
        ["tocado", 2],
      ],
      { "rosa-blanca": 1.3, eucalipto: 1.1 },
      1.12,
    ),
    cerrado(
      "Gabriela y Luis",
      "Jardín",
      mesUno,
      [
        ["ramo-novia", 1],
        ["centro-alto", 8],
        ["centro-bajo", 8],
        ["decoracion-auto", 1],
      ],
      { "rosa-blanca": 1.1, peonia: 0.9 },
      0.98,
    ),
    encargo("Helena y Marco", "Casona con patio", sabadoPasado, "Montado", [
      ["ramo-novia", 1],
      ["centro-alto", 9],
      ["arco", 1],
      ["corsage", 6],
    ]),
    // El sábado con tres bodas
    encargo("Inés y Pablo", "Jardín", sabado, "En producción", [
      ["ramo-novia", 1],
      ["centro-bajo", 10],
      ["corsage", 8],
    ]),
    encargo("Julia y Andrés", "Hacienda", sabado, "Confirmado", [
      ["ramo-novia", 1],
      ["centro-alto", 8],
      ["arco", 1],
    ]),
    encargo("Karla y Sergio", "Terraza", sabado, "Confirmado", [
      ["ramo-novia", 1],
      ["centro-bajo", 14],
      ["arreglo-frutal", 3],
      ["tocado", 2],
    ]),
    encargo(
      "Laura y Emilio",
      "Salón principal",
      sumarDias(sabado, -1) >= hoy ? sumarDias(sabado, -1) : sabado,
      "En producción",
      [
        ["centro-bajo", 12],
        ["ramo-novia", 1],
        ["decoracion-auto", 1],
      ],
    ),
    // Más adelante
    encargo("Mariana y Diego", "Capilla y patio", sumarDias(sabado, 14), "Confirmado", [
      ["ramo-novia", 1],
      ["centro-alto", 10],
      ["arco", 1],
      ["corsage", 10],
    ]),
    encargo("Nadia y Rodrigo", "Jardín con laguna", sumarDias(sabado, 21), "Confirmado", [
      ["ramo-novia", 1],
      ["centro-bajo", 16],
      ["decoracion-auto", 1],
    ]),
    encargo("Olivia y Bruno", "Terraza", sumarDias(sabado, 28), "Cotizado", [
      ["ramo-novia", 1],
      ["centro-alto", 12],
      ["tocado", 2],
    ]),
    encargo("Paula y Gael", "Hacienda", sumarDias(sabado, 35), "Cotizado", [
      ["ramo-novia", 1],
      ["centro-bajo", 18],
      ["arco", 1],
      ["arreglo-frutal", 4],
    ]),
    encargo("Regina y Mateo", "Jardín", sumarDias(sabado, 49), "Cotizado", [
      ["ramo-novia", 1],
      ["corsage", 12],
    ]),
    encargo("Sofía y Nicolás", "Casona con patio", sumarDias(sabado, 56), "Cotizado", [
      ["ramo-novia", 1],
      ["centro-alto", 15],
      ["centro-bajo", 5],
      ["arco", 1],
    ]),
    encargo("Teresa y Javier", "Salón principal", sumarDias(sabado, 63), "Cotizado", [
      ["ramo-novia", 1],
      ["centro-bajo", 9],
    ]),
    encargo("Ursula y Adrián", "Terraza", sumarDias(sabado, 21), "Cancelado", [
      ["ramo-novia", 1],
      ["centro-alto", 7],
    ]),
    encargo("Valeria y Ernesto", "Jardín con laguna", enMes(1, 2), "Cancelado", [
      ["ramo-novia", 1],
      ["centro-bajo", 11],
      ["arco", 1],
    ]),
    encargo("Ximena y Leonel", "Jardín", sumarDias(sabado, 70), "Cotizado", []),
  ];
  const de = (pareja: string) => ent.encargos.find((e) => e.pareja === pareja)!;
  de("Ursula y Adrián").motivoCancelacion = "La pareja cambió de fecha y de ciudad";
  de("Valeria y Ernesto").motivoCancelacion = "Boda pospuesta sin fecha nueva";

  // Compras de esta semana: casi todo está, pero faltan 3 paquetes de rosas, el lisianthus y la peonía.
  const semana = lunesDe(sabado);
  for (const l of listaDeCompras(ent, semana)) {
    if (l.insumo.id === "lisianthus" || l.insumo.id === "peonia") continue;
    ent.compras.push({
      semana,
      insumoId: l.insumo.id,
      paquetes: l.insumo.id === "rosa-blanca" ? l.paquetes - 3 : l.paquetes,
      precioReal: null,
    });
  }
  const etapa = (pareja: string, recetaId: string, e: Etapa, hechas = 0) =>
    Object.assign(
      de(pareja).piezas.find((p) => p.recetaId === recetaId)!,
      { etapa: e, hechas },
    );
  etapa("Inés y Pablo", "centro-bajo", "En proceso", 6);
  etapa("Inés y Pablo", "corsage", "Montada", 8);
  etapa("Laura y Emilio", "centro-bajo", "En proceso", 3);
  etapa("Laura y Emilio", "decoracion-auto", "En Lista");

  // Los 6 comandos pasan por el mismo motor que usa la app, así que sus eventos y propuestas son reales.
  // Se aplican una sola vez, al armar la semilla: al abrir la app no se vuelven a ejecutar.
  let snap = base;
  const ayer = sumarDias(hoy, -1);
  let paso = 0;
  const correr = <T extends TipoComando>(
    tipo: T,
    rol: Rol,
    datos: Cargas[T],
    esperado: "aplicado" | "rechazado",
  ) => {
    paso += 1;
    const cmd = {
      id: `cmd-semilla-${paso}`,
      tipo,
      rol,
      fecha: `${ayer}T${15 + paso}:00:00.000Z`,
      revisionBase: snap.revision,
      datos,
    } as Comando;
    const r = aplicar(snap, cmd);
    if (r.estado !== esperado)
      throw new Error(`Semilla: ${tipo} quedó ${r.estado}${"motivo" in r ? ` (${r.motivo})` : ""}`);
    snap = (r as { snapshot: Snapshot }).snapshot;
  };
  correr("ConfirmarEncargo", "Coordinación", { encargoId: de("Teresa y Javier").id }, "aplicado");
  correr(
    "RegistrarCompra",
    "Taller",
    { semana, insumoId: "peonia", comprado: true, precioReal: 95 },
    "aplicado",
  );
  // La compra propuso subir el catálogo; otra persona lo revisó y lo dejó como estaba.
  correr(
    "ResolverPropuesta",
    "Dirección",
    { propuestaId: "prop-cmd-semilla-2-peonia", aceptar: false },
    "aplicado",
  );
  const helena = de("Helena y Marco");
  correr(
    "CerrarEncargo",
    "Dirección",
    {
      encargoId: helena.id,
      horasReales: Math.round(cotizarEncargo(helena, ent).horas * 1.1 * 2) / 2,
      preciosReales: Object.fromEntries(
        cotizarEncargo(helena, ent).insumos.map(({ insumoId }) => {
          const p = buscar(INSUMOS, insumoId).precio;
          return [insumoId, insumoId === "hortensia" ? 70 : insumoId === "rosa-blanca" ? 19.5 : p];
        }),
      ),
    },
    "aplicado",
  );
  correr(
    "ProponerAjuste",
    "Dirección",
    { encargoId: helena.id, monto: 650, motivo: "flete de último momento" },
    "aplicado",
  );
  correr(
    "CrearEncargo",
    "Coordinación",
    {
      pareja: "Yolanda y Félix",
      email: "yolanda.felix@example.com",
      salon: "Terraza",
      fechaEvento: sumarDias(ayer, 6),
    },
    "rechazado",
  );
  return snap;
}
