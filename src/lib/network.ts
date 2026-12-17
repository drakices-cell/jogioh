import { FIREBASE_CONFIG } from "./config";
import { initializeApp, getApps } from "firebase/app";
import {
  getDatabase,
  ref,
  push,
  onChildAdded,
  onValue,
  set,
  remove,
  onDisconnect,
  off,
  query,
  orderByChild,
  startAt,
  type DatabaseReference,
} from "firebase/database";

export type NetMode = "conectando" | "p2p" | "local" | "ninguna";

type Handler = (msg: any) => void;
type PeerHandler = (count: number, evt: "join" | "leave", id: string) => void;

let channel: BroadcastChannel | null = null;
let sendFn: ((m: any) => void) | null = null;
let onMessage: Handler | null = null;
let onPeers: PeerHandler | null = null;
const peers = new Set<string>();
let mode: NetMode = "ninguna";
let sala = "";
let clientId = "";
let db: ReturnType<typeof getDatabase> | null = null;
let myPresenceRef: DatabaseReference | null = null;
let msgsRef: DatabaseReference | null = null;
let presenceRef: DatabaseReference | null = null;

function ensureDb() {
  if (db) return db;
  const app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
  db = getDatabase(app);
  return db;
}

function randId() {
  return "c_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export const netEstado = () => ({ mode, sala, peers: peers.size });

/** Permite cambiar el receptor de mensajes sin reconectar (menǧ ��' partida). */
export function setHandler(fn: Handler) {
  onMessage = fn;
}
export function getPeers() {
  return peers.size;
}

export async function unirseASala(
  codigo: string,
  handlers: { onMessage: Handler; onPeers: PeerHandler }
): Promise<NetMode> {
  // limpiar conexión previa si la hay
  salirDeSala();
  sala = codigo;
  onMessage = handlers.onMessage;
  onPeers = handlers.onPeers;
  mode = "conectando";
  peers.clear();
  clientId = randId();

  // 1) intento en línea con Firebase Realtime Database
  try {
    const database = ensureDb();
    const base = `salas/${codigo}`;
    presenceRef = ref(database, `${base}/presencia`);
    myPresenceRef = ref(database, `${base}/presencia/${clientId}`);
    msgsRef = ref(database, `${base}/mensajes`);

    // presencia propia + limpieza al desconectar
    await set(myPresenceRef, { t: Date.now() });
    try {
      onDisconnect(myPresenceRef).remove();
    } catch {
      /* ignorar si no soporta */
    }

    // escuchar presencia (lista de peers)
    onValue(presenceRef, (snap) => {
      const val = (snap.val() || {}) as Record<string, any>;
      const ids = new Set(Object.keys(val).filter((id) => id !== clientId));
      // detectar nuevos
      ids.forEach((id) => {
        if (!peers.has(id)) {
          peers.add(id);
          onPeers?.(peers.size, "join", id);
        }
      });
      // detectar salidas
      [...peers].forEach((id) => {
        if (!ids.has(id)) {
          peers.delete(id);
          onPeers?.(peers.size, "leave", id);
        }
      });
    });

    // escuchar mensajes (solo los nuevos desde que entramos)
    const msgsQuery = query(msgsRef, orderByChild("t"), startAt(Date.now()));
    onChildAdded(msgsQuery, (snap) => {
      const val = snap.val();
      if (!val || val.from === clientId) return;
      const payload = val.payload;
      if (payload) onMessage?.(payload);
    });

    sendFn = (m: any) => {
      if (!msgsRef) return;
      try {
        void push(msgsRef, { from: clientId, payload: m, t: Date.now() });
      } catch {
        /* ignorar */
      }
    };

    mode = "p2p";
    return mode;
  } catch {
    // limpiar intento firebase
    try { if (myPresenceRef) void remove(myPresenceRef); } catch { /* */ }
    try { if (presenceRef) off(presenceRef); } catch { /* */ }
    try { if (msgsRef) off(msgsRef); } catch { /* */ }
    myPresenceRef = null; presenceRef = null; msgsRef = null; sendFn = null;
  }

  // 2) respaldo: pestañas del mismo navegador (BroadcastChannel)
  try {
    channel = new BroadcastChannel(`jogioh_${codigo}`);
    channel.onmessage = (e) => onMessage?.(e.data);
    sendFn = (m: any) => channel?.postMessage(m);
    mode = "local";
  } catch {
    mode = "ninguna";
    sendFn = null;
  }
  return mode;
}

export function enviar(msg: any) {
  if (!sendFn) return;
  try {
    sendFn({ ...msg, __t: Date.now() });
  } catch {
    /* ignorar */
  }
}

export function salirDeSala() {
  try {
    if (myPresenceRef) void remove(myPresenceRef);
  } catch {
    /* ignorar */
  }
  try {
    if (presenceRef) off(presenceRef);
  } catch {
    /* ignorar */
  }
  try {
    if (msgsRef) off(msgsRef);
  } catch {
    /* ignorar */
  }
  try {
    channel?.close();
  } catch {
    /* ignorar */
  }
  myPresenceRef = null;
  presenceRef = null;
  msgsRef = null;
  channel = null;
  sendFn = null;
  peers.clear();
  mode = "ninguna";
}

export function codigoAleatorio(palabras: string[]): string {
  const pool = [...palabras];
  const out: string[] = [];
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    out.push(pool.splice(idx, 1)[0] || palabras[i]);
  }
  return out.join("-");
}
