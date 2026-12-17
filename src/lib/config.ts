export const MONSTER_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vSAoMf6YpLoNMbBQKLLguU6GszTe9AFT0Dnxnm2r9Fec7F41DBNkOlOJ2GrCC215BjpkpQa8D-TbBYG/pub?gid=1793489250&single=true&output=csv";

export const SPELL_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vSAoMf6YpLoNMbBQKLLguU6GszTe9AFT0Dnxnm2r9Fec7F41DBNkOlOJ2GrCC215BjpkpQa8D-TbBYG/pub?gid=1103645191&single=true&output=csv";

export const TRYSTERO_CONFIG = {
  appId: "jogioh-beta-v1",
  rtcConfig: {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:global.stun.twilio.com:3478" },
    ],
  },
};
export const TRYSTERO_ESM = "https://esm.sh/trystero@0.21.5/nostr";

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAQ7AIwyz_HgyBjykvcz1w4qe9pfpv_TKU",
  authDomain: "jo-gi-oh.firebaseapp.com",
  databaseURL: "https://jo-gi-oh-default-rtdb.firebaseio.com",
  projectId: "jo-gi-oh",
  storageBucket: "jo-gi-oh.firebasestorage.app",
  messagingSenderId: "656205977288",
  appId: "1:656205977288:web:7b6e4aecb507559d53b7fd",
};

export const ROOM_WORDS = [
  "STAR", "GOLD", "CRAZY", "KILLER", "WORLD", "OCEAN", "STONE", "STEEL",
  "SILVER", "PURPLE", "HERMIT", "TOWER", "FUEGO", "VAMPIRO", "JOJO", "HAMON",
  "STAND", "ARROW", "REQUIEM", "HEAVEN", "PLATINUM", "DIAMOND", "CRIMSON",
  "KING", "QUEEN", "EXPERIENCE", "HIGHWAY", "THUNDER", "CHARIOT", "MAGICIAN",
  "HIEROPHANT", "EMPEROR", "FOOL", "IGGY", "KAKYOIN", "POLNAREFF", "AVDOL",
  "JOSEPH", "JOTARO", "GIORNO", "JOLYNE", "JOHNNY", "JOSUKE", "BRUNO", "MISTA",
  "NARANCIA", "TRISH", "SPEEDWAGON", "ZEPPELI", "CAESAR", "WAMUU", "KARS",
  "ESIDISI", "DIO",
];

export type ZonaId = "CE" | "Pe" | "Ma" | "Mo" | "DK" | "DC" | "ED" | "Me" | "C";

export const ZONAS: Record<ZonaId, string> = {
  CE: "Cementerio",
  Pe: "Zona Péndulo",
  Ma: "Mágica / Trampa",
  Mo: "Zona Monstruo",
  DK: "Deck",
  DC: "Destierro",
  ED: "Extra Deck",
  Me: "Monstruo Extra",
  C: "Carta Campo",
};

export const CANTIDADES: Record<ZonaId, number> = {
  CE: 1, Pe: 2, Ma: 4, Mo: 6, DK: 1, DC: 1, ED: 1, Me: 2, C: 1,
};

export const PARTES = [
  { id: "0", label: "Parte 0 — Sin parte / especiales" },
  { id: "1", label: "Parte 1 — Phantom Blood" },
  { id: "2", label: "Parte 2 — Battle Tendency" },
  { id: "3", label: "Parte 3 — Stardust Crusaders" },
  { id: "4", label: "Parte 4 — Diamond Is Unbreakable" },
  { id: "5", label: "Parte 5 — Golden Wind" },
  { id: "6", label: "Parte 6 — Stone Ocean" },
  { id: "7", label: "Parte 7 — Steel Ball Run" },
  { id: "8", label: "Parte 8 — JoJolion" },
  { id: "X", label: "X — Novelas, devs, etc." },
];

// Valores tal como aparecen en el CSV (la comparación ignora tildes).
export const TIPOS = [
  "Normal", "Cantante", "Fusión", "Sincro", "XYZ", "Link",
  "Gemini", "Requiem", "Heaven", "Péndulo",
  "Mágica", "Trampa", "Mixta", "Campo",
];

export const ORDENAMIENTOS = [
  { id: "az", label: "Nombre A-Z" },
  { id: "za", label: "Nombre Z-A" },
  { id: "atk_desc", label: "ATQ mayor a menor" },
  { id: "atk_asc", label: "ATQ menor a mayor" },
  { id: "def_desc", label: "DEF mayor a menor" },
  { id: "def_asc", label: "DEF menor a mayor" },
  { id: "nv_desc", label: "Nivel/Rango/Link mayor a menor" },
  { id: "nv_asc", label: "Nivel/Rango/Link menor a mayor" },
];

export const LP_INICIAL_1V1 = 8000;
export const LP_INICIAL_2V2 = 16000;
export const MAZO_MIN = 40;
export const MAZO_MAX = 60;
export const EXTRA_MAX = 15;
export const COPIAS_MAX = 2;
export const MAZOS_GUARDADOS_MAX = 10;
