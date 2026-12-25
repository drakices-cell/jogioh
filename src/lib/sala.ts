import type { Deck } from "./store";

export type SalaConfig = {
  modo: "1v1" | "2v2";
  codigo: string;
  nombre: string;
  esCreador: boolean;
  creador: string;
  orden: string[];
  equipo1: string[];
  equipo2: string[];
  practica: boolean;
  /** Modo hot-seat: un operador mueve por dos jugadores en la misma pantalla. */
  local?: boolean;
  decksLocales?: [Deck, Deck];
  nombresLocales?: [string, string];
  /** Si está activo, robar carta pide permiso al rival/operador. */
  pedirPermisoRobo?: boolean;
  /** Temporizador opcional de partida. */
  usarReloj?: boolean;
  minutosPorTurno?: number;
  minutosTotales?: number;
};

let cfg: SalaConfig | null = null;

export function setSala(c: SalaConfig) {
  cfg = c;
}
export function getSala(): SalaConfig | null {
  return cfg;
}
export function limpiarSala() {
  cfg = null;
}
