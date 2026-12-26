import { encargosDeSemana } from "../calculo";
import { semanaTexto } from "../fechas";
import type { Rol } from "../tipos";
import { ir, useFloreria } from "./contexto";
import { fraseDeCompras, semanaProxima } from "./frases";
import { Mesa } from "./Mesa";
import { cx } from "./piezas";

const ROLES: { rol: Rol; hace: string; va: string }[] = [
  { rol: "Coordinación", hace: "Crea y edita encargos, cotiza y confirma.", va: "encargos" },
  {
    rol: "Taller",
    hace: "Ve la lista de compras, marca lo comprado y mueve piezas en producción.",
    va: "compras",
  },
  {
    rol: "Dirección",
    hace: "Todo lo anterior, más insumos, recetas, valores de costeo, cierre de encargos y métricas.",
    va: "metricas",
  },
];

export function Inicio() {
  const { rol, elegirRol, ent } = useFloreria();
  const semana = semanaProxima(ent);
  const bodas = encargosDeSemana(ent, semana).length;
  const frase = fraseDeCompras(ent, semana);
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col bg-[#8f6236]">
        <div className="flex-[3] bg-[#dfb8b1]" />
        <Mesa className="h-52 w-full shrink-0 sm:h-80 lg:h-auto" />
        <div className="flex-[2]" />
      </div>
      <main className="grid content-center gap-6 px-4 py-8 sm:px-10">
        <header className="grid gap-2">
          <h1 className="text-4xl text-verde sm:text-5xl">Estudio floral</h1>
          <p className="max-w-prose text-lg">
            {frase
              ? `La semana del ${semanaTexto(semana)} trae ${bodas} ${bodas === 1 ? "boda" : "bodas"}. ${frase.texto}`
              : "No hay bodas confirmadas por ahora. Buen momento para afilar las tijeras."}
          </p>
        </header>
        <section className="grid gap-3" aria-labelledby="quien">
          <h2 id="quien" className="text-2xl">
            ¿Quién entra al taller?
          </h2>
          {ROLES.map((r) => (
            <button
              key={r.rol}
              type="button"
              aria-pressed={rol === r.rol}
              onClick={() => {
                elegirRol(r.rol);
                ir(r.va);
              }}
              className={cx(
                "grid gap-0.5 rounded-lg border-2 px-5 py-4 text-left transition-colors hover:border-verde hover:bg-verde-claro",
                rol === r.rol ? "border-verde bg-verde-claro" : "border-linea bg-papel",
              )}
            >
              <span className="font-titulo text-xl font-semibold text-verde">{r.rol}</span>
              <span className="text-tenue">{r.hace}</span>
            </button>
          ))}
        </section>
        <div className="rounded-md bg-vino-claro px-4 py-3 text-vino">
          <p className="font-semibold">Acceso local sin verificación de identidad</p>
          <p>
            Cualquiera con este dispositivo puede entrar con cualquier rol. Los datos son sintéticos
            y viven solo en este navegador.
          </p>
        </div>
      </main>
    </div>
  );
}
