import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { huellaDe } from "../comandos";
import { CLAVE_ROL, PREFIJO_BORRADOR } from "../config";
import type { Tienda } from "../tienda";
import type { Cargas, Comando, Entidades, Rol, Snapshot, TipoComando } from "../tipos";

interface Valor {
  tienda: Tienda;
  snap: Snapshot;
  ent: Entidades;
  rol: Rol | null;
  elegirRol: (r: Rol | null) => void;
}
const Ctx = createContext<Valor | null>(null);

export function Proveedor({ tienda, children }: { tienda: Tienda; children: ReactNode }) {
  useSyncExternalStore(
    tienda.suscribir,
    () => tienda.version,
    () => 0,
  );
  const [rol, setRol] = useState<Rol | null>(() => {
    // Cada pestaña recuerda su rol; una pestaña nueva empieza con el último elegido.
    const r = leerSeguro(sessionStorage, CLAVE_ROL) ?? leerSeguro(localStorage, CLAVE_ROL);
    return r === "Coordinación" || r === "Taller" || r === "Dirección" ? r : null;
  });
  const elegirRol = (r: Rol | null) => {
    setRol(r);
    escribirSeguro(sessionStorage, CLAVE_ROL, r);
    escribirSeguro(localStorage, CLAVE_ROL, r);
  };
  useEffect(() => {
    const oir = (e: StorageEvent) => {
      if (e.key === tienda.clave || e.key === null) tienda.revisarAfuera();
    };
    window.addEventListener("storage", oir);
    return () => window.removeEventListener("storage", oir);
  }, [tienda]);
  const snap = tienda.leer();
  return (
    <Ctx.Provider value={{ tienda, snap, ent: snap.entidades, rol, elegirRol }}>
      {children}
    </Ctx.Provider>
  );
}

export function useFloreria() {
  const v = useContext(Ctx);
  if (!v) throw new Error("Falta <Proveedor>");
  return v;
}

function leerSeguro(a: Storage, k: string) {
  try {
    return a.getItem(k);
  } catch {
    return null;
  }
}
function escribirSeguro(a: Storage, k: string, v: string | null) {
  try {
    if (v === null) a.removeItem(k);
    else a.setItem(k, v);
  } catch {
    /* el rol y los borradores son comodidad: si no caben, la app sigue */
  }
}

/**
 * Envía comandos con un id propio. Si el envío no llegó a registrarse (sin espacio o revisión vieja),
 * el reintento con los mismos datos reutiliza el id; cualquier otro caso estrena uno.
 */
export function useComando() {
  const { tienda, rol } = useFloreria();
  const [error, setError] = useState<string | null>(null);
  const pendiente = useRef<{ id: string; huella: string } | null>(null);
  const enviar = useCallback(
    <T extends TipoComando>(tipo: T, datos: Cargas[T]): boolean => {
      if (!rol) return false;
      const huella = huellaDe({ tipo, datos } as Pick<Comando, "tipo" | "datos">);
      if (pendiente.current?.huella !== huella) pendiente.current = { id: nuevoId(), huella };
      const r = tienda.ejecutar(pendiente.current.id, tipo, rol, datos);
      if (r.ok || r.causa === "rechazado" || r.causa === "conflicto") pendiente.current = null;
      setError(r.ok ? null : r.motivo);
      return r.ok;
    },
    [tienda, rol],
  );
  return { enviar, error, setError };
}

export const nuevoId = () =>
  typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Borrador que sobrevive a cambiar de pantalla y a recargar. null = no hay cambios sin guardar. */
export function useBorrador<T>(nombre: string) {
  const clave = PREFIJO_BORRADOR + nombre;
  const [borrador, setBorrador] = useState<T | null>(() => {
    try {
      return JSON.parse(leerSeguro(sessionStorage, clave) ?? "null") as T | null;
    } catch {
      return null;
    }
  });
  const guardar = useCallback(
    (v: T | null) => {
      setBorrador(v);
      escribirSeguro(sessionStorage, clave, v === null ? null : JSON.stringify(v));
    },
    [clave],
  );
  return [borrador, guardar] as const;
}

/* Rutas en el hash: funcionan igual en la vista previa, publicadas o abiertas desde un archivo. */
const suscribirRuta = (f: () => void) => {
  window.addEventListener("hashchange", f);
  return () => window.removeEventListener("hashchange", f);
};
export const useRuta = () =>
  useSyncExternalStore(
    suscribirRuta,
    () => window.location.hash.replace(/^#\/?/, ""),
    () => "",
  )
    .split("/")
    .map(decodeURIComponent);
export const ir = (ruta: string) => {
  window.location.hash = `/${ruta}`;
};
