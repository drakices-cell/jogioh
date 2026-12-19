import { COPIAS_MAX, EXTRA_MAX, MAZO_MAX, MAZOS_GUARDADOS_MAX, MAZO_MIN } from "./config";
import { Card, esExtra, nombre, nivel, norm } from "./cards";

export type Deck = {
  nombre: string;
  principal: string[]; // nombres exactos, con repetición
  extra: string[];
  fecha: string;
};

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignorar cuota */
  }
};

/* ---------- nombre del jugador ---------- */
export const getNombre = () => read<string>("jogioh_nombre", "");
export const setNombre = (n: string) => write("jogioh_nombre", n);

/* ---------- mazos ---------- */
export const getDecks = (): Deck[] => read<Deck[]>("jogioh_decks", []);
export const saveDecks = (d: Deck[]) =>
  write("jogioh_decks", d.slice(0, MAZOS_GUARDADOS_MAX));

export const getActiveDeck = (): Deck | null => read<Deck | null>("jogioh_deck_activo", null);
export const setActiveDeck = (d: Deck | null) => write("jogioh_deck_activo", d);

/* ---------- favoritos (compartidos feedback / galería / constructor) ---------- */
export const getFavoritos = (): string[] => read<string[]>("jogioh_favorites", []);
export const setFavoritos = (f: string[]) => write("jogioh_favorites", f);
export function alternarFavorito(n: string): string[] {
  const f = getFavoritos();
  const next = f.includes(n) ? f.filter((x) => x !== n) : [...f, n];
  setFavoritos(next);
  return next;
}

/* ---------- feedback ---------- */
export type Feedback = {
  cardLikes: Record<string, number>;
  cardWishlist: Record<string, number>;
  partidas: { fecha: string; cartasUsadas: string[] }[];
};
export const getFeedback = (): Feedback =>
  read<Feedback>("jogioh_feedback", { cardLikes: {}, cardWishlist: {}, partidas: [] });

export function guardarFeedback(
  likes: string[],
  wishlist: string[],
  cartasUsadas: string[]
) {
  const fb = getFeedback();
  likes.forEach((n) => (fb.cardLikes[n] = (fb.cardLikes[n] || 0) + 1));
  wishlist.forEach((n) => (fb.cardWishlist[n] = (fb.cardWishlist[n] || 0) + 1));
  fb.partidas.push({ fecha: new Date().toISOString().slice(0, 10), cartasUsadas });
  // wishlist y favoritos comparten la misma lista
  const favs = new Set([...getFavoritos(), ...wishlist]);
  setFavoritos([...favs]);
  write("jogioh_feedback", fb);
}

/* ---------- utilidades de mazo ---------- */
export function contar(nombres: string[]): Map<string, number> {
  const m = new Map<string, number>();
  nombres.forEach((n) => m.set(n, (m.get(n) || 0) + 1));
  return m;
}

export function validarMazo(
  principal: string[],
  extra: string[],
  catalogo: Card[]
): { ok: boolean; errores: string[] } {
  const errores: string[] = [];
  const idx = new Map<string, Card>(catalogo.map((c) => [nombre(c), c]));
  if (principal.length < MAZO_MIN)
    errores.push(`Mazo principal con ${principal.length}/${MAZO_MIN} cartas (mínimo 40).`);
  if (principal.length > MAZO_MAX)
    errores.push(`Mazo principal con ${principal.length}/${MAZO_MAX} cartas (máximo 60).`);
  if (extra.length > EXTRA_MAX)
    errores.push(`Extra Deck con ${extra.length}/${EXTRA_MAX} cartas (máximo 15).`);
  contar(principal).forEach((cant, n) => {
    if (cant > COPIAS_MAX) errores.push(`${n}: ${cant} copias (máximo ${COPIAS_MAX}).`);
    const c = idx.get(n);
    if (c && esExtra(c)) errores.push(`${n} es de Extra Deck, no puede ir en el mazo principal.`);
  });
  contar(extra).forEach((cant, n) => {
    if (cant > COPIAS_MAX) errores.push(`${n}: ${cant} copias en Extra (máximo ${COPIAS_MAX}).`);
    const c = idx.get(n);
    if (c && !esExtra(c)) errores.push(`${n} no es Fusión/Sincro/XYZ/Link, no va en el Extra Deck.`);
  });
  return { ok: errores.length === 0, errores };
}

export function barajar<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function mazoAleatorio(catalogo: Card[]): Deck {
  // Las cartas de Parte 0 no entran en mazos aleatorios (solo manual).
  const base = catalogo.filter((c) => (c.Parte || "").trim() !== "0");
  const legales = base.filter((c) => !esExtra(c));
  const monstruos = legales.filter((c) => c.cardType === "monster");
  const magicas = legales.filter((c) => c.cardType !== "monster"); // mágicas/trampas/campo/mixtas
  const monBajo = monstruos.filter((c) => {
    const nv = nivel(c);
    return nv === null || nv < 5;
  });
  const monAlto = monstruos.filter((c) => {
    const nv = nivel(c);
    return nv !== null && nv >= 5;
  });

  const counts = new Map<string, number>();
  const principal: string[] = [];
  const puede = (n: string) => (counts.get(n) || 0) < COPIAS_MAX;
  const push = (n: string) => {
    if (!puede(n)) return false;
    counts.set(n, (counts.get(n) || 0) + 1);
    principal.push(n);
    return true;
  };

  // Toma `need` cartas de un pool, priorizando sin repetir más de COPIAS_MAX.
  const tomar = (pool: Card[], need: number) => {
    const bag = barajar(pool);
    let guard = 0;
    while (need > 0 && guard++ < 5000) {
      const disponibles = bag.filter((c) => puede(nombre(c)));
      if (!disponibles.length) break;
      const c = disponibles[Math.floor(Math.random() * disponibles.length)];
      push(nombre(c));
      need--;
    }
  };

  // Principal (60): 2/3 monstruos (40) y 1/3 mágicas (20).
  // De esos 40 monstruos: 2/3 < 5 estrellas (27) y 1/3 >= 5 (13).
  const total = MAZO_MAX; // 60
  const objetivoMons = Math.round((total * 2) / 3); // 40
  const objetivoMag = total - objetivoMons; // 20
  const objetivoMonAlto = Math.round(objetivoMons / 3); // 13
  const objetivoMonBajo = objetivoMons - objetivoMonAlto; // 27

  tomar(monBajo, objetivoMonBajo);
  tomar(monAlto, objetivoMonAlto);
  // si faltan monstruos por falta de pool, completa con cualquier monstruo
  const monsActual = principal.filter((n) => {
    const c = base.find((x) => nombre(x) === n);
    return c?.cardType === "monster";
  }).length;
  if (monsActual < objetivoMons) tomar(monstruos, objetivoMons - monsActual);

  tomar(magicas, objetivoMag);
  // si faltan mágicas, completa con mágicas relajando repeticiones y luego con monstruos
  if (principal.length < total) tomar(magicas, total - principal.length);
  if (principal.length < total) tomar(monstruos, total - principal.length);

  // Extra Deck (15): 3-5 Links, resto mitad Sincro y mitad XYZ; si sobra 1, Fusión.
  const extraPool = base.filter((c) => esExtra(c));
  const porTipo = (t: string) =>
    extraPool.filter((c) => norm(c.Tipo || "").includes(norm(t)));
  const links = porTipo("link");
  const sincros = porTipo("sincro");
  const xyz = porTipo("xyz");
  const fusiones = porTipo("fusion");

  const exCounts = new Map<string, number>();
  const extra: string[] = [];
  const puedeEx = (n: string) => (exCounts.get(n) || 0) < COPIAS_MAX;
  const pushEx = (n: string) => {
    if (!puedeEx(n)) return false;
    exCounts.set(n, (exCounts.get(n) || 0) + 1);
    extra.push(n);
    return true;
  };
  const tomarEx = (pool: Card[], need: number) => {
    const bag = barajar(pool);
    let guard = 0;
    while (need > 0 && guard++ < 3000) {
      const disp = bag.filter((c) => puedeEx(nombre(c)));
      if (!disp.length) break;
      pushEx(nombre(disp[Math.floor(Math.random() * disp.length)]));
      need--;
    }
  };

  const linksObjetivo = 3 + Math.floor(Math.random() * 3); // 3..5
  tomarEx(links, Math.min(linksObjetivo, EXTRA_MAX));

  const restante = Math.max(0, EXTRA_MAX - extra.length);
  const sincroN = Math.floor(restante / 2);
  const xyzN = restante - sincroN; // la "otra mitad" (si impar, queda 1 más aquí)
  // Si sobra un espacio impar en total, el usuario pidió preferir fusión para ese hueco.
  // Interpretación práctica: repartir pares sincro/xyz y, si queda 1, usar fusión.
  if (restante % 2 === 1) {
    const pares = restante - 1;
    tomarEx(sincros, pares / 2);
    tomarEx(xyz, pares / 2);
    tomarEx(fusiones, 1);
  } else {
    tomarEx(sincros, sincroN);
    tomarEx(xyz, xyzN);
  }
  // rellenos si algún tipo falta en el catálogo
  if (extra.length < EXTRA_MAX) tomarEx(sincros, EXTRA_MAX - extra.length);
  if (extra.length < EXTRA_MAX) tomarEx(xyz, EXTRA_MAX - extra.length);
  if (extra.length < EXTRA_MAX) tomarEx(fusiones, EXTRA_MAX - extra.length);
  if (extra.length < EXTRA_MAX) tomarEx(links, EXTRA_MAX - extra.length);
  if (extra.length < EXTRA_MAX) tomarEx(extraPool, EXTRA_MAX - extra.length);

  return {
    nombre: `Mazo aleatorio ${new Date().toLocaleDateString("es-ES")}`,
    principal: barajar(principal),
    extra,
    fecha: new Date().toISOString(),
  };
}

/* ---------- importar / exportar ---------- */
export function exportarMazo(principal: string[], extra: string[]): string {
  const lines: string[] = ["=== MAZO PRINCIPAL ==="];
  contar(principal).forEach((cant, n) => lines.push(`${n} x${cant}`));
  lines.push("", "=== EXTRA DECK ===");
  if (!extra.length) lines.push("(vacío)");
  else contar(extra).forEach((cant, n) => lines.push(`${n} x${cant}`));
  return lines.join("\n");
}

export type ImportResult = {
  principal: string[];
  extra: string[];
  faltantes: string[];
  avisos: string[];
  fatal: string | null;
};

export function importarMazo(texto: string, catalogo: Card[]): ImportResult {
  const idx = new Map<string, Card>(catalogo.map((c) => [nombre(c), c]));
  const principal: string[] = [];
  const extra: string[] = [];
  const faltantes = new Set<string>();
  const avisos: string[] = [];
  let seccion: "p" | "e" = "p";

  texto.split(/\r?\n/).forEach((raw) => {
    const linea = raw.trim();
    if (!linea) return;
    if (/^===\s*MAZO PRINCIPAL/i.test(linea)) {
      seccion = "p";
      return;
    }
    if (/^===\s*EXTRA DECK/i.test(linea)) {
      seccion = "e";
      return;
    }
    if (/^\(vac[ií]o\)$/i.test(linea)) return;
    const m = linea.match(/^(.*\S)\s+x(\d+)$/);
    const n = m ? m[1].trim() : linea;
    const cant = m ? Math.max(1, parseInt(m[2], 10)) : 1;
    const card = idx.get(n);
    if (!card) {
      faltantes.add(n);
      return;
    }
    const destino = esExtra(card) ? extra : principal;
    if (esExtra(card) && seccion === "p") avisos.push(`"${n}" es de Extra Deck: se movió al Extra Deck.`);
    if (!esExtra(card) && seccion === "e") avisos.push(`"${n}" no es de Extra Deck: se movió al mazo principal.`);
    for (let i = 0; i < cant; i++) destino.push(n);
  });

  // tope de copias
  (["principal", "extra"] as const).forEach((k) => {
    const counts = new Map<string, number>();
    const arr = [...(k === "principal" ? principal : extra)];
    const out: string[] = [];
    arr.forEach((n) => {
      const c = counts.get(n) || 0;
      if (c >= COPIAS_MAX) return;
      counts.set(n, c + 1);
      out.push(n);
    });
    if (out.length !== arr.length)
      avisos.push(`Se redujeron copias a ${COPIAS_MAX} máximo en el ${k === "principal" ? "mazo principal" : "Extra Deck"}.`);
    if (k === "principal") principal.splice(0, principal.length, ...out);
    else extra.splice(0, extra.length, ...out);
  });

  let fatal: string | null = null;
  if (principal.length > MAZO_MAX) {
    fatal = `El mazo principal tiene ${principal.length} cartas (máximo ${MAZO_MAX}). Corrígelo e inténtalo de nuevo.`;
  } else if (extra.length > EXTRA_MAX) {
    fatal = `El Extra Deck tiene ${extra.length} cartas (máximo ${EXTRA_MAX}). Corrígelo e inténtalo de nuevo.`;
  }

  return { principal, extra, faltantes: [...faltantes], avisos, fatal };
}
