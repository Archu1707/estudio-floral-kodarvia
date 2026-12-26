import { aplicar } from "./comandos";
import { DatosInvalidos, interpretar } from "./snapshot";
import type { Cargas, Comando, Rol, Snapshot, TipoComando } from "./tipos";

export type Almacen = Pick<Storage, "getItem" | "setItem">;

export type Respuesta =
  | { ok: true; repetido: boolean }
  | {
      ok: false;
      causa: "rechazado" | "conflicto" | "desactualizado" | "guardado" | "invalido";
      motivo: string;
    };

const SIN_ESPACIO =
  "El navegador no pudo guardar. Todo sigue como estaba y tu formulario no se borró; liberá espacio o descargá una copia y probá de nuevo.";

/**
 * Dueña del estado. Primero escribe en localStorage y solo si eso funciona cambia lo que ve la pantalla,
 * así que un fallo de setItem nunca deja la app y el navegador en desacuerdo.
 */
export class Tienda {
  private oyentes = new Set<() => void>();
  private actual: Snapshot;
  /** Otra pestaña guardó una revisión distinta y esta todavía muestra la anterior. */
  hayCambiosFuera = false;
  /** Lo que se ve todavía no está en el navegador: falló el primer guardado. */
  sinGuardar = false;

  constructor(
    private almacen: Almacen,
    readonly clave: string,
    private semilla: () => Snapshot,
  ) {
    const crudo = almacen.getItem(clave);
    if (crudo === null) {
      this.actual = semilla();
      try {
        almacen.setItem(clave, JSON.stringify(this.actual));
      } catch {
        this.sinGuardar = true;
      }
    } else {
      this.actual = interpretar(crudo);
      // Una migración se deja escrita; si falla, los datos v1 siguen intactos y se migran otra vez al abrir.
      const texto = JSON.stringify(this.actual);
      if (texto !== crudo)
        try {
          almacen.setItem(clave, texto);
        } catch {
          this.sinGuardar = true;
        }
    }
  }

  /** Sube con cada aviso; es lo que React observa, porque hayCambiosFuera cambia sin tocar los datos. */
  version = 0;

  leer = () => this.actual;
  suscribir = (f: () => void) => {
    this.oyentes.add(f);
    return () => {
      this.oyentes.delete(f);
    };
  };
  private avisar() {
    this.version += 1;
    this.oyentes.forEach((f) => f());
  }

  private guardar(s: Snapshot): boolean {
    try {
      this.almacen.setItem(this.clave, JSON.stringify(s));
    } catch {
      return false;
    }
    this.actual = s;
    this.hayCambiosFuera = false;
    this.sinGuardar = false;
    this.avisar();
    return true;
  }

  private guardado(): Snapshot {
    const crudo = this.almacen.getItem(this.clave);
    return crudo === null ? this.actual : interpretar(crudo);
  }

  ejecutar<T extends TipoComando>(
    id: string,
    tipo: T,
    rol: Rol,
    datos: Cargas[T],
    fecha = new Date().toISOString(),
  ): Respuesta {
    let base: Snapshot;
    try {
      base = this.guardado();
    } catch (e) {
      if (!(e instanceof DatosInvalidos)) throw e;
      return {
        ok: false,
        causa: "invalido",
        motivo: `Lo guardado en este navegador está dañado (${e.message}). No se cambió nada.`,
      };
    }
    const r = aplicar(base, {
      id,
      tipo,
      rol,
      fecha,
      revisionBase: this.actual.revision,
      datos,
    } as Comando);
    switch (r.estado) {
      case "repetido":
        return r.original === "aplicado"
          ? { ok: true, repetido: true }
          : { ok: false, causa: "rechazado", motivo: r.motivo };
      case "desactualizado":
        this.hayCambiosFuera = true;
        this.avisar();
        return { ok: false, causa: "desactualizado", motivo: r.motivo };
      case "conflicto":
        return { ok: false, causa: "conflicto", motivo: r.motivo };
      case "rechazado":
        // El rechazo se anota en la bitácora si se puede; el motivo se muestra igual.
        this.guardar(r.snapshot);
        return { ok: false, causa: "rechazado", motivo: r.motivo };
      case "aplicado":
        return this.guardar(r.snapshot)
          ? { ok: true, repetido: false }
          : { ok: false, causa: "guardado", motivo: SIN_ESPACIO };
    }
  }

  /** Se llama con el evento «storage»: avisa, pero no cambia la pantalla por debajo de quien está escribiendo. */
  revisarAfuera() {
    try {
      this.hayCambiosFuera = this.guardado().revision !== this.actual.revision;
    } catch {
      this.hayCambiosFuera = true;
    }
    this.avisar();
  }

  recargar(): Respuesta {
    try {
      this.actual = this.guardado();
      this.hayCambiosFuera = false;
      this.avisar();
      return { ok: true, repetido: false };
    } catch (e) {
      return { ok: false, causa: "invalido", motivo: (e as Error).message };
    }
  }

  exportar = () => JSON.stringify(this.actual, null, 2);

  private reemplazar(s: Snapshot): Respuesta {
    let guardada = this.actual.revision;
    try {
      guardada = Math.max(guardada, this.guardado().revision);
    } catch {
      /* lo dañado se reemplaza */
    }
    // La revisión siempre avanza para que las demás pestañas noten el reemplazo.
    return this.guardar({ ...s, revision: Math.max(guardada, s.revision) + 1 })
      ? { ok: true, repetido: false }
      : { ok: false, causa: "guardado", motivo: SIN_ESPACIO };
  }

  /** Lee la copia sin escribir nada, para mostrar qué trae antes de confirmar. */
  revisarCopia(
    crudo: string,
  ): { ok: true; detalle: string } | { ok: false; causa: "invalido"; motivo: string } {
    const s = this.leerCopia(crudo);
    if ("motivo" in s) return s;
    const { encargos, insumos, recetas } = s.entidades;
    return {
      ok: true,
      detalle: `${encargos.length} encargos, ${insumos.length} insumos y ${recetas.length} recetas`,
    };
  }

  private leerCopia(crudo: string): Snapshot | { ok: false; causa: "invalido"; motivo: string } {
    try {
      return interpretar(crudo);
    } catch (e) {
      if (!(e instanceof DatosInvalidos)) throw e;
      return {
        ok: false,
        causa: "invalido",
        motivo: `La copia no se restauró y tus datos siguen igual. ${e.message}.`,
      };
    }
  }

  /** Todo o nada: la copia se valida entera antes de tocar lo guardado. */
  restaurar(crudo: string): Respuesta {
    const s = this.leerCopia(crudo);
    return "motivo" in s ? s : this.reemplazar(s);
  }

  reiniciar = () => this.reemplazar(this.semilla());
  vaciar = () => {
    const s = this.semilla();
    return this.reemplazar({
      ...s,
      eventos: [],
      comandos: [],
      entidades: { ...s.entidades, encargos: [], compras: [], propuestas: [] },
    });
  };
}
