export function descargar(texto: string, nombre: string, tipo = "application/json") {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** El portapapeles moderno puede estar bloqueado dentro de una vista previa; ahí se usa el método viejo. */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const foco = document.activeElement as HTMLElement | null;
    const area = Object.assign(document.createElement("textarea"), { value: texto });
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    let bien = false;
    try {
      bien = document.execCommand("copy");
    } catch {
      /* se muestra el texto para copiarlo a mano */
    }
    area.remove();
    foco?.focus();
    return bien;
  }
}
