import { TRYSTERO_CONFIG, TRYSTERO_ESM } from "./config";

export type NetMode = "conectando" | "p2p" | "local" | "ninguna";

type Handler = (msg: any) => void;
type PeerHandler = (count: number, evt: "join" | "leave", id: string) => void;

let room: any = null;
let channel: BroadcastChannel | null = null;
let sendFn: ((m: any) => void) | null = null;
let onMessage: Handler | null = null;
let onPeers: PeerHandler | null = null;
const peers = new Set<string>();
let mode: NetMode = "ninguna";
let sala = "";

export const netEstado = () => ({ mode, sala, peers: peers.size });

/** Permite cambiar el receptor de mensajes sin reconectar (menú → partida). */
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
  sala = codigo;
  onMessage = handlers.onMessage;
  onPeers = handlers.onPeers;
  mode = "conectando";
  peers.clear();

  // 1) intento P2P real con Trystero + Nostr (sin servidor)
  try {
    const mod: any = await import(/* @vite-ignore */ TRYSTERO_ESM);
    room = mod.joinRoom({ ...TRYSTERO_CONFIG }, codigo);
    const [send, receive] = room.makeAction("jogioh");
    receive((data: any) => {
      onMessage?.(data);
    });
    room.onPeerJoin((id: string) => {
      peers.add(id);
      onPeers?.(peers.size, "join", id);
    });
    room.onPeerLeave((id: string) => {
      peers.delete(id);
      onPeers?.(peers.size, "leave", id);
    });
    sendFn = (m: any) => {
      try {
        send(m);
      } catch {
        /* ignorar */
      }
    };
    mode = "p2p";
    return mode;
  } catch {
    room = null;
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
    room?.leave?.();
  } catch {
    /* ignorar */
  }
  try {
    channel?.close();
  } catch {
    /* ignorar */
  }
  room = null;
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
