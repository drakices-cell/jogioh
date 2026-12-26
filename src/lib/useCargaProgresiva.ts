import { useState } from "react";

/**
 * Muestra solo un bloque de cartas a la vez y permite cargar +20 con un botón.
 * Se reinicia al cambiar los filtros (clave), sin recargar al marcar favoritas.
 */
export function useCargaProgresiva<T>(lista: T[], clave: unknown, paso = 20) {
  const [estado, setEstado] = useState<{ clave: unknown; limite: number }>({
    clave,
    limite: paso,
  });
  const limite = estado.clave === clave ? estado.limite : paso;
  const visibles = lista.slice(0, limite);
  const faltan = Math.max(0, lista.length - visibles.length);

  return {
    visibles,
    faltan,
    total: lista.length,
    mostradas: visibles.length,
    paso,
    cargarMas: () =>
      setEstado((s) => ({
        clave,
        limite: (s.clave === clave ? s.limite : paso) + paso,
      })),
    cargarTodas: () => setEstado({ clave, limite: lista.length }),
  };
}
