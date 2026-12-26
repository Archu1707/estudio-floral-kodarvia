import { describe, expect, it } from "vitest";
import {
  aInventario,
  consumoDeReceta,
  costoPieza,
  cotizar,
  cotizarEncargo,
  faltantesDePieza,
  listaDeCompras,
  precioSugerido,
  hojaDeCubeta,
  resumenCierre,
} from "./calculo";
import { COSTEO, INSUMOS, RECETAS } from "./catalogo";
import { aplicar } from "./comandos";
import { aCsv, conciliarPanel, filasDeExportacion, reconstruirCaso } from "./conciliacion";
import { diaSemana, fechaLocal, hoy, lunesDe, mesDe, sumarDias } from "./fechas";
import { pct } from "./formato";
import { calcularMetricas, serieMensual, ultimosMeses } from "./metricas";
import { crearSemilla } from "./semilla";
import { interpretar, validar } from "./snapshot";
import { Tienda, type Almacen } from "./tienda";
import type { Cargas, Comando, Encargo, Insumo, Receta, Rol, Snapshot, TipoComando } from "./tipos";

const HOY = "2026-12-26";
const AHORA = `${HOY}T18:00:00.000Z`;
const clon = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const memoria = () => {
  const m = new Map<string, string>();
  return {
    m,
    roto: false,
    getItem: (k: string) => m.get(k) ?? null,
    setItem(k: string, v: string) {
      if (this.roto) throw new Error("QuotaExceededError");
      m.set(k, v);
    },
  };
};
const nueva = (almacen: Almacen = memoria()) => new Tienda(almacen, "k", () => crearSemilla(HOY));
let n = 0;
const hacer = <T extends TipoComando>(
  t: Tienda,
  tipo: T,
  datos: Cargas[T],
  rol: Rol = "Dirección",
  id = `c${++n}`,
) => t.ejecutar(id, tipo, rol, datos, AHORA);
const enc = (t: Tienda, pareja: string): Encargo =>
  t.leer().entidades.encargos.find((e) => e.pareja === pareja)!;
const alta = (fechaEvento: string) => ({
  pareja: "Zoe y Raúl",
  email: "zoe@example.com",
  salon: "Jardín",
  fechaEvento,
});

const rosa: Insumo = {
  id: "r",
  nombre: "Rosa",
  plural: "rosas",
  unidad: "tallo",
  precio: 20,
  mermaPct: 0,
  paquete: 25,
};
const receta = (cantidad: number, unidad: "tallo" | "docena", horas = 0): Receta => ({
  id: "x",
  nombre: "X",
  horas,
  margenPct: 40,
  lineas: [{ insumoId: "r", cantidad, unidad }],
});

describe("costeo", () => {
  it("10 arreglos × 3 tallos = 30 tallos × $20 = $600", () => {
    expect(consumoDeReceta(receta(3, "tallo"), [rosa], 10)[0]).toMatchObject({
      neta: 30,
      costo: 600,
    });
  });
  it("costo = Σ(cantidad·precio/(1−merma)) + horas·180, y sigue al precio", () => {
    const ctx = { insumos: [{ ...rosa, mermaPct: 10 }], costeo: COSTEO };
    expect(costoPieza(receta(9, "tallo", 2), ctx)).toBeCloseTo((9 * 20) / 0.9 + 360);
    expect(
      costoPieza(receta(9, "tallo", 2), {
        ...ctx,
        insumos: [{ ...rosa, mermaPct: 10, precio: 40 }],
      }),
    ).toBeCloseTo((9 * 40) / 0.9 + 360);
  });
  it("convierte la unidad de receta a la de inventario", () => {
    const i = (id: string) => INSUMOS.find((x) => x.id === id)!;
    expect(aInventario(80, "cm", i("cinta"))).toBeCloseTo(0.8);
    expect(aInventario(600, "g", i("fruta"))).toBeCloseTo(0.6);
    expect(aInventario(2, "docena", i("rosa-blanca"))).toBe(24);
    expect(aInventario(2, "paquete", i("rosa-blanca"))).toBe(50);
    expect(() => aInventario(1, "g", i("rosa-blanca"))).toThrow();
  });
  it("precio sugerido redondeado a decena", () => {
    expect(precioSugerido(600, 40)).toBe(1000);
    expect(precioSugerido(603, 40)).toBe(1010); // 1005
    expect(precioSugerido(602, 40)).toBe(1000); // 1003.3
  });
  it("el total nunca baja de $15,000", () => {
    const ctx = { insumos: INSUMOS, recetas: RECETAS, costeo: COSTEO };
    const chico = cotizar([{ id: "a", recetaId: "corsage", cantidad: 1 }], ctx);
    expect(chico.total).toBe(15000);
    expect(chico.anticipo).toBe(7500);
    const grande = cotizar([{ id: "a", recetaId: "arco", cantidad: 5 }], ctx);
    expect(grande.total).toBe(grande.subtotal + 4000);
    expect(grande.ajusteMinimo).toBe(0);
    expect(grande.costo).toBeCloseTo(grande.costoInsumos + grande.manoObra + 2500);
    expect(grande.total).toBeGreaterThan(15000);
  });
});

describe("briefing", () => {
  const ctx = { insumos: INSUMOS, recetas: RECETAS, costeo: COSTEO };
  it("trae 16 insumos y 8 recetas, y el ramo de novia cuadra a mano", () => {
    expect([INSUMOS.length, RECETAS.length]).toEqual([16, 8]);
    // 15·18/0.9 + 6·28/0.85 + 3·85/0.8 + 6·12/0.95 + 2·12/0.9 + 10·2/0.95 + 2 h·180 = 1,299.91
    const q = cotizar([{ id: "a", recetaId: "ramo-novia", cantidad: 1 }], ctx);
    expect(q.lineas[0]!.costoUnitario).toBeCloseTo(1299.91, 2);
    expect(q.lineas[0]!.precioUnitario).toBe(2890); // ÷ 0.45 = 2,888.68
    expect(q).toMatchObject({
      subtotal: 2890,
      montajePrecio: 4000,
      ajusteMinimo: 8110,
      total: 15000,
    });
  });
});

describe("escenario del encargo", () => {
  const ctx = { insumos: INSUMOS, recetas: RECETAS, costeo: COSTEO };
  const s = crearSemilla(HOY);
  const boda: Encargo = {
    ...clon(s.entidades.encargos.find((e) => e.estado === "Montado" || e.estado === "Cerrado")!),
    piezas: (
      [
        ["ramo-novia", 1],
        ["centro-alto", 15],
        ["arco", 1],
        ["corsage", 6],
      ] as const
    ).map(([recetaId, cantidad], i) => ({
      id: `p${i}`,
      recetaId,
      cantidad,
      etapa: "Montada",
      hechas: cantidad,
    })),
    congelado: { fecha: AHORA, ...ctx },
  };
  it("ramo, 15 centros altos, arco y 6 corsages dan las cantidades y el precio del brief", () => {
    const q = cotizarEncargo(boda, s.entidades);
    const neta = (id: string) => q.insumos.find((i) => i.insumoId === id)!.neta;
    expect(["rosa-blanca", "eucalipto", "lisianthus", "espuma"].map(neta)).toEqual([
      237, 86, 36, 27,
    ]);
    expect(q.horas).toBe(26.5);
    expect(q.total).toBe(36290);
    expect(Math.round(q.margenPct)).toBe(45);
  });
  it("rosas 18 % más caras bajan el margen real a 42 %", () => {
    const r = resumenCierre(boda, s.entidades, {
      preciosReales: { "rosa-blanca": 18 * 1.18 },
      horasReales: 26.5,
      ajustes: [],
    });
    expect(r.filas.find((f) => f.id === "rosa-blanca")!.diferenciaPct).toBeCloseTo(18);
    expect(Math.round(r.margenRealPct)).toBe(42);
  });
});

describe("semilla", () => {
  const s = crearSemilla(HOY);
  const e = s.entidades.encargos;
  it("tiene los conteos pedidos", () => {
    const con = (x: string) => e.filter((y) => y.estado === x).length;
    expect(e).toHaveLength(22);
    expect(con("Cerrado")).toBe(8);
    expect(con("Cancelado")).toBe(2);
    expect(s.comandos.map((c) => c.estado).sort()).toEqual([
      ...Array(5).fill("aplicado"),
      "rechazado",
    ]);
    // Los aplicados tienen revisiones consecutivas y el rechazado no dejó ningún evento.
    const aplicados = s.comandos.filter((c) => c.estado === "aplicado");
    expect(aplicados.map((c) => c.revisionEsperada)).toEqual([0, 1, 2, 3, 4]);
    expect(s.revision).toBe(5);
    const rechazado = s.comandos.find((c) => c.estado === "rechazado")!;
    expect(s.eventos.some((v) => v.comandoId === rechazado.id)).toBe(false);
    expect(s.entidades.propuestas.map((p) => [p.tipo, p.estado])).toEqual([
      ["precio", "Rechazada"],
      ["ajuste", "Pendiente"],
    ]);
    const [precio] = s.entidades.propuestas;
    expect(precio!.creador).not.toBe(precio!.decision!.decisor);
    expect(s.entidades.insumos.find((i) => i.id === "peonia")!.precio).toBe(85);
    expect(s.comandos.filter((c) => c.tipo === "CerrarEncargo")).toHaveLength(1);
    expect(s.comandos.filter((c) => c.tipo === "ProponerAjuste")).toHaveLength(1);
    expect(e.flatMap((x) => x.cierre?.ajustes ?? [])).toHaveLength(0);
    expect(e.every((x) => x.email.endsWith("@example.com"))).toBe(true);
  });
  it("al menos 3 cerrados con margen real menor al previsto", () => {
    const peor = e
      .filter((x) => x.cierre)
      .filter((x) => {
        const r = resumenCierre(x, s.entidades, x.cierre!);
        return r.margenReal < r.margenPrevisto;
      });
    expect(peor.length).toBeGreaterThanOrEqual(3);
    expect(peor.length).toBeLessThan(8);
  });
  it("un solo sábado con 3 bodas activas, y es válida cualquier día del año", () => {
    for (let i = 0; i < 366; i++) {
      const dia = sumarDias(HOY, i);
      const x = validar(clon(crearSemilla(dia)));
      const porDia = new Map<string, number>();
      x.entidades.encargos
        .filter((y) => y.estado === "Confirmado" || y.estado === "En producción")
        .forEach((y) => porDia.set(y.fechaEvento, (porDia.get(y.fechaEvento) ?? 0) + 1));
      const triples = [...porDia].filter(([f, c]) => c === 3 && diaSemana(f) === 5);
      expect(triples, dia).toHaveLength(1);
      const lista = listaDeCompras(x.entidades, lunesDe(triples[0]![0]));
      expect(lista.find((l) => l.insumo.id === "rosa-blanca")!.faltan, dia).toBe(3);
      expect(x.entidades.propuestas, dia).toHaveLength(2);
    }
  });
});

describe("encargos", () => {
  it("a menos de 10 días no se crea; a 10 sí", () => {
    const t = nueva();
    expect(hacer(t, "CrearEncargo", alta(sumarDias(HOY, 9)))).toMatchObject({
      ok: false,
      causa: "rechazado",
    });
    expect(t.leer().entidades.encargos).toHaveLength(22);
    expect(hacer(t, "CrearEncargo", alta(sumarDias(HOY, 10)))).toMatchObject({ ok: true });
    expect(t.leer().entidades.encargos).toHaveLength(23);
  });
  it("los datos se editan solo en Cotizado y con las mismas reglas", () => {
    const t = nueva();
    const { id } = enc(t, "Olivia y Bruno");
    const datos = { encargoId: id, ...alta("2027-06-05") };
    expect(hacer(t, "EditarEncargo", datos, "Taller").ok).toBe(false);
    expect(hacer(t, "EditarEncargo", { ...datos, fechaEvento: sumarDias(HOY, 9) }).ok).toBe(false);
    expect(hacer(t, "EditarEncargo", datos, "Coordinación").ok).toBe(true);
    expect(enc(t, "Zoe y Raúl")).toMatchObject({ id, salon: "Jardín", fechaEvento: "2027-06-05" });
    hacer(t, "ConfirmarEncargo", { encargoId: id });
    expect(hacer(t, "EditarEncargo", { ...datos, salon: "Otro" }).ok).toBe(false);
  });
  it("solo acepta correos ficticios", () => {
    expect(
      hacer(nueva(), "CrearEncargo", { ...alta("2027-06-05"), email: "real@gmail.com" }).ok,
    ).toBe(false);
  });
  it("confirmar congela recetas y precios, registra 50 % y ya no deja editar", () => {
    const t = nueva();
    const olivia = enc(t, "Olivia y Bruno");
    const antes = cotizarEncargo(olivia, t.leer().entidades);
    expect(hacer(t, "ConfirmarEncargo", { encargoId: olivia.id }).ok).toBe(true);
    expect(enc(t, "Olivia y Bruno").anticipo!.monto).toBeCloseTo(antes.total / 2);
    const cat = clon(t.leer().entidades);
    const cara = { ...cat.insumos.find((i) => i.id === "rosa-blanca")!, precio: 200 };
    const r0 = cat.recetas.find((r) => r.id === "ramo-novia")!;
    const paulaAntes = cotizarEncargo(enc(t, "Paula y Gael"), t.leer().entidades).costo;
    expect(
      hacer(t, "GuardarCatalogo", {
        insumos: [cara],
        recetas: [{ ...r0, horas: 99 }],
        costeo: null,
      }).ok,
    ).toBe(true);
    expect(cotizarEncargo(enc(t, "Olivia y Bruno"), t.leer().entidades)).toEqual(antes);
    expect(cotizarEncargo(enc(t, "Paula y Gael"), t.leer().entidades).costo).toBeGreaterThan(
      paulaAntes,
    );
    expect(hacer(t, "GuardarPiezas", { encargoId: olivia.id, piezas: [] })).toMatchObject({
      ok: false,
      causa: "rechazado",
    });
  });
});

describe("compras y producción", () => {
  const semana = lunesDe("2027-01-02");
  it("suma solo Confirmados y En producción, y redondea al paquete", () => {
    const t = nueva();
    const ent = t.leer().entidades;
    const activas = ent.encargos.filter(
      (e) =>
        ["Confirmado", "En producción"].includes(e.estado) && lunesDe(e.fechaEvento) === semana,
    );
    expect(activas).toHaveLength(4);
    const bruta = activas.reduce(
      (s, e) => s + cotizarEncargo(e, ent).insumos.find((i) => i.insumoId === "rosa-blanca")!.bruta,
      0,
    );
    const l = listaDeCompras(ent, semana).find((x) => x.insumo.id === "rosa-blanca")!;
    expect(l.unidades).toBeCloseTo(bruta);
    expect(l.paquetes).toBe(Math.ceil(bruta / 25));
    const cot = enc(t, "Olivia y Bruno");
    expect(listaDeCompras(ent, lunesDe(cot.fechaEvento))).toEqual([]);
  });
  it("cancelar un Confirmado lo saca de su semana", () => {
    const t = nueva();
    const antes = listaDeCompras(t.leer().entidades, semana).find(
      (l) => l.insumo.id === "estructura-arco",
    );
    expect(antes).toBeTruthy();
    expect(
      hacer(t, "CancelarEncargo", { encargoId: enc(t, "Julia y Andrés").id, motivo: "Prueba" }).ok,
    ).toBe(true);
    expect(
      listaDeCompras(t.leer().entidades, semana).find((l) => l.insumo.id === "estructura-arco"),
    ).toBeUndefined();
  });
  it("una pieza no pasa a Lista sin insumos comprados; comprados sí, hasta quedar Montado", () => {
    const t = nueva();
    const julia = () => enc(t, "Julia y Andrés");
    const mover = (piezaId: string, etapa: "En Lista" | "En proceso" | "Montada") =>
      hacer(t, "MoverPieza", { encargoId: julia().id, piezaId, etapa }, "Taller");
    const p0 = julia().piezas[0]!;
    const r = mover(p0.id, "En Lista");
    expect(r).toMatchObject({ ok: false, causa: "rechazado" });
    expect(r.ok ? "" : r.motivo).toContain("rosa blanca");
    for (const l of listaDeCompras(t.leer().entidades, semana).filter((x) => !x.comprado)) {
      expect(
        hacer(
          t,
          "RegistrarCompra",
          { semana, insumoId: l.insumo.id, comprado: true, precioReal: null },
          "Taller",
        ).ok,
      ).toBe(true);
    }
    expect(faltantesDePieza(t.leer().entidades, julia(), p0)).toEqual([]);
    for (const p of julia().piezas) {
      expect(mover(p.id, "Montada").ok).toBe(false);
      expect(mover(p.id, "En Lista").ok).toBe(true);
      expect(mover(p.id, "En proceso").ok).toBe(true);
      expect(mover(p.id, "Montada").ok).toBe(false);
      expect(
        hacer(
          t,
          "ContarUnidades",
          { encargoId: julia().id, piezaId: p.id, hechas: p.cantidad },
          "Taller",
        ).ok,
      ).toBe(true);
      expect(mover(p.id, "Montada").ok).toBe(true);
    }
    expect(julia().estado).toBe("Montado");
    expect(
      hacer(
        t,
        "RegistrarCompra",
        { semana, insumoId: "rosa-blanca", comprado: false, precioReal: null },
        "Taller",
      ).ok,
    ).toBe(false);
  });
  it("lo comprado para una boda ya montada no cubre a otra que se confirma después", () => {
    const s = crearSemilla(HOY);
    const [a, b] = s.entidades.encargos.filter((e) => e.fechaEvento === "2027-01-02");
    s.entidades.encargos = [
      { ...a!, estado: "Montado" },
      { ...b!, estado: "Confirmado" },
    ];
    s.entidades.compras = [];
    const soloA = clon(s.entidades);
    soloA.encargos[1]!.estado = "Cotizado";
    soloA.encargos[0]!.estado = "Confirmado";
    s.entidades.compras = listaDeCompras(soloA, semana).map((l) => ({
      semana,
      insumoId: l.insumo.id,
      paquetes: l.paquetes,
      precioReal: null,
    }));
    expect(
      listaDeCompras(s.entidades, semana).find((l) => l.insumo.id === "rosa-blanca")!.faltan,
    ).toBeGreaterThan(0);
  });
});

describe("cierre", () => {
  it("previsto, real y diferencia por insumo en $ y %", () => {
    const s = crearSemilla(HOY);
    const helena = s.entidades.encargos.find((e) => e.pareja === "Helena y Marco")!;
    const r = resumenCierre(helena, s.entidades, helena.cierre!);
    const h = r.filas.find((f) => f.id === "hortensia")!;
    expect(h.real / h.previsto).toBeCloseTo(70 / 65);
    expect(h.diferenciaPct).toBeCloseTo((70 / 65 - 1) * 100);
    expect(r.margenReal).toBeCloseTo(
      r.margenPrevisto - r.filas.reduce((a, f) => a + f.diferencia, 0) - r.manoObra.diferencia,
    );
  });
});

describe("métricas", () => {
  const { entidades: ent } = crearSemilla(HOY);
  const meses = ultimosMeses(mesDe(HOY));
  it("concilia facturación, margen y conteos", () => {
    const m = calcularMetricas(ent, meses);
    expect(m.cerrados).toBe(8);
    expect(m.porTipo.reduce((s, t) => s + t.ingreso, 0)).toBeCloseTo(m.facturacion!, 4);
    expect(m.porTipo.reduce((s, t) => s + t.margen, 0)).toBeCloseTo(m.margenReal!, 4);
    expect(m.porEstado.reduce((s, x) => s + x.cantidad, 0)).toBe(m.encargos);
    const serie = serieMensual(ent, mesDe(HOY));
    expect(serie.reduce((s, x) => s + (x.facturado ?? 0), 0)).toBeCloseTo(m.facturacion!, 4);
    expect(serie.reduce((s, x) => s + (x.costoReal ?? 0), 0)).toBeCloseTo(m.costoReal!, 4);
    expect(m.desvios).toHaveLength(5);
  });
  it("sin cierres no inventa ceros", () => {
    const m = calcularMetricas(ent, ["2020-01"]);
    expect([m.facturacion, m.margenRealPct, m.horasReales]).toEqual([null, null, null]);
    expect(pct(m.margenRealPct)).toBe("Sin datos");
  });
});

describe("trazabilidad y conciliación", () => {
  const helena = (t: Tienda) => enc(t, "Helena y Marco");
  const pendiente = (t: Tienda) =>
    t.leer().entidades.propuestas.find((p) => p.tipo === "ajuste" && p.estado === "Pendiente")!;

  it("comandos y eventos guardan actor, revisión, valor anterior, valor nuevo y motivo", () => {
    const t = nueva();
    const { id } = enc(t, "Julia y Andrés");
    const rev = t.leer().revision;
    hacer(t, "CancelarEncargo", { encargoId: id, motivo: "Prueba" }, "Coordinación");
    const s = t.leer();
    expect(s.comandos.at(-1)).toMatchObject({
      tipo: "CancelarEncargo",
      entidadId: id,
      revisionEsperada: rev,
      datos: { encargoId: id, motivo: "Prueba" },
    });
    expect(s.comandos.at(-1)!.actor).toBeTruthy();
    expect(s.eventos.at(-1)).toMatchObject({
      comandoId: s.comandos.at(-1)!.id,
      antes: { estado: "Confirmado" },
      despues: { estado: "Cancelado" },
      motivo: "Prueba",
    });
  });
  it("un rechazo queda anotado sin mover la revisión ni dejar eventos", () => {
    const t = nueva();
    const { revision, eventos, entidades } = t.leer();
    expect(hacer(t, "CrearEncargo", alta(HOY)).ok).toBe(false);
    expect(t.leer()).toMatchObject({ revision, eventos, entidades });
    expect(t.leer().comandos.at(-1)).toMatchObject({ estado: "rechazado" });
  });
  it("un ajuste aceptado se vincula a su propuesta y no reescribe el cierre", () => {
    const t = nueva();
    const original = clon(helena(t).cierre!);
    const costo = () => resumenCierre(helena(t), t.leer().entidades, helena(t).cierre!).costoReal;
    const antes = costo();
    const p = pendiente(t);
    expect(hacer(t, "ResolverPropuesta", { propuestaId: p.id, aceptar: true }, "Taller").ok).toBe(
      false,
    );
    expect(hacer(t, "ResolverPropuesta", { propuestaId: p.id, aceptar: true }).ok).toBe(true);
    expect(costo()).toBeCloseTo(antes + 650);
    const { ajustes, ...resto } = helena(t).cierre!;
    const { ajustes: _, ...restoOriginal } = original;
    expect(resto).toEqual(restoOriginal);
    expect(ajustes).toMatchObject([{ monto: 650, propuestaId: p.id }]);
    expect(reconstruirCaso(t.leer(), helena(t).id)!.every((x) => x.coincide)).toBe(true);
    expect(validar(clon(t.leer()))).toBeTruthy();
    // Ya resuelta, no se vuelve a decidir.
    expect(hacer(t, "ResolverPropuesta", { propuestaId: p.id, aceptar: false }).ok).toBe(false);
  });
  it("una propuesta sobre un valor que ya cambió no se puede aceptar", () => {
    const t = nueva();
    const semana = lunesDe("2027-01-02");
    const comprar = (precioReal: number) =>
      hacer(t, "RegistrarCompra", { semana, insumoId: "lisianthus", comprado: true, precioReal });
    comprar(40);
    comprar(42);
    const props = t.leer().entidades.propuestas.filter((p) => p.registroId === "lisianthus");
    expect(props.map((p) => p.estado)).toEqual(["Reemplazada", "Pendiente"]);
    const l = t.leer().entidades.insumos.find((i) => i.id === "lisianthus")!;
    hacer(t, "GuardarCatalogo", { insumos: [{ ...l, precio: 30 }], recetas: [], costeo: null });
    expect(hacer(t, "ResolverPropuesta", { propuestaId: props[1]!.id, aceptar: true }).ok).toBe(
      false,
    );
    expect(t.leer().entidades.insumos.find((i) => i.id === "lisianthus")!.precio).toBe(30);
  });
  it("archivar conserva el insumo y no deja archivar uno en uso", () => {
    const t = nueva();
    const { insumos, recetas } = t.leer().entidades;
    const rosaPalida = insumos.find((i) => i.id === "rosa-palida")!;
    const archivar = { insumos: [{ ...rosaPalida, archivado: true }], recetas: [], costeo: null };
    expect(hacer(t, "GuardarCatalogo", archivar).ok).toBe(false);
    const tocado = recetas.find((r) => r.id === "tocado")!;
    const lineas = tocado.lineas.filter((l) => l.insumoId !== rosaPalida.id);
    expect(hacer(t, "GuardarCatalogo", { ...archivar, recetas: [{ ...tocado, lineas }] }).ok).toBe(
      true,
    );
    expect(t.leer().entidades.insumos).toHaveLength(16);
  });
  it("el panel, los encargos y la exportación dan lo mismo con el mismo filtro", () => {
    const { entidades } = crearSemilla(HOY);
    const meses = ultimosMeses(mesDe(HOY));
    for (const rango of [meses, ...meses.map((m) => [m])])
      expect(conciliarPanel(entidades, rango).every((x) => x.coincide)).toBe(true);
    const csv = aCsv(filasDeExportacion(entidades, meses));
    expect(csv.split("\r\n")).toHaveLength(calcularMetricas(entidades, meses).encargos + 1);
    const fila = filasDeExportacion(entidades, meses)[0]!;
    expect(aCsv([{ ...fila, pareja: '=1+1 "x", y' }])).toContain(`"'=1+1 ""x"", y"`);
  });
  it("la hoja de la cubeta baja a medida que se cuentan unidades", () => {
    const { entidades } = crearSemilla(HOY);
    const ines = entidades.encargos.find((e) => e.pareja === "Inés y Pablo")!;
    const hoja = hojaDeCubeta(ines, entidades).find((x) => x.insumo.id === "rosa-blanca")!;
    // 15 del ramo + 8×10 centros + 2×8 corsages; hechos 6 centros y los 8 corsages.
    expect(hoja).toMatchObject({ total: 111, restan: 47 });
  });
  it("el día se decide con el calendario del estudio", () => {
    expect(fechaLocal(new Date("2027-01-02T04:00:00Z"))).toBe("2027-01-01");
  });
});

describe("comandos y almacenamiento", () => {
  it("mismo id = un efecto; con datos distintos se rechaza", () => {
    const t = nueva();
    const a = alta("2027-06-05");
    expect(hacer(t, "CrearEncargo", a, "Dirección", "fijo")).toEqual({ ok: true, repetido: false });
    const rev = t.leer().revision;
    expect(hacer(t, "CrearEncargo", a, "Dirección", "fijo")).toEqual({ ok: true, repetido: true });
    expect(hacer(t, "CrearEncargo", { ...a, salon: "Otro" }, "Dirección", "fijo")).toMatchObject({
      ok: false,
      causa: "conflicto",
    });
    expect(t.leer().revision).toBe(rev);
    expect(t.leer().entidades.encargos).toHaveLength(23);
  });
  it("una revisión desactualizada no cambia nada y se resuelve al actualizar", () => {
    const m = memoria();
    const a = nueva(m),
      b = nueva(m);
    expect(hacer(a, "CrearEncargo", alta("2027-06-05")).ok).toBe(true);
    const guardado = m.getItem("k");
    const visto = b.leer();
    expect(hacer(b, "CrearEncargo", alta("2027-06-12"))).toMatchObject({
      ok: false,
      causa: "desactualizado",
    });
    expect(m.getItem("k")).toBe(guardado);
    expect(b.leer()).toBe(visto);
    expect(b.hayCambiosFuera).toBe(true);
    b.recargar();
    expect(hacer(b, "CrearEncargo", alta("2027-06-12")).ok).toBe(true);
    expect(b.leer().entidades.encargos).toHaveLength(24);
  });
  it("un fallo de setItem conserva el estado y el mismo comando se puede reintentar", () => {
    const m = memoria();
    const t = nueva(m);
    const antes = t.leer();
    m.roto = true;
    expect(hacer(t, "CrearEncargo", alta("2027-06-05"), "Dirección", "z")).toMatchObject({
      ok: false,
      causa: "guardado",
    });
    expect(t.leer()).toBe(antes);
    m.roto = false;
    expect(hacer(t, "CrearEncargo", alta("2027-06-05"), "Dirección", "z")).toEqual({
      ok: true,
      repetido: false,
    });
  });
  it("persiste al volver a abrir", () => {
    const m = memoria();
    hacer(nueva(m), "CrearEncargo", alta("2027-06-05"));
    expect(nueva(m).leer().entidades.encargos).toHaveLength(23);
  });
  it("respeta los permisos de cada rol", () => {
    expect(hacer(nueva(), "CrearEncargo", alta("2027-06-05"), "Taller").ok).toBe(false);
  });
  it("aplicar no modifica el snapshot recibido", () => {
    const s = crearSemilla(HOY),
      txt = JSON.stringify(s);
    aplicar(s, {
      id: "q",
      tipo: "CrearEncargo",
      rol: "Dirección",
      fecha: AHORA,
      revisionBase: s.revision,
      datos: alta("2027-06-05"),
    } as Comando);
    expect(JSON.stringify(s)).toBe(txt);
  });
});

describe("copias y migración", () => {
  /** Las mismas entidades de la semilla, sin eventos ni comandos. */
  const v1 = () => ({ schemaVersion: 1, entidades: clon(crearSemilla(HOY).entidades) });
  it("v1 → v2 conserva ids y cantidades, con revisión 1 y listas vacías", () => {
    const antes = v1().entidades;
    const s = interpretar(JSON.stringify(v1()));
    expect([s.schemaVersion, s.revision, s.eventos, s.comandos]).toEqual([2, 1, [], []]);
    const { propuestas, ...resto } = s.entidades;
    const { propuestas: propuestasV1, ...restoV1 } = antes;
    expect(resto).toEqual(restoV1);
    expect(propuestas.map((p) => [p.id, p.cambios])).toEqual(
      propuestasV1.map((p) => [p.id, p.cambios]),
    );
  });
  it("una v1 con una referencia inexistente o truncada se rechaza entera", () => {
    const t = nueva();
    const visto = t.leer();
    const mala = v1();
    mala.entidades.encargos[0]!.piezas[0]!.recetaId = "no-existe";
    const truncada = JSON.stringify(v1()).slice(0, -200);
    const sinCompras = v1() as { entidades: Partial<Snapshot["entidades"]> };
    delete sinCompras.entidades.compras;
    for (const x of [JSON.stringify(mala), truncada, JSON.stringify(sinCompras)]) {
      expect(t.revisarCopia(x).ok).toBe(false);
      expect(t.restaurar(x)).toMatchObject({ ok: false, causa: "invalido" });
    }
    expect(t.leer()).toBe(visto);
  });
  it("al abrir con datos v1, los deja migrados", () => {
    const m = memoria();
    m.setItem("k", JSON.stringify(v1()));
    expect(nueva(m).leer().entidades.encargos).toHaveLength(22);
    expect((JSON.parse(m.getItem("k")!) as Snapshot).schemaVersion).toBe(2);
  });
  it("una copia inválida no restaura nada", () => {
    const m = memoria();
    const t = nueva(m);
    const guardado = m.getItem("k"),
      visto = t.leer();
    const buena = JSON.parse(t.exportar()) as Snapshot;
    const daños: ((s: Snapshot) => void)[] = [
      (s) => {
        s.entidades.encargos[21]!.piezas = [
          { id: "a", recetaId: "no-existe", cantidad: 1, etapa: "Pendiente", hechas: 0 },
        ];
      },
      (s) => {
        s.entidades.insumos[3]!.precio = -1;
      },
      (s) => {
        (s as Partial<Snapshot>).eventos = undefined as never;
      },
      (s) => {
        s.schemaVersion = 99;
      },
      (s) => {
        s.entidades.encargos.push(s.entidades.encargos[0]!);
      },
    ];
    for (const d of daños) {
      const x = clon(buena);
      d(x);
      expect(t.restaurar(JSON.stringify(x))).toMatchObject({ ok: false, causa: "invalido" });
    }
    expect(t.restaurar("{ esto no")).toMatchObject({ ok: false });
    expect(t.restaurar("null")).toMatchObject({ ok: false });
    expect(m.getItem("k")).toBe(guardado);
    expect(t.leer()).toBe(visto);
  });
  it("una copia válida se restaura completa", () => {
    const t = nueva();
    const copia = t.exportar();
    hacer(t, "CrearEncargo", alta("2027-06-05"));
    const rev = t.leer().revision;
    expect(t.restaurar(copia).ok).toBe(true);
    expect(t.leer().entidades.encargos).toHaveLength(22);
    expect(t.leer().revision).toBeGreaterThan(rev);
  });
  it("vaciar deja el catálogo y ningún encargo", () => {
    const t = nueva();
    expect(t.vaciar().ok).toBe(true);
    expect(t.leer().entidades.encargos).toEqual([]);
    expect(t.leer().entidades.insumos.length).toBeGreaterThan(0);
    expect(hoy()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
