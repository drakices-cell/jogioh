import { COPIAS_MAX, EXTRA_MAX, MAZO_MAX, MAZOS_GUARDADOS_MAX, MAZO_MIN } from "./config";
import { Card, esExtra, nombre, norm } from "./cards";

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

export type RandomDeckOpts = {
  total: number; // 40-60
  magias: number; // cantidad de magias/trampas/campo/mixtas
  magCampo: number;
  magMixta: number;
  magMagica: number;
  magTrampa: number;
  monNormales: number; // cantidad de monstruos normales (resto cantantes)
  pendulos: "pocos" | "normales" | "muchos";
  extraXyz: number;
  extraSincro: number;
  extraLink: number;
  incluirGemini: boolean;
  incluirRequiem: boolean;
  incluirFusiones: boolean;
  incluirHeaven: boolean;
};

export const RANDOM_DECK_DEFAULTS: RandomDeckOpts = {
  total: 60,
  magias: 20,
  magCampo: 2,
  magMixta: 2,
  magMagica: 10,
  magTrampa: 6,
  monNormales: 30,
  pendulos: "normales",
  extraXyz: 5,
  extraSincro: 5,
  extraLink: 5,
  incluirGemini: false,
  incluirRequiem: false,
  incluirFusiones: false,
  incluirHeaven: false,
};

function tipoIncluye(c: Card, t: string): boolean {
  return norm(`${c.Tipo || ""} ${c.Subtipo || ""}`).includes(norm(t));
}
function esMagiaTipo(c: Card): boolean {
  if (c.cardType === "monster") return false;
  const t = norm(c.Tipo || "");
  return /magica|spell|magia/.test(t) && !/tramp|mixt|campo/.test(t);
}
function esTrampaTipo(c: Card): boolean { return c.cardType !== "monster" && tipoIncluye(c, "trampa"); }
function esCampoTipo(c: Card): boolean { return c.cardType !== "monster" && tipoIncluye(c, "campo"); }
function esMixtaTipo(c: Card): boolean { return c.cardType !== "monster" && tipoIncluye(c, "mixt"); }
function esCantante(c: Card): boolean { return c.cardType === "monster" && tipoIncluye(c, "cantante"); }
function esGemini(c: Card): boolean { return c.cardType === "monster" && tipoIncluye(c, "gemini"); }
function esRequiem(c: Card): boolean { return tipoIncluye(c, "requiem"); }
function esHeaven(c: Card): boolean { return tipoIncluye(c, "heaven"); }
function esFusion(c: Card): boolean { return tipoIncluye(c, "fusion"); }

export function mazoAleatorio(catalogo: Card[], opts?: Partial<RandomDeckOpts>): Deck {
  const o: RandomDeckOpts = { ...RANDOM_DECK_DEFAULTS, ...(opts || {}) };
  // Las cartas de Parte 0 no entran en mazos aleatorios (solo manual).
  const base = catalogo.filter((c) => (c.Parte || "").trim() !== "0");
  const total = Math.max(MAZO_MIN, Math.min(MAZO_MAX, Math.round(o.total || MAZO_MAX)));
  const magiasObj = Math.max(0, Math.min(total, Math.round(o.magias)));
  const monsObj = total - magiasObj;

  const counts = new Map<string, number>();
  const principal: string[] = [];
  const puede = (n: string) => (counts.get(n) || 0) < COPIAS_MAX;
  const push = (n: string) => {
    if (!puede(n)) return false;
    counts.set(n, (counts.get(n) || 0) + 1);
    principal.push(n);
    return true;
  };
  const tomar = (pool: Card[], need: number) => {
    const bag = barajar(pool);
    let guard = 0;
    while (need > 0 && guard++ < 6000) {
      const disponibles = bag.filter((c) => puede(nombre(c)));
      if (!disponibles.length) break;
      const c = disponibles[Math.floor(Math.random() * disponibles.length)];
      push(nombre(c));
      need--;
    }
  };

  // --- MAGIAS / TRAMPAS / CAMPO / MIXTAS ---
  const spellsBase = base.filter((c) => c.cardType !== "monster" && !esExtra(c));
  const poolCampo = spellsBase.filter(esCampoTipo);
  const poolMixta = spellsBase.filter(esMixtaTipo);
  const poolTrampa = spellsBase.filter(esTrampaTipo);
  const poolMagica = spellsBase.filter((c) => esMagiaTipo(c) && !esCampoTipo(c));
  const poolSpellAny = spellsBase;

  const partesMag = [o.magCampo, o.magMixta, o.magMagica, o.magTrampa].map((n) => Math.max(0, Math.round(n)));
  const sumaMag = partesMag.reduce((a, b) => a + b, 0) || 1;
  const objetivosMag = partesMag.map((n) => Math.floor((n / sumaMag) * magiasObj));
  let remMag = magiasObj - objetivosMag.reduce((a, b) => a + b, 0);
  for (let i = 0; remMag > 0 && i < objetivosMag.length; i++, remMag--) objetivosMag[i]++;
  tomar(poolCampo, objetivosMag[0]);
  tomar(poolMixta, objetivosMag[1]);
  tomar(poolMagica, objetivosMag[2]);
  tomar(poolTrampa, objetivosMag[3]);
  if (principal.filter((n) => { const c = base.find(x=>nombre(x)===n); return c && c.cardType!=="monster" && !esExtra(c); }).length < magiasObj) {
    tomar(poolSpellAny, magiasObj - principal.filter((n) => { const c = base.find(x=>nombre(x)===n); return c && c.cardType!=="monster" && !esExtra(c); }).length);
  }

  // --- MONSTRUOS ---
  const monsBase = base.filter((c) => c.cardType === "monster" && !esExtra(c) && !esRequiem(c) && !esHeaven(c));
  const allowGemini = !!o.incluirGemini;
  const monsPermitidos = monsBase.filter((c) => allowGemini || !esGemini(c));
  const normalesPool = monsPermitidos.filter((c) => !esCantante(c));
  const cantantesPool = monsPermitidos.filter((c) => esCantante(c));
  const monNormalesObj = Math.max(0, Math.min(monsObj, Math.round(o.monNormales)));
  const monCantantesObj = Math.max(0, monsObj - monNormalesObj);

  const pendMode = o.pendulos || "normales";
  const contarMons = () => principal.filter((n)=>{ const c=base.find(x=>nombre(x)===n); return c && c.cardType==='monster' && !esExtra(c); }).length;
  const antesMons = contarMons();
  const tomarConPendulo = (pool: Card[], need: number) => {
    if (need <= 0) return;
    const pend = pool.filter((c) => norm(c.Pendulo) === "si");
    const noPend = pool.filter((c) => norm(c.Pendulo) !== "si");
    let pendNeed = pendMode === "pocos" ? Math.round(need * 0.15) : pendMode === "muchos" ? Math.round(need * 0.6) : Math.round(need * 0.33);
    pendNeed = Math.max(0, Math.min(need, pendNeed));
    const before = contarMons();
    tomar(pend.length ? pend : pool, pendNeed);
    const gotPend = contarMons() - before;
    const remaining = need - gotPend;
    if (remaining > 0) tomar(noPend.length ? noPend : pool, remaining);
  };
  tomarConPendulo(normalesPool, monNormalesObj);
  tomarConPendulo(cantantesPool, monCantantesObj);
  const monsActual = contarMons() - antesMons;
  if (monsActual < monsObj) tomar(monsPermitidos, monsObj - monsActual);
  if (contarMons() < monsObj) tomar(monsBase.length ? monsBase : monsPermitidos, monsObj - contarMons());

  // completar total (sin Parte 0)
  const legales = base.filter((c) => !esExtra(c) && (allowGemini || !esGemini(c)) && !esRequiem(c) && !esHeaven(c));
  if (principal.length < total) tomar(legales, total - principal.length);
  if (principal.length < total) tomar(spellsBase, total - principal.length);
  if (principal.length < total) tomar(monsPermitidos, total - principal.length);

  // --- EXTRA DECK ---
  const extraPoolAll = base.filter((c) => esExtra(c));
  const extraPool = extraPoolAll.filter((c) => {
    if (esRequiem(c)) return !!o.incluirRequiem;
    if (esHeaven(c)) return !!o.incluirHeaven;
    if (esFusion(c)) return !!o.incluirFusiones;
    return true;
  });
  const porTipo = (t: string) => extraPool.filter((c) => tipoIncluye(c, t));
  const links = porTipo("link");
  const sincros = porTipo("sincro");
  const xyz = porTipo("xyz");
  const fusiones = porTipo("fusion");
  const requiem = extraPool.filter((c) => esRequiem(c));
  const heaven = extraPool.filter((c) => esHeaven(c));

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
    while (need > 0 && guard++ < 4000) {
      const disp = bag.filter((c) => puedeEx(nombre(c)));
      if (!disp.length) break;
      pushEx(nombre(disp[Math.floor(Math.random() * disp.length)]));
      need--;
    }
  };

  const exParts = [o.extraXyz, o.extraSincro, o.extraLink].map((n) => Math.max(0, Math.round(n)));
  const exSum = exParts.reduce((a, b) => a + b, 0) || 1;
  const exObj = exParts.map((n) => Math.floor((n / exSum) * EXTRA_MAX));
  let remEx = EXTRA_MAX - exObj.reduce((a, b) => a + b, 0);
  for (let i = 0; remEx > 0 && i < exObj.length; i++, remEx--) exObj[i]++;
  tomarEx(xyz, exObj[0]);
  tomarEx(sincros, exObj[1]);
  tomarEx(links, exObj[2]);

  if (o.incluirFusiones && extra.length < EXTRA_MAX) tomarEx(fusiones, Math.min(2, EXTRA_MAX - extra.length));
  if (o.incluirRequiem && extra.length < EXTRA_MAX) tomarEx(requiem, Math.min(2, EXTRA_MAX - extra.length));
  if (o.incluirHeaven && extra.length < EXTRA_MAX) tomarEx(heaven, Math.min(1, EXTRA_MAX - extra.length));

  if (extra.length < EXTRA_MAX) tomarEx(sincros, EXTRA_MAX - extra.length);
  if (extra.length < EXTRA_MAX) tomarEx(xyz, EXTRA_MAX - extra.length);
  if (extra.length < EXTRA_MAX) tomarEx(links, EXTRA_MAX - extra.length);
  if (extra.length < EXTRA_MAX) tomarEx(fusiones, EXTRA_MAX - extra.length);
  if (extra.length < EXTRA_MAX) tomarEx(extraPool, EXTRA_MAX - extra.length);
  if (extra.length < EXTRA_MAX) tomarEx(extraPoolAll.filter((c) => !esRequiem(c) && !esHeaven(c) && !esFusion(c)), EXTRA_MAX - extra.length);

  // recorte/garantía de tamaño
  const principalFinal = principal.slice(0, total);
  return {
    nombre: `Mazo aleatorio ${new Date().toLocaleDateString("es-ES")}`,
    principal: barajar(principalFinal),
    extra,
    fecha: new Date().toISOString(),
  };
}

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
