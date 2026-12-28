import { useEffect, useReducer } from "react";
import { MONSTER_SHEET_URL, SPELL_SHEET_URL } from "./config";

export type Card = Record<string, string> & { cardType: "monster" | "spell" };

const LS_KEY = "jogioh_cards";

let cards: Card[] = [];
let status: "idle" | "cargando" | "ok" | "cache" | "error" = "idle";
let timestamp = 0;
let error = "";
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((f) => f());
}
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function norm(s: string | undefined): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

export const nombre = (c: Card) => (c.Nombre || "").trim();
export const esMonstruo = (c: Card) => c.cardType === "monster";
export const esPendulo = (c: Card) => norm(c.Pendulo) === "si";
export const esBaneada = (c: Card) => norm(c.Baneada) === "si";

export function esExtra(c: Card): boolean {
  const t = norm(`${c.Tipo || ""} ${c.Subtipo || ""}`);
  return /fusi|sincro|\bxyz\b|\blink\b/.test(t);
}
export function esRequiemOHeaven(c: Card): boolean {
  const t = norm(`${c.Tipo || ""} ${c.Subtipo || ""}`);
  return /requiem|heaven/.test(t);
}

export function stripTags(s: string): string {
  return (s || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const efecto = (c: Card) => stripTags(c.Efecto || "");
export const efectoPendulo = (c: Card) => stripTags(c["Efecto Pendulo"] || "");

export function stat(c: Card, key: string): number | null {
  const raw = (c[key] || "").toString().trim();
  if (!raw) return null;
  const v = parseInt(raw.replace(/[^\d-]/g, ""), 10);
  return Number.isNaN(v) ? null : v;
}
export const atq = (c: Card) => (esMonstruo(c) ? stat(c, "ATQ") : null);
export const def = (c: Card) => (esMonstruo(c) ? stat(c, "DEF") : null);
export const nivel = (c: Card) =>
  esMonstruo(c) ? stat(c, "Nivel-Rango-Link") : null;
export const escala = (c: Card) => (esPendulo(c) ? stat(c, "Escala") : null);

export function subtipoCorto(c: Card): string {
  return (c.Subtipo || c.Tipo || "").trim();
}

export function tipoCarta(c: Card): string {
  const t = (c.Tipo || "").trim();
  if (!t) return esMonstruo(c) ? "Monstruo" : "Carta";
  return t;
}

/* ---------------- CSV ---------------- */

export function splitCSVLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

export function parseCSV(csvText: string, type: "monster" | "spell"): Card[] {
  const clean = csvText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let quoted = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(cur);
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cur);
      // ignorar filas completamente vacías
      if (row.some((cell) => cell.trim().length > 0)) rows.push(row);
      row = [];
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    if (row.some((cell) => cell.trim().length > 0)) rows.push(row);
  }

  const headers = (rows[0] || []).map((h) => h.trim().replace(/^"|"$/g, ""));
  return rows
    .slice(1)
    .map((values) => {
      const card: Card = { cardType: type };
      headers.forEach((h, i) => {
        if (h) card[h] = (values[i] ?? "").trim();
      });
      return card;
    })
    .filter((c) => nombre(c).length > 0);
}

export function getCards(): Card[] {
  return cards;
}
export function getStatus() {
  return { status, timestamp, error, total: cards.length };
}

function readCache(): Card[] | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.cards) && parsed.cards.length) return parsed.cards;
  } catch {
    /* caché corrupto */
  }
  return null;
}

export async function loadAllCards(force = false): Promise<Card[]> {
  if (status === "ok" && !force && cards.length) return cards;
  status = "cargando";
  error = "";
  emit();
  try {
    const [monstersCSV, spellsCSV] = await Promise.all([
      fetch(MONSTER_SHEET_URL).then((r) => {
        if (!r.ok) throw new Error("Monstruos HTTP " + r.status);
        return r.text();
      }),
      fetch(SPELL_SHEET_URL).then((r) => {
        if (!r.ok) throw new Error("No-monstruos HTTP " + r.status);
        return r.text();
      }),
    ]);
    const monsters = parseCSV(monstersCSV, "monster");
    const spells = parseCSV(spellsCSV, "spell");
    if (!monsters.length && !spells.length) throw new Error("CSV vacío");
    cards = [...monsters, ...spells];
    timestamp = Date.now();
    status = "ok";
    try {
      localStorage.setItem(
        LS_KEY,
        JSON.stringify({ cards, timestamp })
      );
    } catch {
      /* sin espacio */
    }
    emit();
    return cards;
  } catch (e: any) {
    const cached = readCache();
    if (cached) {
      cards = cached;
      status = "cache";
      error = String(e?.message || e);
      try {
        timestamp = JSON.parse(localStorage.getItem(LS_KEY) || "{}").timestamp || 0;
      } catch {
        timestamp = 0;
      }
      emit();
      return cards;
    }
    status = "error";
    error = String(e?.message || e);
    emit();
    throw new Error("No se pudieron cargar las cartas");
  }
}

// carga inicial silenciosa desde caché para pintar algo de inmediato
(() => {
  const cached = readCache();
  if (cached) {
    cards = cached;
    try {
      timestamp = JSON.parse(localStorage.getItem(LS_KEY) || "{}").timestamp || 0;
    } catch {
      timestamp = 0;
    }
    status = "cache";
  }
})();

export function useCards() {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => subscribe(force), []);
  return { cards, ...getStatus() };
}
