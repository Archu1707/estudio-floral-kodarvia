import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Estudio floral · Taller de bodas" },
      {
        name: "description",
        content: "Plantilla lista para sincronizar. Acceso local sin verificación de identidad.",
      },
      { property: "og:title", content: "Estudio floral · Taller de bodas" },
      { property: "og:description", content: "Plantilla lista para sincronizar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-cream px-6 text-center">
      <p className="rounded-full border border-forest/25 bg-forest/5 px-4 py-1.5 text-xs font-medium uppercase tracking-[0.18em] text-forest">
        Acceso local sin verificación de identidad
      </p>
      <h1 className="text-4xl font-semibold tracking-tight text-forest sm:text-5xl">
        Estudio floral · Taller de bodas
      </h1>
      <p className="text-base text-ink">Plantilla lista para sincronizar</p>
    </main>
  );
}
