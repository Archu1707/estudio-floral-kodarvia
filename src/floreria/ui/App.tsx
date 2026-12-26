import { useEffect, useState } from "react";
import { CLAVE_DATOS } from "../config";
import { crearSemilla } from "../semilla";
import { DatosInvalidos } from "../snapshot";
import { Tienda } from "../tienda";
import type { Rol } from "../tipos";
import { Catalogo } from "./Catalogo";
import { Cierre } from "./Cierre";
import { Compras } from "./Compras";
import { Proveedor, useFloreria, useRuta } from "./contexto";
import { Datos, DatosDañados } from "./Datos";
import { Detalle } from "./Detalle";
import { EditarEncargo, Encargos, NuevoEncargo } from "./Encargos";
import { Inicio } from "./Inicio";
import { Metricas } from "./Metricas";
import { Aviso, Boton, BOTON, cx } from "./piezas";
import { Produccion } from "./Produccion";

const PAGINAS: { ruta: string; nombre: string; roles: Rol[]; alPie?: boolean }[] = [
  { ruta: "encargos", nombre: "Encargos", roles: ["Coordinación", "Dirección"] },
  { ruta: "compras", nombre: "Compras", roles: ["Taller", "Dirección"] },
  { ruta: "produccion", nombre: "Producción", roles: ["Taller", "Dirección"] },
  { ruta: "cierre", nombre: "Cierre", roles: ["Dirección"] },
  { ruta: "catalogo", nombre: "Catálogo", roles: ["Dirección"] },
  { ruta: "metricas", nombre: "Métricas", roles: ["Dirección"] },
  {
    ruta: "datos",
    nombre: "Datos y bitácora",
    roles: ["Coordinación", "Taller", "Dirección"],
    alPie: true,
  },
];

type Arranque = { tienda: Tienda } | { error: string; crudo: string | null };

function abrir(): Arranque {
  let crudo: string | null = null;
  try {
    crudo = localStorage.getItem(CLAVE_DATOS);
    return { tienda: new Tienda(localStorage, CLAVE_DATOS, () => crearSemilla()) };
  } catch (e) {
    return {
      error:
        e instanceof DatosInvalidos
          ? e.message
          : "Este navegador no permite guardar datos. Revisá si bloquea el almacenamiento del sitio",
      crudo,
    };
  }
}

export function App() {
  // localStorage solo existe en el navegador: en el servidor se pinta la espera.
  const [arranque, setArranque] = useState<Arranque | null>(null);
  useEffect(() => setArranque(abrir()), []);
  if (!arranque) return <p className="p-8 text-center text-tenue">Poniendo agua en las cubetas…</p>;
  if ("error" in arranque)
    return <DatosDañados {...arranque} onReiniciado={() => setArranque(abrir())} />;
  return (
    <Proveedor tienda={arranque.tienda}>
      <Marco />
    </Proveedor>
  );
}

function Marco() {
  const { rol, tienda } = useFloreria();
  const [pagina = "", sub, accion] = useRuta();
  const actual = PAGINAS.find((p) => p.ruta === pagina);
  const [errorRecarga, setErrorRecarga] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pagina, sub, accion]);

  const aviso = tienda.hayCambiosFuera && (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4">
      <Aviso tono="nota">
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 basis-60">
            Otra pestaña guardó cambios. Actualizá para seguir; lo que estás escribiendo se
            conserva.
          </p>
          <Boton
            tipo="suave"
            onClick={() => {
              const r = tienda.recargar();
              setErrorRecarga(r.ok ? null : r.motivo);
            }}
          >
            Actualizar datos
          </Boton>
        </div>
        {errorRecarga && <p className="mt-2 text-vino">{errorRecarga}</p>}
      </Aviso>
    </div>
  );

  const sinGuardar = tienda.sinGuardar && (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4">
      <Aviso>
        Este navegador no pudo guardar los datos. Lo que ves se pierde al cerrar la pestaña. Liberá
        espacio o permití el almacenamiento del sitio.
      </Aviso>
    </div>
  );

  if (!actual || !rol)
    return (
      <>
        {sinGuardar}
        {aviso}
        <Inicio />
      </>
    );

  const menu = PAGINAS.filter((p) => !p.alPie && p.roles.includes(rol));
  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-verde text-white">
        <div
          className={cx(
            "mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 pt-3 md:pb-3",
            menu.length === 1 && "pb-3",
          )}
        >
          <a href="#/" className="py-2 font-titulo text-xl font-semibold">
            Estudio floral
          </a>
          <a
            href="#/"
            className="ml-auto inline-flex min-h-11 items-center rounded-md px-2 text-sm hover:bg-white/10 md:order-3"
          >
            {rol}
            <span className="ml-1.5 underline underline-offset-4">Cambiar</span>
          </a>
          {menu.length > 1 && (
            <nav
              aria-label="Pantallas"
              className="-mx-4 grid w-[calc(100%+2rem)] grid-cols-[repeat(auto-fit,minmax(5.75rem,1fr))] border-t border-white/20 md:mx-0 md:flex md:w-auto md:border-0"
            >
              {menu.map((p) => (
                <a
                  key={p.ruta}
                  href={`#/${p.ruta}`}
                  aria-current={p === actual ? "page" : undefined}
                  className={cx(
                    "inline-flex min-h-11 items-center justify-center px-2 text-sm font-medium md:rounded-md md:px-3",
                    p === actual ? "bg-crema text-verde" : "hover:bg-white/10",
                  )}
                >
                  {p.nombre}
                </a>
              ))}
            </nav>
          )}
        </div>
      </header>
      {aviso}
      <main className="mx-auto grid w-full max-w-6xl min-w-0 flex-1 content-start gap-6 px-4 py-6 sm:py-8">
        {!actual.roles.includes(rol) ? (
          <div className="grid justify-items-start gap-4">
            <p>
              {actual.nombre} es una pantalla de {actual.roles.join(" y ")}. Estás como {rol}.
            </p>
            <a href="#/" className={BOTON.fuerte}>
              Cambiar de rol
            </a>
          </div>
        ) : pagina === "encargos" ? (
          sub === "nuevo" ? (
            <NuevoEncargo />
          ) : sub && accion === "editar" ? (
            <EditarEncargo key={sub} id={sub} />
          ) : sub ? (
            <Detalle key={sub} id={sub} />
          ) : (
            <Encargos />
          )
        ) : pagina === "compras" ? (
          <Compras />
        ) : pagina === "produccion" ? (
          <Produccion />
        ) : pagina === "cierre" ? (
          <Cierre key={sub ?? ""} id={sub} />
        ) : pagina === "catalogo" ? (
          <Catalogo />
        ) : pagina === "metricas" ? (
          <Metricas />
        ) : (
          <Datos />
        )}
      </main>
      <footer className="border-t border-linea px-4 py-4 text-center text-sm text-tenue">
        Acceso local sin verificación de identidad. Datos sintéticos en este navegador.{" "}
        <a
          href="#/datos"
          className="inline-flex min-h-11 items-center px-2 text-verde underline underline-offset-4"
        >
          Datos y bitácora
        </a>
      </footer>
    </div>
  );
}
