import { COPIAS_MAX, EXTRA_MAX, MAZO_MAX, MAZOS_GUARDADOS_MAX, MAZO_MIN } from "./config";
import { Card, esExtra, nombre } from "./cards";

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
  const otros = legales.filter((c) => c.cardType !== "monster");
  const extraPool = base.filter((c) => esExtra(c));

  const pick = (pool: Card[], maxCopias = COPIAS_MAX) => {
    const counts = new Map<string, number>();
    const chosen: string[] = [];
    const shuffled = barajar(pool);
    for (const c of shuffled) {
      const n = nombre(c);
      const have = counts.get(n) || 0;
      if (have >= maxCopias) continue;
      counts.set(n, have + 1);
      chosen.push(n);
    }
    return chosen;
  };

  let mons = pick(monstruos);
  if (mons.length < 20) {
    // relaja copias si el catálogo es pequeño
    mons = pick(monstruos, 4);
  }
  let otrosSel = pick(otros);
  if (otrosSel.length < 10) otrosSel = pick(otros, 4);

  const principal: string[] = [];
  const counts = new Map<string, number>();
  const push = (n: string) => {
    const c = counts.get(n) || 0;
    if (c >= COPIAS_MAX) return false;
    counts.set(n, c + 1);
    principal.push(n);
    return true;
  };

  let guard = 0;
  while (principal.length < 20 && mons.length && guard++ < 500) {
    const n = mons[principal.length % mons.length];
    if (!push(n)) break;
  }
  guard = 0;
  while (principal.length < 30 && otrosSel.length && guard++ < 500) {
    const n = otrosSel[(principal.length - 20) % otrosSel.length];
    if (!push(n)) break;
  }
  guard = 0;
  const mezcla = barajar([...mons, ...otrosSel]);
  while (principal.length < 60 && guard++ < 2000) {
    const n = mezcla[Math.floor(Math.random() * mezcla.length)];
    if (!push(n)) break;
    if (mezcla.every((n) => (counts.get(n) || 0) >= COPIAS_MAX)) break;
  }

  const exCounts = new Map<string, number>();
  const extra: string[] = [];
  for (const c of barajar(extraPool)) {
    const n = nombre(c);
    const have = exCounts.get(n) || 0;
    if (have >= COPIAS_MAX) continue;
    exCounts.set(n, have + 1);
    extra.push(n);
    if (extra.length >= EXTRA_MAX) break;
  }

  return {
    nombre: `Mazo aleatorio ${new Date().toLocaleDateString("es-ES")}`,
    principal,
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
