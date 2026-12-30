import { useEffect, useMemo, useRef, useState } from "react";
import {
  Ficha,
  Handlers,
  Jugador,
  Mano,
  Partida,
  Posicion,
  TableroJugador,
} from "../components/Board";
import { CardViewer } from "../components/CardViewer";
import { Btn, CardTile, ContextMenu, MenuItem, Modal, Rotulo } from "../components/ui";
import { ReglasModal } from "../components/ReglasModal";
import {
  Card,
  atq,
  def,
  efecto,
  efectoPendulo,
  esMonstruo,
  esPendulo,
  escala,
  norm,
  nombre,
  useCards,
} from "../lib/cards";
import { ZonaId, ZONAS } from "../lib/config";
import { descargarLog, formatearAccion, horaAhora, LogEntry } from "../lib/log";
import { enviar, netEstado, salirDeSala, setHandler } from "../lib/network";
import { getSala, limpiarSala } from "../lib/sala";
import { barajar, Deck, getActiveDeck } from "../lib/store";
import { setUsadas } from "../lib/feedback";

const OCULTA = (n: number): Card[] =>
  Array.from({ length: n }, () => ({ cardType: "monster", Nombre: "carta oculta" } as Card));

// Antes de enviar el estado a un rival: las cartas boca abajo o tapadas pierden
// nombre, ATQ/DEF y cara, así solo se conoce el número de cartas en el campo.
// En las casillas tapadas se conserva zona/slot/tapada para dibujar la casilla negra.
// Se aplica también a las cartas apiladas debajo de cada ficha.
function ocultarFicha(f: Ficha): Ficha {
  const visible = !!f.cara && !f.tapada;
  return {
    ...f,
    card: visible ? f.card : ({ cardType: "monster", Nombre: "carta oculta" } as Card),
    cara: visible,
    atk: visible ? f.atk : null,
    def: visible ? f.def : null,
    apiladas: f.apiladas?.map(ocultarFicha),
  };
}

function paraRival(est: Jugador): Jugador {
  const out = structuredClone(est);
  out.campo = out.campo.map(ocultarFicha);
  return out;
}

// Ubica una ficha del campo, esté arriba de una pila o apilada debajo de otra.
function fichaEnPila(j: Jugador, uid: string): { f: Ficha; lista: Ficha[]; idx: number; padre: Ficha | null } | null {
  for (const top of j.campo) {
    if (top.uid === uid) return { f: top, lista: j.campo, idx: j.campo.indexOf(top), padre: null };
    const arr = top.apiladas || [];
    const i = arr.findIndex((x) => x.uid === uid);
    if (i >= 0) return { f: arr[i], lista: arr, idx: i, padre: top };
  }
  return null;
}

function todasFichas(j: Jugador): Ficha[] {
  return j.campo.flatMap((f) => [f, ...(f.apiladas || [])]);
}

const TOPE_ZONA: Record<string, number> = { Mo: 6, Ma: 4, Pe: 2, Me: 2, C: 1 };

let contador = 0;
const nuevoUid = () => `f${++contador}-${Date.now().toString(36)}`;

type Src = { desde: "campo"; uid: string } | { desde: "mano"; idx: number };

function crearJugador(id: string, equipo: 1 | 2 | null, deck: Deck | null, catalogo: Card[]): Jugador {
  const idx = new Map<string, Card>(catalogo.map((c) => [nombre(c), c]));
  const cartas = deck ? barajar(deck.principal.map((n) => idx.get(n)).filter(Boolean) as Card[]) : [];
  // El reparto se hace al iniciar la partida, no al crear el estado: así el
  // mensaje viaja ya con la sala formada y el rival ve la mano del otro.
  const mano: Card[] = [];
  const extra = deck ? (deck.extra.map((n) => idx.get(n)).filter(Boolean) as Card[]) : [];
  return {
    id,
    nombre: id,
    equipo,
    lp: 0,
    deck: cartas,
    mano,
    cementerio: [],
    destierro: [],
    extra,
    campo: [],
    fase: 1,
    robado: false,
  };
}


function crearPartida(catalogo: Card[]): Partida {
  const cfg = getSala()!;
  const deck = getActiveDeck();
  const jugadores: Record<string, Jugador> = {};
  cfg.orden.forEach((id, i) => {
    const equipo = cfg.modo === "1v1" ? null : cfg.equipo1.includes(id) ? 1 : 2;
    const mazoLocal = cfg.local ? cfg.decksLocales?.[i] || null : null;
    const mazo = cfg.local ? mazoLocal : id === cfg.nombre ? deck : null;
    const catalogoJug = cfg.local || mazo ? catalogo : [];
    jugadores[id] = crearJugador(id, equipo, mazo, catalogoJug);
    if (cfg.local && cfg.nombresLocales?.[i]) jugadores[id].nombre = cfg.nombresLocales[i];
    if (cfg.modo === "1v1") jugadores[id].lp = 8000;
  });
  return {
    modo: cfg.modo,
    creador: cfg.creador,
    orden: [...cfg.orden],
    turno: 0,
    primeraRonda: true,
    equipo1: [...cfg.equipo1],
    equipo2: [...cfg.equipo2],
    teamLP: { 1: cfg.modo === "2v2" ? 16000 : 0, 2: cfg.modo === "2v2" ? 16000 : 0 },
    jugadores,
    iniciada: true,
  };
}

export default function Game({ salir, ir }: { salir: () => void; ir: (r: string) => void }) {
  const cfg = getSala();
  const { cards } = useCards();
  const ref = useRef<Partida | null>(null);
  const partidaRef = useRef<Partida | null>(null);
  const catalogoRef = useRef<Card[]>([]);
  const pendientesRef = useRef<any[]>([]);
  const repartidoRef = useRef(false);
  const [partida, setPartida] = useState<Partida | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [ocultas, setOcultas] = useState(0);
  const [ctx, setCtx] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const [modal, setModal] = useState<any>(null);
  // Ficha de carta que se abre encima del modal actual (mazos, extra, cementerio…).
  const [infoCard, setInfoCard] = useState<Card | null>(null);
  const [cartaCompleta, setCartaCompleta] = useState<Card | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [moverFicha, setMoverFicha] = useState<string | null>(null); // uid de ficha en campo a reubicar
  const [apilarSel, setApilarSel] = useState<
    { origen: "mano"; idx: number } | { origen: "campo"; uid: string } | { origen: "extra"; idx: number } | null
  >(null); // carta elegida para poner encima/debajo de otra
  const [toast, setToast] = useState<{ texto: string; card?: Card } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [logMovil, setLogMovil] = useState(false);
  const [verReglas, setVerReglas] = useState(false);
  const [lpGolpe, setLpGolpe] = useState(0);
  const esLocal = !!cfg?.local;
  // En modo local el "yo" es quien tiene el turno; el operador mueve por ambos.
  const yoId = esLocal && partida ? partida.orden[partida.turno] : cfg?.nombre || "";
  const esCompanero = (id: string) =>
    !!cfg && cfg.modo === "2v2" &&
    ((cfg.equipo1.includes(yoId) && cfg.equipo1.includes(id)) ||
      (cfg.equipo2.includes(yoId) && cfg.equipo2.includes(id)));

  // Una carta boca abajo solo la puede mirar su dueño, su compañero (2v2)
  // o el operador en modo local. Nunca un rival.
  const puedeVerOcultas = (id: string) => esLocal || id === yoId || esCompanero(id);
  function puedeVerFicha(f: Ficha): boolean {
    // Una casilla tapada se comporta como una carta boca abajo: aunque la carta
    // estuviera bocarriba, solo su dueño (o compañero / operador local) puede mirarla.
    if (f.tapada || !f.cara) {
      if (!partida) return false;
      const dueno = Object.values(partida.jugadores).find((j) => todasFichas(j).some((x) => x.uid === f.uid));
      return !dueno || puedeVerOcultas(dueno.id);
    }
    return true;
  }

  const setP = (fn: (p: Partida) => void) => {
    if (!ref.current) return;
    const next = structuredClone(ref.current);
    fn(next);
    ref.current = next;
    partidaRef.current = next;
    setPartida(next);
    return next;
  };

  const notificar = (texto: string) => {
    setAviso(texto);
    setTimeout(() => setAviso(null), 3200);
  };

  // El modo local no abre sala ni envía nada: todo queda en esta pantalla.
  function emit(m: any) {
    if (!esLocal) enviar(m);
  }

  // Envía el estado propio a cada jugador: compañeros ven todo; rivales reciben
  // un estado opaco para cartas boca abajo o tapadas.
  function emitirEstado() {
    const p = ref.current;
    if (!p || !p.jugadores[yoId]) return;
    const est = p.jugadores[yoId];
    const ids = p.orden.length ? p.orden : cfg?.orden || [yoId];
    ids.forEach((id) => {
      if (id === yoId) return;
      const visible = id === yoId || esCompanero(id);
      emit({ tipo: "estado", pid: yoId, para: id, estado: visible ? structuredClone(est) : paraRival(est) });
    });
  }

  /* ---------------- init ---------------- */
  useEffect(() => {
    if (!cfg) return;
    if (!cfg.local) setHandler(onMsg);
    const drop = (e: Event) => {
      const d = (e as CustomEvent).detail as { zona: ZonaId; slot?: number; data: string; owner?: string };
      soltar(d.zona, d.slot ?? -1, d.data, d.owner);
    };
    window.addEventListener("jogioh-drop", drop);
    return () => {
      window.removeEventListener("jogioh-drop", drop);
      if (!cfg.local) setHandler(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // crea la partida cuando ya hay catálogo cargado
  useEffect(() => {
    catalogoRef.current = cards;
    if (ref.current && pendientesRef.current.length) {
      const q = [...pendientesRef.current];
      pendientesRef.current = [];
      q.forEach((m) => onMsg(m));
    }
  }, [cards]);

  useEffect(() => {
    if (!cfg || ref.current || cards.length === 0) return;
    const p = crearPartida(cards);
    ref.current = p;
    partidaRef.current = p;
    setPartida(p);
    // Mensajes que llegaron antes de tener la partida/catálogo listos.
    if (pendientesRef.current.length) {
      const q = [...pendientesRef.current];
      pendientesRef.current = [];
      q.forEach((m) => onMsg(m));
    }
    if (cfg.local) {
      setLog((l) => [
        ...l,
        {
          hora: horaAhora(),
          jugador: "Sistema",
          accion: "sistema",
          datos: {},
          texto: `Modo local: ${(cfg.nombresLocales || cfg.orden).join(" vs ")}. Comienza ${cfg.orden[0]}.`,
          rel: "sistema",
        },
      ]);
    }
    emitirEstado();
    emit({ tipo: "sistema", texto: `${yoId} entró en la sala` });
    emit({ tipo: "pedido" });
    const t1 = setTimeout(() => emit({ tipo: "pedido" }), 1600);
    const t2 = setTimeout(() => emit({ tipo: "pedido" }), 4200);
    const t3 = setTimeout(() => repartirInicial(), 700);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards.length]);

  /* ---------------- red ---------------- */
  function relDe(jugador: string): LogEntry["rel"] {
    // En local el registro usa el nombre del mazo, no el id interno J1/J2.
    if (esLocal) return jugador === ref.current?.jugadores[yoId]?.nombre ? "yo" : "rival";
    if (jugador === yoId) return "yo";
    if (esCompanero(jugador)) return "compañero";
    return "rival";
  }

  function cartaPorNombre(n: string | undefined): Card {
    if (!n) return { cardType: "monster", Nombre: "carta" } as Card;
    const exact = catalogoRef.current.find((c) => nombre(c) === n);
    if (exact) return structuredClone(exact);
    const loose = catalogoRef.current.find((c) => norm(nombre(c)) === norm(n));
    return structuredClone(loose || ({ cardType: "monster", Nombre: n } as Card));
  }

  function aplicarLogRemoto(pid: string, nom: string, accion: string, datos: any) {
    setP((p) => {
      let j = p.jugadores[pid];
      if (!j) {
        const equipo = p.modo === "1v1" ? null : p.equipo1.includes(pid) ? 1 : 2;
        j = crearJugador(pid, equipo, null, []);
        j.nombre = nom;
        p.jugadores[pid] = j;
        if (!p.orden.includes(pid)) p.orden.push(pid);
      }
      if (nom) j.nombre = nom;
      const c = () => cartaPorNombre(datos?.carta);
      const counts = datos?._counts;
      const syncCount = (arr: Card[], n: number | undefined, factory: () => Card) => {
        if (typeof n !== "number") return;
        while (arr.length > n) arr.pop();
        while (arr.length < n) arr.push(factory());
      };
      const coincide = (a: string | undefined, b: string | undefined) =>
        !!a && (a === b || norm(a) === norm(String(b || "")));
      // Saca una carta de dentro de una pila y la envía a la zona indicada.
      const sacarDePila = (destino: "cementerio" | "destierro" | "mano" | "deck" | "extra" | "campo") => {
        for (const top of j.campo) {
          const arr = top.apiladas || [];
          const i = arr.findIndex((x) => coincide(nombre(x.card), datos?.carta));
          if (i < 0) continue;
          const [q] = arr.splice(i, 1);
          if (!arr.length) delete top.apiladas;
          if (destino === "campo") {
            const z = zonaValida(q.card, top.zona)
              ? top.zona
              : ((["Mo", "Me", "Ma"].find((zz) => zonaValida(q.card, zz as ZonaId)) || top.zona) as ZonaId);
            const s = slotLibre(j, z);
            if (s < 0) j.cementerio.push(q.card);
            else j.campo.push({ ...q, zona: z, slot: s, apiladas: q.apiladas?.length ? q.apiladas : undefined });
          } else if (destino === "mano") j.mano.push(q.card);
          else if (destino === "deck") { j.deck.push(q.card); j.deck = barajar(j.deck); }
          else j[destino].push(q.card);
          return;
        }
      };
      switch (accion) {
        case "robarCarta":
          j.deck.shift();
          j.mano.push({ cardType: "monster", Nombre: "carta oculta" } as Card);
          break;
                case "colocarCarta": {
          const cc = c();
          const z = (datos?.zona as ZonaId) || "Mo";
          const slot = typeof datos?.slot === "number" ? datos.slot : -1;
          const ya = j.campo.some((x) => (slot >= 0 ? (x.slot ?? -1) === slot : nombre(x.card) === nombre(cc)) && x.zona === z);
          if (ya) break;
          if (j.mano.length > 0) j.mano.pop();
          const ocupados = new Set(j.campo.filter((x) => x.zona === z).map((x) => x.slot ?? 0));
          let sslot = slot;
          if (sslot < 0 || ocupados.has(sslot)) { sslot = 0; const tope: Record<string,number>={Mo:6,Ma:4,Pe:2,Me:2,C:1}; for(let i=0;i<(tope[z]??0);i++){ if(!ocupados.has(i)){ sslot=i; break; } } }
          j.campo.push({
            uid: nuevoUid(),
            card: cc,
            zona: z,
            slot: sslot,
            cara: datos?.boca !== "abajo",
            pos: (datos?.posicion as Posicion) || "ATK",
            atk: esMonstruo(cc) ? atq(cc) : null,
            def: esMonstruo(cc) ? def(cc) : null,
          });
          break;
        }
        case "voltearCarta": {
          const f = j.campo.find((x) =>
            (datos?.carta && nombre(x.card) === datos.carta) ||
            (typeof datos?.slot === "number" && x.zona === datos?.zona && (x.slot ?? -1) === datos.slot)
          );
          if (f) f.cara = datos?.boca === "abajo" ? false : !f.cara;
          break;
        }
        case "cambiarPosicion": {
          const f = j.campo.find((x) => nombre(x.card) === datos?.carta);
          if (f) f.pos = datos?.posicion === "DEF" ? "DEF" : "ATK";
          break;
        }
        case "modificarStats": {
          const f = j.campo.find((x) => nombre(x.card) === datos?.carta);
          if (f) {
            if (datos?.stat === "ATQ") f.atk = Number(datos?.nuevo) || 0;
            if (datos?.stat === "DEF") f.def = Number(datos?.nuevo) || 0;
          }
          break;
        }
        case "enviarCementerio": {
          if (datos?.desde === "pila") { sacarDePila("cementerio"); break; }
          const i = j.campo.findIndex((x) => nombre(x.card) === datos?.carta);
          const i2 = i >= 0 ? i : j.campo.findIndex((x) => norm(nombre(x.card)) === norm(String(datos?.carta || "")));
          if (datos?.desde === "mano") {
            if (j.mano.length > 0) j.mano.pop();
            j.cementerio.push(c());
          } else if (i2 >= 0) {
            j.cementerio.push(j.campo.splice(i2, 1)[0].card);
          } else if (j.mano.length > 0) {
            j.mano.pop();
            j.cementerio.push(c());
          }
          break;
        }
        case "desterrar": {
          if (datos?.desde === "pila") { sacarDePila("destierro"); break; }
          const i = j.campo.findIndex((x) => nombre(x.card) === datos?.carta);
          const i2 = i >= 0 ? i : j.campo.findIndex((x) => norm(nombre(x.card)) === norm(String(datos?.carta || "")));
          if (datos?.desde === "mano") {
            if (j.mano.length > 0) j.mano.pop();
            j.destierro.push(c());
          } else if (i2 >= 0) {
            j.destierro.push(j.campo.splice(i2, 1)[0].card);
          } else if (j.mano.length > 0) {
            j.mano.pop();
            j.destierro.push(c());
          }
          break;
        }
        case "regresarMano": {
          if (datos?.desde === "pila") { sacarDePila("mano"); break; }
          const i = j.campo.findIndex((x) => nombre(x.card) === datos?.carta);
          const i2 = i >= 0 ? i : j.campo.findIndex((x) => norm(nombre(x.card)) === norm(String(datos?.carta || "")));
          if (i2 >= 0) j.mano.push(j.campo.splice(i2, 1)[0].card);
          break;
        }
        case "regresarCementerio": {
          const i = j.cementerio.findIndex((x) => nombre(x) === datos?.carta);
          const cc = i >= 0 ? j.cementerio.splice(i, 1)[0] : c();
          if (datos?.destino === "mano") j.mano.push(cc);
          else {
            const zDest = (datos?.destino as ZonaId) || "Mo";
            j.campo.push({
              uid: nuevoUid(),
              card: cc,
              zona: zDest,
              slot: slotLibre(j, zDest),
              cara: true,
              pos: "ATK",
              atk: esMonstruo(cc) ? atq(cc) : null,
              def: esMonstruo(cc) ? def(cc) : null,
            });
          }
          break;
        }
        case "invocarExtraDeck": {
          const i = j.extra.findIndex((x) => nombre(x) === datos?.carta);
          const cc = i >= 0 ? j.extra.splice(i, 1)[0] : c();
          const zInv = (datos?.zona as ZonaId) || "Me";
          const ocup = new Set(j.campo.filter((x) => x.zona === zInv).map((x) => x.slot ?? 0));
          let sInv = typeof datos?.slot === "number" ? datos.slot : slotLibre(j, zInv);
          if (sInv < 0 || ocup.has(sInv)) sInv = slotLibre(j, zInv);
          j.campo.push({
            uid: nuevoUid(),
            card: cc,
            zona: zInv,
            slot: sInv >= 0 ? sInv : 0,
            cara: true,
            pos: (datos?.posicion as Posicion) || "ATK",
            atk: atq(cc),
            def: def(cc),
          });
          break;
        }
        case "repartirInicial": {
          const n = Math.max(0, Number(datos?.cantidad) || 5);
          for (let i = 0; i < n; i++) {
            j.deck.shift();
            j.mano.push({ cardType: "monster", Nombre: "carta oculta" } as Card);
          }
          break;
        }
        case "barajear":
          break;
        case "moverCartaCampo": {
          const z = (datos?.hacia as ZonaId) || (datos?.zona as ZonaId) || "Mo";
          const slot = typeof datos?.slotHacia === "number" ? datos.slotHacia : (typeof datos?.slot === "number" ? datos.slot : 0);
          const f = j.campo.find((x) =>
            (datos?.carta && nombre(x.card) === datos.carta && (typeof datos?.slotDesde !== "number" || (x.slot ?? -1) === datos.slotDesde || x.zona === datos?.desde)) ||
            (x.zona === datos?.desde && (x.slot ?? -1) === datos?.slotDesde)
          );
          if (f) {
            const ocup = j.campo.find((x) => x.uid !== f.uid && x.zona === z && (x.slot ?? -1) === slot);
            if (ocup) { const az = f.zona, as = f.slot ?? 0; f.zona = ocup.zona; f.slot = ocup.slot ?? 0; ocup.zona = az; ocup.slot = as; }
            else { f.zona = z; f.slot = slot; }
          }
          break;
        }
        case "taparCasilla": {
          const objetivo: Jugador = (datos?.objetivo && p.jugadores[datos.objetivo]) || j;
          const f = objetivo.campo.find((x) =>
            (datos?.carta && nombre(x.card) === datos.carta && x.zona === datos?.zona) ||
            (x.zona === datos?.zona && (x.slot ?? -1) === datos?.slot)
          );
          if (f) f.tapada = !!datos?.tapada;
          break;
        }
        case "bloquearCasilla": {
          const objetivo: Jugador = (datos?.objetivo && p.jugadores[datos.objetivo]) || j;
          const z = (datos?.zona as ZonaId) || "Mo";
          const slot = typeof datos?.slot === "number" ? datos.slot : 0;
          if (!objetivo.campo.some((x) => x.zona === z && (x.slot ?? -1) === slot)) {
            objetivo.campo.push({ uid: nuevoUid(), card: { cardType: "monster", Nombre: "Casilla bloqueada" } as Card, zona: z, slot, cara: false, pos: "ATK", atk: null, def: null, tapada: true, bloqueo: true });
          }
          break;
        }
        case "verEfectoDeck":
          break;
        case "buscarCarta":
          j.deck.pop();
          j.mano.push({ cardType: "monster", Nombre: "carta oculta" } as Card);
          break;
        case "darCarta": {
          const to = datos?.receptor;
          if (to && p.jugadores[to]) {
            j.mano.pop();
            // La carta real viaja en el registro: quien la recibe la ve con su
            // información, en vez de quedarse con una carta oculta sin datos.
            const cc = datos?.cartaObj || cartaPorNombre(datos?.carta);
            p.jugadores[to].mano.push(cc);
          }
          break;
        }
        case "guardarDeck": {
          if (datos?.desde === "pila") { sacarDePila("deck"); break; }
          const i = j.campo.findIndex((x) => nombre(x.card) === datos?.carta);
          const i2 = i >= 0 ? i : j.campo.findIndex((x) => norm(nombre(x.card)) === norm(String(datos?.carta || "")));
          if (datos?.desde === "mano") {
            if (j.mano.length > 0) j.mano.pop();
          } else if (i2 >= 0) {
            j.campo.splice(i2, 1);
          } else if (j.mano.length > 0) {
            j.mano.pop();
          }
          j.deck.push({ cardType: "monster", Nombre: "carta oculta" } as Card);
          break;
        }
        case "guardarExtra": {
          if (datos?.desde === "pila") { sacarDePila("extra"); break; }
          const i = j.campo.findIndex((x) => nombre(x.card) === datos?.carta);
          const i2 = i >= 0 ? i : j.campo.findIndex((x) => norm(nombre(x.card)) === norm(String(datos?.carta || "")));
          if (datos?.desde === "mano") {
            if (j.mano.length > 0) j.mano.pop();
          } else if (i2 >= 0) {
            j.campo.splice(i2, 1);
          } else if (j.mano.length > 0) {
            j.mano.pop();
          }
          j.extra.push({ cardType: "monster", Nombre: "carta oculta" } as Card);
          break;
        }
        case "apilarCarta": {
          // Quita la carta origen de donde estuviera (mano, campo o pila) y la
          // coloca encima o debajo de la pila objetivo.
          let src: Ficha | null = null;
          const sIdx = j.campo.findIndex((x) => coincide(nombre(x.card), datos?.carta));
          if (sIdx >= 0) src = j.campo.splice(sIdx, 1)[0];
          if (!src) {
            for (const top of j.campo) {
              const arr = top.apiladas || [];
              const i = arr.findIndex((x) => coincide(nombre(x.card), datos?.carta));
              if (i >= 0) { src = arr.splice(i, 1)[0]; if (!arr.length) delete top.apiladas; break; }
            }
          }
          if (!src && datos?.desde === "mano" && j.mano.length) {
            const cc = j.mano.pop()!;
            src = {
              uid: nuevoUid(), card: cc, zona: "Mo", slot: 0, cara: true, pos: "ATK",
              atk: esMonstruo(cc) ? atq(cc) : null, def: esMonstruo(cc) ? def(cc) : null,
            };
          }
          const t = j.campo.find((x) => coincide(nombre(x.card), datos?.sobre));
          if (!src || !t || t.uid === src.uid) break;
          const srcDebajo = src.apiladas || [];
          src.apiladas = undefined;
          src.zona = t.zona;
          src.slot = t.slot;
          if (datos?.posicion === "debajo") {
            t.apiladas = [...(t.apiladas || []), ...srcDebajo, src];
            sincronizarPila(t);
          } else {
            src.apiladas = [...srcDebajo, ...(t.apiladas || []), t];
            const k = j.campo.indexOf(t);
            j.campo[k] = src;
            sincronizarPila(src);
          }
          break;
        }
        case "desapilarCarta":
          sacarDePila("campo");
          break;
        case "voltearEnPila": {
          for (const top of j.campo) {
            const q = (top.apiladas || []).find((x) => coincide(nombre(x.card), datos?.carta));
            if (q) { q.cara = datos?.boca === "abajo" ? false : !q.cara; break; }
          }
          break;
        }
        case "mostrarCarta":
          // el mensaje "mostrar" ya revela la carta
          break;
        default:
          break;
      }
      if (counts) {
        const oculta = () => ({ cardType: "monster", Nombre: "carta oculta" } as Card);
        syncCount(j.mano, counts.manoN, oculta);
        syncCount(j.deck, counts.deckN, oculta);
        syncCount(j.extra, counts.extraN, oculta);
        // cementerio/destierro/campo have real cards; only trim extras to avoid ghost growth
        if (typeof counts.cementerioN === "number") while (j.cementerio.length > counts.cementerioN) j.cementerio.pop();
        if (typeof counts.destierroN === "number") while (j.destierro.length > counts.destierroN) j.destierro.pop();
        if (typeof counts.campoN === "number") while (j.campo.length > counts.campoN) j.campo.pop();
      }
    });
  }

  function onMsg(msg: any) {
    if (!msg) return;
    const pid = msg.pid || (typeof msg.jugador === "string" && msg.jugador !== "Sistema" ? msg.jugador : "");
    if (pid && pid === yoId) return;
    // Si aún no cargó el catálogo/partida, guardamos para aplicar al cargar.
    if (!ref.current || catalogoRef.current.length === 0) {
      if (msg.tipo !== "pedido") pendientesRef.current.push(msg);
      return;
    }
    switch (msg.tipo) {
      case "estado": {
        if (msg.para && msg.para !== yoId) break;
        const raw = msg.estado;
        // Ignora estados incompletos (mensajes viejos o de otra versión).
        const arrays = ["mano", "deck", "campo", "cementerio", "destierro", "extra"];
        if (!raw || arrays.some((k) => !Array.isArray((raw as any)[k]))) break;
        const est: Jugador = structuredClone(raw);
        if (msg.pid !== yoId && !esCompanero(msg.pid)) {
          est.mano = OCULTA(est.mano.length);
          est.deck = OCULTA(est.deck.length);
          est.extra = OCULTA(est.extra.length);
        }
        setP((p) => {
          if (p.jugadores[msg.pid]) p.jugadores[msg.pid] = est;
          else {
            // Si el jugador aún no existe en mi estado, lo agrego con lo recibido.
            p.jugadores[msg.pid] = est;
            if (!p.orden.includes(msg.pid)) p.orden.push(msg.pid);
          }
        });
        break;
      }
      case "log": {
        const entrada: LogEntry = {
          hora: msg.hora || horaAhora(),
          jugador: msg.jugador,
          accion: msg.accion,
          datos: msg.datos || {},
          texto: msg.texto,
          rel: relDe(msg.jugador),
        };
        setLog((l) => [...l, entrada]);
        // Respaldo visual: si no llega/encaja el "estado", reconstruimos desde el log.
        const actor = msg.pid || msg.jugador;
        if (actor && msg.jugador && msg.jugador !== "Sistema") {
          aplicarLogRemoto(actor, msg.jugador, msg.accion, msg.datos || {});
          if (msg.accion === "robarCarta") {
            setToast({ texto: `${msg.jugador} robó una carta del deck` });
            setTimeout(() => setToast(null), 1800);
          } else if (msg.accion === "buscarCarta") {
            setToast({ texto: `${msg.jugador} sacó una carta del deck` });
            setTimeout(() => setToast(null), 1800);
          } else if (msg.accion === "repartirInicial") {
            setToast({ texto: `${msg.jugador} tomó su mano inicial` });
            setTimeout(() => setToast(null), 1800);
          }
        }
        break;
      }
      case "lp": {
        setP((p) => {
          if (p.modo === "1v1" && p.jugadores[msg.pid]) p.jugadores[msg.pid].lp = msg.valor;
          else p.teamLP[msg.equipo as 1 | 2] = msg.valor;
        });
        setLpGolpe((x) => x + 1);
        break;
      }
      case "turno": {
        setP((p) => {
          p.turno = msg.turno;
          p.primeraRonda = msg.primeraRonda;
        });
        break;
      }
      case "pedirRobo": {
        if (msg.de === yoId) break;
        setModal({ t: "permisoRobo", de: msg.de, nombre: msg.nombre || msg.de });
        break;
      }
      case "respRobo": {
        if (msg.de === yoId) break;
        if (msg.ok) {
          setAviso(`${msg.nombre || msg.de} aprobó el robo.`);
          ejecutarRobo();
        } else {
          setAviso(`${msg.nombre || msg.de} rechazó el robo.`);
        }
        setTimeout(() => setAviso(null), 2200);
        break;
      }
      case "mostrar": {
        setToast({ texto: `${msg.de} te mostró: ${msg.carta}`, card: msg.cartaObj });
        setTimeout(() => setToast(null), 4200);
        break;
      }
      case "sistema": {
        setLog((l) => [
          ...l,
          { hora: horaAhora(), jugador: "Sistema", accion: "sistema", datos: {}, texto: msg.texto, rel: "sistema" },
        ]);
        break;
      }
      case "pedido": {
        if (ref.current && ref.current.jugadores[yoId]) emitirEstado();
        break;
      }
    }
  }

  /* ---------------- emisión ---------------- */
  function hacer(accion: string, datos: any, fn: (p: Partida) => void) {
    setP(fn);
    const yo = ref.current!.jugadores[yoId];
    const texto = formatearAccion(yo.nombre, accion, datos);
    const entrada: LogEntry = { hora: horaAhora(), jugador: yo.nombre, accion, datos, texto, rel: "yo" };
    setLog((l) => [...l, entrada]);
    const counts = { manoN: yo.mano.length, deckN: yo.deck.length, cementerioN: yo.cementerio.length, destierroN: yo.destierro.length, extraN: yo.extra.length, campoN: yo.campo.length };
    // No filtrar nombres de cartas ocultas/tapadas ni de movimientos en el registro público.
    const privado =
      (accion === "colocarCarta" && datos?.boca === "abajo") ||
      (accion === "voltearCarta" && datos?.boca === "abajo") ||
      accion === "moverCartaCampo" ||
      accion === "taparCasilla" ||
      accion === "apilarCarta" ||
      accion === "desapilarCarta" ||
      accion === "voltearEnPila" ||
      datos?.desde === "pila";
    const datosPublicos = privado
      ? { ...datos, carta: undefined, cartaObj: undefined, sobre: undefined, pila: undefined, intercambio: undefined }
      : datos;
    emit({ tipo: "log", hora: entrada.hora, jugador: yo.nombre, accion, datos: { ...datosPublicos, _counts: counts }, texto, pid: yoId });
    emitirEstado();
  }

  const yo = partida?.jugadores[yoId];
  const esMiTurno = !!partida && partida.orden[partida.turno] === yoId;
  const sinRobo = !!partida && partida.primeraRonda && esMiTurno;

  /* ---------------- acciones ---------------- */
  function ejecutarRobo() {
    const p0 = ref.current;
    const yy = p0?.jugadores[yoId];
    if (!p0 || !yy) return;
    if (yy.deck.length === 0) {
      notificar("Tu deck está vacío: no puedes robar (derrota manual).");
      return;
    }
    hacer("robarCarta", {}, (p) => {
      const j = p.jugadores[yoId];
      const c = j.deck.shift();
      if (c) j.mano.push(c);
      j.deck = barajar(j.deck);
    });
    setToast({ texto: "Robaste una carta del deck" });
    setTimeout(() => setToast(null), 1800);
    setSel(null);
  }

  function robar() {
    if (!yo) return;
    if (yo.deck.length === 0) {
      notificar("Tu deck está vacío: no puedes robar (derrota manual).");
      return;
    }
    const robada = yo.deck[0];
    hacer("robarCarta", {}, (p) => {
      const j = p.jugadores[yoId];
      const c = j.deck.shift();
      if (c) j.mano.push(c);
      j.deck = barajar(j.deck);
    });
    if (robada) {
      setToast({ texto: "Robaste una carta del deck" });
      setTimeout(() => setToast(null), 1800);
    }
    setSel(null);
  }

  function barajarDeck() {
    hacer("barajear", {}, (p) => {
      p.jugadores[yoId].deck = barajar(p.jugadores[yoId].deck);
    });
  }


  


  // Reparto inicial: se hace ya dentro de la partida, no al crear el estado,
  // para que el mensaje llegue con la sala formada y el rival vea la mano.
  function repartirInicial() {
    if (repartidoRef.current || !ref.current) return;
    const ids = esLocal ? Object.keys(ref.current.jugadores) : [yoId];
    if (!ids.some((id) => ref.current!.jugadores[id]?.deck.length)) return;
    repartidoRef.current = true;
    hacer("repartirInicial", { cantidad: 5 }, (p) => {
      ids.forEach((id) => {
        const jj = p.jugadores[id];
        if (!jj) return;
        for (let i = 0; i < 5; i++) {
          const c = jj.deck.shift();
          if (c) jj.mano.push(c);
        }
      });
    });
    setToast({
      texto: esLocal ? "Reparto inicial: 5 cartas por jugador" : "Robaste tus 5 cartas iniciales",
    });
    setTimeout(() => setToast(null), 2200);
  }

  function buscarCarta(c: Card) {
    const enMazo = yo?.deck.some((x) => nombre(x) === nombre(c));
    hacer("buscarCarta", { carta: nombre(c), cartaObj: c }, (p) => {
      const j = p.jugadores[yoId];
      const i = j.deck.findIndex((x) => nombre(x) === nombre(c));
      if (i >= 0) {
        const [c2] = j.deck.splice(i, 1);
        j.mano.push(c2);
      }
      j.deck = barajar(j.deck);
    });
    setModal(null);
    if (enMazo) {
      setToast({ texto: "Sacaste una carta del deck" });
      setTimeout(() => setToast(null), 1800);
    }
  }

  // Mirar el efecto de una carta del mazo no la saca, pero baraja el deck al terminar.
  function verCartaDeck(c: Card) {
    setInfoCard(c);
    hacer("verEfectoDeck", { carta: nombre(c) }, (p) => {
      p.jugadores[yoId].deck = barajar(p.jugadores[yoId].deck);
    });
  }

  function zonaValida(c: Card, z: ZonaId): boolean {
    const t = norm(c.Tipo || "");
    if (z === "Mo" || z === "Me") return esMonstruo(c);
    if (z === "Pe") return esPendulo(c);
    if (z === "C") return t.includes("campo");
    if (z === "Ma") return !esMonstruo(c) || t.includes("campo") || norm(c.Pendulo) === "si";
    return false;
  }

  function moverFichaCampo(uid: string, z: ZonaId, slot: number) {
    if (!yo) return;
    const f = yo.campo.find((x) => x.uid === uid);
    if (!f) return;
    if (f.bloqueo) { notificar("Una casilla bloqueada no se puede mover."); return; }
    if (f.zona === z && (f.slot ?? -1) === slot) return;
    if (!zonaValida(f.card, z)) {
      notificar(`${nombre(f.card)} no puede ir en ${ZONAS[z]}.`);
      return;
    }
    const max = TOPE_ZONA[z] ?? 0;
    if (slot < 0 || slot >= max) { notificar("Casilla inválida."); return; }
    const ocupante = yo.campo.find((x) => x.zona === z && (x.slot ?? -1) === slot && x.uid !== uid);
    if (ocupante?.bloqueo) { notificar("Esa casilla está bloqueada."); return; }
    const datos = { desde: f.zona, slotDesde: f.slot ?? 0, hacia: z, slotHacia: slot, intercambio: !!ocupante };
    if (ocupante) {
      hacer("moverCartaCampo", datos, (p) => {
        const j = p.jugadores[yoId];
        const a = j.campo.find((x) => x.uid === uid);
        const b = j.campo.find((x) => x.uid === ocupante.uid);
        if (!a || !b) return;
        const az = a.zona, as = a.slot ?? 0;
        a.zona = b.zona; a.slot = b.slot ?? 0;
        b.zona = az; b.slot = as;
      });
    } else {
      hacer("moverCartaCampo", datos, (p) => {
        const j = p.jugadores[yoId];
        const a = j.campo.find((x) => x.uid === uid);
        if (!a) return;
        a.zona = z; a.slot = slot;
      });
    }
    setMoverFicha(null);
    setApilarSel(null);
  }

  // Tapar/destapar una casilla (propia o del rival): sigue en el registro y en
  // el estado, pero se dibuja como casilla negra y el rival no ve su contenido.
  function taparFichaDe(f: Ficha, ownerId: string) {
    const sera = !f.tapada;
    if (!partida?.jugadores[ownerId]?.campo.some((x) => x.uid === f.uid)) return;
    hacer(
      "taparCasilla",
      { carta: nombre(f.card), zona: f.zona, slot: f.slot ?? 0, tapada: sera, objetivo: ownerId },
      (p) => {
        const x = p.jugadores[ownerId]?.campo.find((c) => c.uid === f.uid);
        if (x) x.tapada = sera;
      }
    );
  }

  function bloquearCasillaEn(z: ZonaId, slot: number, ownerId: string) {
    const otro = partida?.jugadores[ownerId];
    if (!otro) return;
    const max = TOPE_ZONA[z] ?? 0;
    if (max <= 0 || slot < 0 || slot >= max) { notificar("Casilla inválida."); return; }
    if (otro.campo.some((f) => f.zona === z && (f.slot ?? -1) === slot)) {
      notificar("Esa casilla ya está ocupada.");
      return;
    }
    hacer("bloquearCasilla", { zona: z, slot, objetivo: ownerId }, (p) => {
      const j = p.jugadores[ownerId];
      if (!j || j.campo.some((f) => f.zona === z && (f.slot ?? -1) === slot)) return;
      j.campo.push({
        uid: nuevoUid(),
        card: { cardType: "monster", Nombre: "Casilla bloqueada" } as Card,
        zona: z,
        slot,
        cara: false,
        pos: "ATK",
        atk: null,
        def: null,
        tapada: true,
        bloqueo: true,
      });
    });
  }

  function soltar(z: ZonaId, slot: number, data: string, owner?: string) {
    if (!data) return;
    if (owner && owner !== yoId) {
      notificar("Ese tablero es del rival: su tablero lo controla él.");
      return;
    }
    if (data.startsWith("i:")) {
      intentarColocar(parseInt(data.slice(2), 10), z, slot);
      return;
    }
    if (data.startsWith("f:")) {
      moverFichaCampo(data.slice(2), z, slot);
      return;
    }
  }

  function slotLibre(j: Jugador, z: ZonaId): number {
    const max = TOPE_ZONA[z] ?? 0;
    const ocupados = new Set(j.campo.filter((f) => f.zona === z).map((f) => f.slot ?? 0));
    for (let i = 0; i < max; i++) if (!ocupados.has(i)) return i;
    return -1;
  }

  function intentarColocar(idx: number, z: ZonaId, slot?: number) {
    if (!yo) return;
    const c = yo.mano[idx];
    if (!c) return;
    if (!zonaValida(c, z)) {
      notificar(`${nombre(c)} no puede ir en ${ZONAS[z]}.`);
      return;
    }
    const max = TOPE_ZONA[z] ?? 0;
    const ocupadas = yo.campo.filter((f) => f.zona === z).length;
    const slotObjetivo = typeof slot === "number" ? slot : slotLibre(yo, z);
    if (slotObjetivo < 0 || slotObjetivo >= max || ocupadas >= max) {
      notificar(`${ZONAS[z]} llena (${ocupadas}/${max}).`);
      return;
    }
    if (yo.campo.some((f) => f.zona === z && (f.slot ?? -1) === slotObjetivo)) {
      notificar(`Esa casilla de ${ZONAS[z]} ya está ocupada.`);
      return;
    }
    setModal({ t: "colocar", idx, zona: z, slot: slotObjetivo });
  }

  function colocar(idx: number, z: ZonaId, pos: Posicion, cara: boolean, slot?: number) {
    const realSlot = typeof slot === "number" ? slot : slotLibre(yo!, z);
    if (realSlot < 0 || yo!.campo.some((f) => f.zona === z && (f.slot ?? -1) === realSlot)) {
      notificar(`Esa casilla de ${ZONAS[z]} ya está ocupada.`);
      setModal(null);
      return;
    }
    hacer(
      "colocarCarta",
      { carta: nombre(yo!.mano[idx]), zona: z, slot: realSlot, boca: cara ? "arriba" : "abajo", posicion: pos },
      (p) => {
        const j = p.jugadores[yoId];
        const s = typeof slot === "number" ? slot : slotLibre(j, z);
        if (s < 0 || j.campo.some((f) => f.zona === z && (f.slot ?? -1) === s)) return;
        const c = j.mano.splice(idx, 1)[0];
        if (!c) return;
        j.campo.push({
          uid: nuevoUid(),
          card: c,
          zona: z,
          slot: s,
          cara,
          pos,
          atk: esMonstruo(c) ? atq(c) : null,
          def: esMonstruo(c) ? def(c) : null,
        });
      }
    );
    setModal(null);
    setSel(null);
    setMoverFicha(null);
    setApilarSel(null);
  }

  function conFicha(uid: string, fn: (f: Ficha, j: Jugador) => void) {
    return (p: Partida) => {
      const j = p.jugadores[yoId];
      const f = j.campo.find((x) => x.uid === uid);
      if (f) fn(f, j);
    };
  }

  function voltear(f: Ficha) {
    const cara = !f.cara;
    hacer(
      "voltearCarta",
      { carta: nombre(f.card), zona: f.zona, slot: f.slot ?? 0, boca: cara ? "arriba" : "abajo" },
      conFicha(f.uid, (x) => (x.cara = cara))
    );
  }

  function activarPendulo(f: Ficha) {
    if (f.zona !== "Pe" || !esPendulo(f.card)) return;
    hacer("activarEfectoPendulo", { carta: nombre(f.card) }, () => {});
    setModal({ t: "pendulo", f });
  }

  function cambiarPosicion(f: Ficha, pos: Posicion) {
    hacer(
      "cambiarPosicion",
      { carta: nombre(f.card), posicion: pos },
      conFicha(f.uid, (x) => (x.pos = pos))
    );
  }

  function modificarStat(f: Ficha, stat: "ATQ" | "DEF", valor: number) {
    const anterior = stat === "ATQ" ? f.atk : f.def;
    hacer(
      "modificarStats",
      { stat, carta: nombre(f.card), anterior, nuevo: valor },
      conFicha(f.uid, (x) => (stat === "ATQ" ? (x.atk = valor) : (x.def = valor)))
    );
    setModal(null);
  }

  function mover(src: Src, destino: "cementerio" | "destierro" | "mano" | "deck" | "extra") {
    if (!yo) return;
    let c: Card | null = null;
    let apiladas: Card[] = [];
    if (src.desde === "campo") {
      const f = yo.campo.find((x) => x.uid === src.uid);
      c = f?.card || null;
      if (f) apiladas = (f.apiladas || []).map((x) => x.card);
    } else c = yo.mano[src.idx] || null;
    if (!c) return;
    const accion =
      destino === "cementerio"
        ? "enviarCementerio"
        : destino === "destierro"
          ? "desterrar"
          : destino === "mano"
            ? "regresarMano"
            : destino === "deck"
              ? "guardarDeck"
              : "guardarExtra";
    hacer(accion, { carta: nombre(c), cartaObj: c, desde: src.desde, materias: apiladas.length }, (p) => {
      const j = p.jugadores[yoId];
      const moverCarta = (cc: Card) => {
        if (destino === "cementerio") j.cementerio.push(cc);
        else if (destino === "destierro") j.destierro.push(cc);
        else if (destino === "mano") j.mano.push(cc);
        else if (destino === "deck") j.deck.push(cc);
        else j.extra.push(cc);
      };
      let cc: Card | null = null;
      let mats: Card[] = [];
      if (src.desde === "campo") {
        const i = j.campo.findIndex((x) => x.uid === src.uid);
        if (i >= 0) {
          const [f] = j.campo.splice(i, 1);
          cc = f.card;
          mats = (f.apiladas || []).map((x) => x.card);
        }
      } else if (src.desde === "mano" && j.mano[src.idx]) {
        cc = j.mano.splice(src.idx, 1)[0];
      }
      if (!cc) return;
      moverCarta(cc);
      mats.forEach(moverCarta);
      if (destino === "deck") j.deck = barajar(j.deck);
    });
    setSel(null);
    setApilarSel(null);
  }

  /* ---------------- apilado manual (materias / pilas) ---------------- */
  type OrigenApilar =
    | { origen: "mano"; idx: number }
    | { origen: "campo"; uid: string }
    | { origen: "extra"; idx: number };

  // Mantiene zona/slot de las cartas apiladas sincronizados con la carta superior.
  function sincronizarPila(top: Ficha) {
    (top.apiladas || []).forEach((m) => {
      m.zona = top.zona;
      m.slot = top.slot;
    });
  }

  function apilarCarta(origen: OrigenApilar, objetivoUid: string, modo: "encima" | "debajo") {
    if (!yo) return;
    const objetivo = yo.campo.find((x) => x.uid === objetivoUid);
    if (!objetivo) { notificar("Elige una carta del campo como base de la pila."); setApilarSel(null); return; }
    if (objetivo.bloqueo) { notificar("Una casilla bloqueada no puede servir de base."); setApilarSel(null); return; }
    const srcCard =
      origen.origen === "mano" ? yo.mano[origen.idx]
        : origen.origen === "extra" ? yo.extra[origen.idx]
          : fichaEnPila(yo, origen.uid)?.f.card;
    if (!srcCard) { notificar("La carta elegida ya no está disponible."); setApilarSel(null); return; }
    if (origen.origen === "campo" && origen.uid === objetivoUid) {
      notificar("No puedes apilar una carta sobre sí misma.");
      setApilarSel(null);
      return;
    }
    hacer(
      "apilarCarta",
      { carta: nombre(srcCard), sobre: nombre(objetivo.card), posicion: modo, desde: origen.origen, zona: objetivo.zona, slot: objetivo.slot ?? 0 },
      (p) => {
        const j = p.jugadores[yoId];
        const t = j.campo.find((x) => x.uid === objetivoUid);
        if (!t) return;
        let src: Ficha | null = null;
        if (origen.origen === "mano" || origen.origen === "extra") {
          const lista = origen.origen === "mano" ? j.mano : j.extra;
          const c = lista.splice(origen.idx, 1)[0];
          if (!c) return;
          src = {
            uid: nuevoUid(), card: c, zona: t.zona, slot: t.slot, cara: true, pos: "ATK",
            atk: esMonstruo(c) ? atq(c) : null, def: esMonstruo(c) ? def(c) : null,
          };
        } else {
          const hallada = fichaEnPila(j, origen.uid);
          if (!hallada) return;
          src = hallada.lista.splice(hallada.idx, 1)[0];
        }
        if (!src || src.uid === t.uid) return;
        const srcDebajo = src.apiladas || [];
        src.apiladas = undefined;
        src.zona = t.zona;
        src.slot = t.slot;
        if (modo === "encima") {
          // La carta elegida queda arriba; la base y sus materiales van debajo.
          src.apiladas = [...srcDebajo, ...(t.apiladas || []), t];
          const k = j.campo.indexOf(t);
          j.campo[k] = src;
          sincronizarPila(src);
        } else {
          // La carta elegida se agrega como material debajo de la base.
          t.apiladas = [...(t.apiladas || []), ...srcDebajo, src];
          sincronizarPila(t);
        }
      }
    );
    setApilarSel(null);
    setMoverFicha(null);
    setSel(null);
    setModal(null);
    notificar(
      modo === "encima"
        ? "Carta puesta encima. Haz click en la pila para ver y mover cada carta."
        : "Carta puesta debajo como material. Haz click en la pila para verla."
    );
  }

  function moverDesdePila(
    pilaUid: string,
    childUid: string,
    destino: "cementerio" | "destierro" | "mano" | "deck" | "extra" | "campo"
  ) {
    if (!yo) return;
    const hallada = fichaEnPila(yo, childUid);
    if (!hallada?.padre || hallada.padre.uid !== pilaUid) return;
    const f = hallada.f;
    const accion =
      destino === "campo" ? "desapilarCarta"
        : destino === "cementerio" ? "enviarCementerio"
          : destino === "destierro" ? "desterrar"
            : destino === "mano" ? "regresarMano"
              : destino === "deck" ? "guardarDeck" : "guardarExtra";
    hacer(accion, { carta: nombre(f.card), cartaObj: f.card, desde: "pila", destino, pilaUid, childUid }, (p) => {
      const j = p.jugadores[yoId];
      const top = j.campo.find((x) => x.uid === pilaUid);
      if (!top?.apiladas) return;
      const i = top.apiladas.findIndex((x) => x.uid === childUid);
      if (i < 0) return;
      const [q] = top.apiladas.splice(i, 1);
      if (!top.apiladas.length) delete top.apiladas;
      if (destino === "campo") {
        const z = zonaValida(q.card, top.zona)
          ? top.zona
          : ((["Mo", "Me", "Ma"].find((zz) => zonaValida(q.card, zz as ZonaId)) || top.zona) as ZonaId);
        const s = slotLibre(j, z);
        if (s < 0) {
          j.cementerio.push(q.card);
          notificar("No hay casilla libre: la carta fue al cementerio.");
        } else {
          j.campo.push({ ...q, zona: z, slot: s, apiladas: q.apiladas?.length ? q.apiladas : undefined });
        }
      } else if (destino === "cementerio") j.cementerio.push(q.card);
      else if (destino === "destierro") j.destierro.push(q.card);
      else if (destino === "mano") j.mano.push(q.card);
      else if (destino === "deck") { j.deck.push(q.card); j.deck = barajar(j.deck); }
      else j.extra.push(q.card);
    });
  }

  function voltearEnPila(pilaUid: string, childUid: string) {
    if (!yo) return;
    const hallada = fichaEnPila(yo, childUid);
    if (!hallada?.padre || hallada.padre.uid !== pilaUid) return;
    const cara = !hallada.f.cara;
    hacer(
      "voltearEnPila",
      { carta: nombre(hallada.f.card), boca: cara ? "arriba" : "abajo", pilaUid, childUid },
      (p) => {
        const top = p.jugadores[yoId].campo.find((x) => x.uid === pilaUid);
        const q = top?.apiladas?.find((x) => x.uid === childUid);
        if (q) q.cara = cara;
      }
    );
  }

  function regresarDelCementerio(i: number, destino: "mano" | "Mo" | "Me") {
    if (!yo) return;
    const c = yo.cementerio[i];
    if (!c) return;
    hacer("regresarCementerio", { carta: nombre(c), destino }, (p) => {
      const j = p.jugadores[yoId];
      const [cc] = j.cementerio.splice(i, 1);
      if (!cc) return;
      if (destino === "mano") j.mano.push(cc);
      else
        j.campo.push({
          uid: nuevoUid(),
          card: cc,
          zona: destino,
          slot: slotLibre(j, destino),
          cara: true,
          pos: "ATK",
          atk: esMonstruo(cc) ? atq(cc) : null,
          def: esMonstruo(cc) ? def(cc) : null,
        });
    });
  }

  function invocarDeExtra(i: number, z: ZonaId, pos: Posicion) {
    if (!yo) return;
    const c = yo.extra[i];
    if (!c) return;
    const s = slotLibre(yo, z);
    if (s < 0) { notificar(`${ZONAS[z]} llena.`); return; }
    hacer(
      "invocarExtraDeck",
      { carta: nombre(c), zona: z, slot: s, posicion: pos },
      (p) => {
        const j = p.jugadores[yoId];
        const [cc] = j.extra.splice(i, 1);
        if (!cc) return;
        const ss = slotLibre(j, z);
        j.campo.push({
          uid: nuevoUid(),
          card: cc,
          zona: z,
          slot: ss >= 0 ? ss : 0,
          cara: true,
          pos,
          atk: atq(cc),
          def: def(cc),
        });
      }
    );
    setModal(null);
  }

  function darCarta(idx: number, receptor: string) {
    if (!yo || !yo.mano[idx]) return;
    const c = yo.mano[idx];
    hacer("darCarta", { receptor, carta: nombre(c), cartaObj: c }, (p) => {
      const j = p.jugadores[yoId];
      const [c] = j.mano.splice(idx, 1);
      if (c && p.jugadores[receptor]) p.jugadores[receptor].mano.push(c);
    });
    setModal(null);
  }

  function mostrarCarta(idx: number, para: "todos" | "compañero") {
    if (!yo || !yo.mano[idx]) return;
    const c = yo.mano[idx];
    const destino = para === "todos" ? "todos" : "tu compañero";
    hacer("mostrarCarta", { carta: nombre(c), receptor: destino }, () => {});
    emit({
      tipo: "mostrar",
      de: yoId,
      carta: nombre(c),
      cartaObj: c,
      para,
      pid: `${Math.random()}`,
    });
    setToast({ texto: `Mostraste ${nombre(c)} a ${destino}`, card: c });
    setTimeout(() => setToast(null), 3000);
  }

  function modificarLP(delta: number) {
    if (!yo) return;
    const esEquipo = partida!.modo === "2v2";
    const anterior = esEquipo ? partida!.teamLP[yo.equipo as 1 | 2] : yo.lp;
    const nuevo = Math.max(0, anterior + delta);
    const alcance = esEquipo ? `los LP del Equipo ${yo.equipo}` : "sus LP";
    hacer(
      "modificarLP",
      { anterior, nuevo, diferencia: nuevo - anterior, alcance },
      (p) => {
        if (p.modo === "1v1") p.jugadores[yoId].lp = nuevo;
        else p.teamLP[yo.equipo as 1 | 2] = nuevo;
      }
    );
    emit({
      tipo: "lp",
      pid: yoId,
      equipo: yo.equipo,
      valor: nuevo,
    });
    setLpGolpe((x) => x + 1);
    setModal(null);
  }

  function declararAtaque(uid: string, objetivo: string) {
    const f = yo?.campo.find((x) => x.uid === uid);
    if (!f) return;
    hacer("declararAtaque", { atacante: nombre(f.card), objetivo }, () => {});
    setModal(null);
  }

  function pasarFase() {
    if (!esMiTurno) return;
    hacer("pasarFase", {}, (p) => (p.jugadores[yoId].fase = 2));
  }

  function terminarTurno() {
    if (!esMiTurno || !partida) return;
    const n = (partida.turno + 1) % partida.orden.length;
    const segundaVuelta = !partida.primeraRonda;
    hacer("terminarTurno", {}, (p) => {
      p.turno = n;
      p.jugadores[yoId].fase = 1;
      const sig = p.jugadores[p.orden[n]];
      if (sig) {
        sig.fase = 1;
        sig.robado = false;
      }
      if (p.primeraRonda) p.primeraRonda = false;
    });
    void segundaVuelta;
    emit({ tipo: "turno", turno: n, primeraRonda: false });
    if (esLocal) {
      setSel(null);
      setModal(null);
      setCtx(null);
    }
  }

  /* ---------------- menús ---------------- */
  function menuDeck(_idx: number | null): MenuItem[] {
    return [
      { label: "Ver efecto / sacar carta del deck", onClick: () => setModal({ t: "buscar" }) },
      { label: "Barajear el deck", onClick: barajarDeck },
      { label: "Robar una carta", onClick: robar },
    ];
  }

  function menuZona(z: ZonaId, slot: number, ownerId: string = yoId): MenuItem[] {
    if (!yo) return [];
    if (z === "DK" && ownerId === yoId) return menuDeck(sel);
    const dueno = partida?.jugadores[ownerId];
    if (!dueno) return [];
    const items: MenuItem[] = [];
    const ocupante = dueno.campo.find((f) => f.zona === z && (f.slot ?? -1) === slot);
    const delYo = ownerId === yoId;
    const puedeTapar = delYo || esLocal;
    if (delYo && moverFicha) {
      items.push({ label: "Mover carta aquí", onClick: () => moverFichaCampo(moverFicha, z, slot) });
      items.push({ label: "Cancelar movimiento", onClick: () => { setMoverFicha(null); notificar("Movimiento cancelado."); } });
      items.push({ sep: true, label: "", onClick: () => {} });
    }
    if (ocupante) {
      if (puedeTapar) {
        items.push({ label: ocupante.tapada ? "Destapar casilla" : "Tapar casilla (casilla negra)", onClick: () => taparFichaDe(ocupante, ownerId) });
        items.push({ label: "Ver carta/casilla", onClick: () => { if (puedeVerFicha(ocupante)) setModal({ t: "info", f: ocupante }); else notificar("No puedes ver esta casilla."); } });
      } else {
        items.push({ label: ocupante.tapada ? "Destapar casilla del rival" : "Tapar casilla del rival (casilla negra)", onClick: () => taparFichaDe(ocupante, ownerId) });
      }
    } else if ((TOPE_ZONA[z] ?? 0) > 0) {
      items.push({ label: "Bloquear esta casilla (negra)", onClick: () => bloquearCasillaEn(z, slot, ownerId) });
    }
    if (delYo && sel !== null) items.push({ label: "Colocar carta seleccionada aquí", onClick: () => intentarColocar(sel, z, slot) });
    if (delYo && apilarSel && ocupante && !ocupante.bloqueo) {
      items.push({ label: "Apilar la carta elegida ENCIMA de esta", onClick: () => apilarCarta(apilarSel, ocupante.uid, "encima") });
      items.push({ label: "Apilar la carta elegida DEBAJO de esta", onClick: () => apilarCarta(apilarSel, ocupante.uid, "debajo") });
    }
    if (apilarSel) items.push({ label: "Cancelar apilado", onClick: () => { setApilarSel(null); notificar("Apilado cancelado."); } });
    items.push({ sep: true, label: "", onClick: () => {} });
    items.push({ label: "Info de zona", onClick: () => notificar(`${dueno.nombre} · ${ZONAS[z]}: casilla ${slot + 1}.`) });
    return items;
  }

  function menuFicha(f: Ficha, ownerId: string = yoId): MenuItem[] {
    const mia = f.uid && yo?.campo.some((x) => x.uid === f.uid);
    if (!mia) {
      const visible = puedeVerFicha(f);
      const items: MenuItem[] = [
        {
          label: f.tapada ? "Destapar casilla del rival" : "Tapar casilla del rival (casilla negra)",
          onClick: () => taparFichaDe(f, ownerId),
        },
      ];
      if (visible) {
        items.push({ label: "Ver carta completa", onClick: () => setCartaCompleta(f.card) });
        items.push({ label: "Ver información de la carta", onClick: () => setModal({ t: "info", f }) });
        if (f.apiladas?.length) items.push({ label: `Ver pila del rival (${f.apiladas.length} debajo)`, onClick: () => setModal({ t: "pila", f, ownerId }) });
      } else {
        items.push({ label: "Carta boca abajo o tapada del rival", onClick: () => notificar("No puedes ver el contenido de esta casilla.") });
      }
      return items;
    }
    const esMon = esMonstruo(f.card);
    const items: MenuItem[] = [];
    if (apilarSel) {
      items.push({ label: "Poner la carta elegida ENCIMA de esta", onClick: () => apilarCarta(apilarSel, f.uid, "encima") });
      items.push({ label: "Poner la carta elegida DEBAJO de esta", onClick: () => apilarCarta(apilarSel, f.uid, "debajo") });
      items.push({ label: "Cancelar apilado", onClick: () => { setApilarSel(null); notificar("Apilado cancelado."); } });
      items.push({ sep: true, label: "", onClick: () => {} });
    }
    items.push(
      { label: "Mover a otra casilla", onClick: () => { setMoverFicha(f.uid); setSel(null); notificar("Elige la casilla destino: clic en una casilla vacía o sobre otra carta para intercambiar."); } },
      { label: "Poner cartas en esta pila…", onClick: () => setModal({ t: "apilarElegir", objetivoUid: f.uid }) },
      { label: "Apilar esta carta encima de otra…", onClick: () => { setApilarSel({ origen: "campo", uid: f.uid }); setSel(null); setMoverFicha(null); notificar("Ahora haz click en la carta del campo que quedará debajo (o elige «Encima/Debajo» en su menú)."); } },
    );
    if (f.apiladas?.length) {
      items.push({ label: `Ver pila (${f.apiladas.length} carta(s) debajo)`, onClick: () => setModal({ t: "pila", f, ownerId }) });
    }
    items.push(
      { label: f.tapada ? "Destapar casilla (mostrar al rival)" : "Tapar casilla (ocultar al rival)", onClick: () => taparFichaDe(f, ownerId) },
      { label: f.cara ? "Voltear boca abajo" : "Voltear boca arriba", onClick: () => voltear(f) },
    );
    if (esMon) {
      items.push({
        label: f.pos === "ATK" ? "Cambiar a DEF" : "Cambiar a ATK",
        onClick: () => cambiarPosicion(f, f.pos === "ATK" ? "DEF" : "ATK"),
      });
      items.push({ label: "Modificar ATQ…", onClick: () => setModal({ t: "stat", f, stat: "ATQ" }) });
      items.push({ label: "Modificar DEF…", onClick: () => setModal({ t: "stat", f, stat: "DEF" }) });
      if (f.pos === "ATK" && (f.zona === "Mo" || f.zona === "Me")) {
        items.push({
          label: "Atacar…",
          sub: partida?.primeraRonda && esMiTurno ? "no permitido en el turno 1" : "",
          onClick: () => {
            if (partida?.primeraRonda && esMiTurno) {
              notificar("El primer jugador no puede atacar en su turno 1.");
              return;
            }
            setModal({ t: "ataque", f });
          },
        });
      }
    }
    if (esPendulo(f.card)) {
      items.push({
        label: `Péndulo · escala ${escala(f.card) ?? "—"}`,
        onClick: () => setModal({ t: "info", f, pendulo: true }),
      });
      if (f.cara && f.zona === "Pe") {
        items.push({ label: "Activar efecto péndulo", onClick: () => activarPendulo(f) });
      }
    }
    items.push({ sep: true, label: "", onClick: () => {} });
    items.push({ label: "Regresar a la mano", onClick: () => mover({ desde: "campo", uid: f.uid }, "mano") });
    items.push({ label: "Enviar al cementerio", onClick: () => mover({ desde: "campo", uid: f.uid }, "cementerio") });
    items.push({ label: "Desterrar", onClick: () => mover({ desde: "campo", uid: f.uid }, "destierro") });
    items.push({
      label: "Guardar en el deck (se baraja)",
      onClick: () => mover({ desde: "campo", uid: f.uid }, "deck"),
    });
    items.push({
      label: "Guardar en el extra deck",
      onClick: () => mover({ desde: "campo", uid: f.uid }, "extra"),
    });
    items.push({ label: "Ver carta completa", onClick: () => setCartaCompleta(f.card) });
    items.push({ label: "Ver información", onClick: () => setModal({ t: "info", f }) });
    return items;
  }

  function menuMano(idx: number): MenuItem[] {
    const c = yo?.mano[idx];
    const items: MenuItem[] = [
      {
        label: "Ver carta completa",
        onClick: () => { if (c) setCartaCompleta(c); },
      },
      {
        label: c && esPendulo(c) ? "Ver información y efecto péndulo" : "Ver información",
        onClick: () => { if (c) setModal({ t: "info", card: c }); },
      },
      { label: "Mostrar a todos", onClick: () => mostrarCarta(idx, "todos") },
    ];
    if (cfg?.modo === "2v2") {
      const comp = cfg.equipo1.concat(cfg.equipo2).find((id) => id !== yoId && esCompanero(id));
      if (comp)
        items.push({ label: `Mostrar a ${comp}`, onClick: () => mostrarCarta(idx, "compañero") });
      items.push({ label: "Dar carta a…", onClick: () => setModal({ t: "dar", idx }) });
    } else {
      const rival = cfg?.orden.find((id) => id !== yoId);
      if (rival) items.push({ label: `Dar carta a ${rival}`, onClick: () => setModal({ t: "dar", idx }) });
    }
    items.push({
      label: "Apilar esta carta encima/debajo de otra…",
      onClick: () => {
        setApilarSel({ origen: "mano", idx });
        setSel(null);
        notificar("Ahora haz click en la carta del campo donde quieres apilarla (o usa su menú «Encima/Debajo»).");
      },
    });
    items.push({ sep: true, label: "", onClick: () => {} });
    items.push({ label: "Enviar al cementerio", onClick: () => mover({ desde: "mano", idx }, "cementerio") });
    items.push({ label: "Desterrar", onClick: () => mover({ desde: "mano", idx }, "destierro") });
    items.push({ label: "Guardar en el deck (se baraja)", onClick: () => mover({ desde: "mano", idx }, "deck") });
    items.push({ label: "Guardar en el extra deck", onClick: () => mover({ desde: "mano", idx }, "extra") });
    return items;
  }

  /* ---------------- derivados ---------------- */
  const rivales = useMemo(
    () => (partida ? partida.orden.filter((id) => id !== yoId && !esCompanero(id)) : []),
    [partida, yoId] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const companeroId = useMemo(
    () => (partida && cfg?.modo === "2v2" ? partida.orden.find((id) => id !== yoId && esCompanero(id)) : undefined),
    [partida] // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (!cfg) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="font-display text-4xl font-black italic text-tinta">¡SIN SALA!</p>
        <p className="font-ui uppercase tracking-widest text-paper/70">Vuelve al menú y crea o únete a una sala</p>
        <Btn onClick={salir}>Volver al menú</Btn>
      </div>
    );
  }

  if (!partida || !yo) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="font-display text-4xl font-black italic text-gold">Preparando la mesa…</p>
        <p className="max-w-md font-ui uppercase tracking-widest text-paper/70">
          Cargando el catálogo de cartas desde Google Sheets (o desde la caché local).
        </p>
        <Btn onClick={salir}>Volver al menú</Btn>
      </div>
    );
  }

  if (yo.deck.length === 0 && yo.campo.length === 0 && yo.mano.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="font-display text-4xl font-black italic text-tinta">¡NECESITAS UN MAZO!</p>
        <p className="max-w-md font-ui uppercase tracking-widest text-paper/70">
          No hay mazo activo o está vacío. Crea uno en el constructor y selecciónalo para jugar.
        </p>
        <Btn onClick={salir}>Volver al menú</Btn>
      </div>
    );
  }

  const turnoActual = partida.orden[partida.turno];
  const faseTexto =
    partida.orden[partida.turno] === yoId
      ? yo.fase === 1
        ? "Fase 1 — Invocación"
        : "Fase 2 — Activación"
      : `Turno de ${turnoActual}`;

  const lpDe = (j: Jugador) =>
    partida.modo === "2v2" ? partida.teamLP[j.equipo as 1 | 2] : j.lp;

  const duenoFicha = (uid: string) =>
    partida ? Object.values(partida.jugadores).find((j) => todasFichas(j).some((x) => x.uid === uid))?.id : undefined;

  const handlers: Handlers = {
    onZonaClick: (z, slot) => {
      if (!yo) return;
      if (apilarSel) {
        notificar("Para apilar, haz click sobre una carta del campo, no en una casilla vacía.");
        return;
      }
      if (z === "CE") return setModal({ t: "ce" });
      if (z === "DC") return setModal({ t: "dc" });
      if (z === "DK") return sel !== null ? setCtx({ x: window.innerWidth / 2, y: window.innerHeight / 2, items: menuDeck(sel) }) : robar();
      if (z === "ED") return setModal({ t: "ed" });
      if (moverFicha) {
        moverFichaCampo(moverFicha, z, slot);
        return;
      }
      if (sel !== null) return intentarColocar(sel, z, slot);
      const n = yo.campo.filter((f) => f.zona === z).length;
      notificar(ZONAS[z] + ": " + n + " carta(s). Arrastra una carta de tu mano aqui para colocarla, o usa \"Mover a otra casilla\" desde el menu de una carta.");
    },
    onZonaContext: (z, slot, e, ownerId) => {
      e.preventDefault?.();
      setCtx({ x: e.clientX, y: e.clientY, items: menuZona(z, slot, ownerId || yoId) });
    },
    onFichaContext: (f, e, ownerId) => {
      e.preventDefault?.();
      const owner = ownerId || yoId;
      setCtx({ x: e.clientX, y: e.clientY, items: moverFicha && owner === yoId ? menuZona(f.zona, f.slot ?? 0, owner) : menuFicha(f, owner) });
    },
    onFichaClick: (f) => {
      const ownerId = duenoFicha(f.uid);
      if (apilarSel) {
        if (ownerId !== yoId) { notificar("Solo puedes apilar en tus propias cartas."); return; }
        setModal({ t: "apilarConfirm", origen: apilarSel, objetivoUid: f.uid });
        return;
      }
      if (moverFicha) {
        moverFichaCampo(moverFicha, f.zona, f.slot ?? 0);
        return;
      }
      if (!puedeVerFicha(f)) {
        notificar(f.tapada ? "Casilla tapada: solo su dueño puede ver el contenido." : "Carta boca abajo del rival: no puedes ver su información.");
        return;
      }
      if (f.apiladas?.length) {
        setModal({ t: "pila", f, ownerId });
        return;
      }
      setModal({ t: "info", f });
    },
    onDrop: (z, slot, e) => soltar(z, slot, e.dataTransfer.getData("text/plain")),
    onFichaDrop: (f, e) => {
      e.preventDefault();
      e.stopPropagation();
      const d = e.dataTransfer.getData("text/plain");
      if (!d) return;
      if (duenoFicha(f.uid) !== yoId) { notificar("Solo puedes apilar sobre tus propias cartas."); return; }
      if (moverFicha && d.startsWith("f:")) {
        moverFichaCampo(d.slice(2), f.zona, f.slot ?? 0);
        return;
      }
      if (d.startsWith("i:")) apilarCarta({ origen: "mano", idx: parseInt(d.slice(2), 10) }, f.uid, "encima");
      else if (d.startsWith("f:")) apilarCarta({ origen: "campo", uid: d.slice(2) }, f.uid, "encima");
    },
    seleccion: sel !== null ? { origen: "mano", idx: sel }
      : apilarSel ? { origen: apilarSel.origen === "campo" ? "campo" : "mano", idx: apilarSel.origen === "campo" ? undefined : apilarSel.idx, uid: apilarSel.origen === "campo" ? apilarSel.uid : undefined }
        : null,
  };
  (handlers as any).yoId = yoId;

  const logPanel = (
    <div className="flex h-full min-h-[300px] flex-col border-2 border-ink3 bg-ink2">
      <div className="flex items-center justify-between border-b-2 border-ink3 bg-ink px-3 py-2">
        <Rotulo className="text-gold">Registro de partida</Rotulo>
        <div className="flex gap-2">
          <button
            onClick={() => setOcultas(log.length)}
            className="font-ui text-[10px] uppercase tracking-widest text-paper/60 hover:text-gold"
          >
            Limpiar vista
          </button>
          <button
            onClick={() => descargarLog(log)}
            className="font-ui text-[10px] uppercase tracking-widest text-paper/60 hover:text-gold"
          >
            Descargar .txt
          </button>
        </div>
      </div>
      <div
        className="flex-1 space-y-1.5 overflow-y-auto p-3"
        ref={(el) => {
          if (el && ocultas < log.length) el.scrollTop = el.scrollHeight;
        }}
      >
        {log.slice(ocultas).map((e, i) => (
          <p
            key={`${e.hora}-${i}`}
            className={`entra-log border-l-2 pl-2 text-[13px] leading-snug ${
              e.rel === "yo"
                ? "border-paper/60 text-paper"
                : e.rel === "compañero"
                  ? "border-hielo text-hielo"
                  : e.rel === "rival"
                    ? "border-tinta text-tinta"
                    : "border-gold text-gold"
            }`}
          >
            <span className="tabnum opacity-60">[{e.hora}]</span> <b className="font-ui uppercase">{e.jugador}</b>{" "}
            {e.texto.replace(/^\[[^\]]+\]\s*/, "")}
          </p>
        ))}
        {log.length === 0 && (
          <p className="font-ui text-xs uppercase tracking-widest text-paper/40">
            Todavía no pasó nada. Juega.
          </p>
        )}
      </div>
    </div>
  );

  const barraSuperior = (
    <div className="mb-3 flex flex-wrap items-center gap-3 border-2 border-ink3 bg-ink px-3 py-2">
      <span className="bg-gold px-2 py-1 font-ui text-[11px] font-bold uppercase tracking-widest text-ink">
        {partida.modo}
      </span>
      <span className="font-ui text-[11px] uppercase tracking-widest text-paper/50">
        {esLocal ? "Mesa local" : "Sala"}
      </span>
      <span className="font-ui text-sm uppercase tracking-[0.2em] text-gold">
        {esLocal ? "2 tableros · 1 operador" : cfg.codigo}
      </span>
      <span
        className={`border px-2 py-1 font-ui text-[11px] uppercase tracking-widest ${
          esMiTurno ? "border-gold text-gold" : "border-ink3 text-paper/60"
        }`}
      >
        {faseTexto}
      </span>

      <span className="font-ui text-[10px] uppercase tracking-widest text-paper/40">
        {esLocal
          ? `modo local · turno ${yoId}`
          : netEstado().mode === "p2p"
            ? "P2P nostr"
            : netEstado().mode === "local"
              ? "local (pestañas)"
              : "sin red"}
        {partida.modo === "2v2" ? ` · Equipo ${yo.equipo}` : ""}
      </span>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        {esMiTurno && (
          <>
            {yo.fase === 1 ? (
              <Btn onClick={pasarFase}>Pasar a Fase de Activación</Btn>
            ) : (
              <Btn onClick={terminarTurno}>Terminar turno</Btn>
            )}
          </>
        )}
        <Btn variante="ghost" onClick={() => setLogMovil(true)} className="xl:hidden">
          Registro
        </Btn>
        <Btn variante="ghost" onClick={() => setVerReglas(true)}>
          Reglas
        </Btn>
        <Btn
          variante="violet"
          onClick={() => {
            const usadas = new Set<string>();
            (esLocal ? Object.values(partida.jugadores) : [yo]).forEach((j) => {
              j.mano.forEach((c) => usadas.add(nombre(c)));
              j.campo.forEach((f) => usadas.add(nombre(f.card)));
              j.deck.forEach((c) => usadas.add(nombre(c)));
            });
            setUsadas([...usadas]);
            salirDeSala();
            limpiarSala();
            ir("#/feedback");
          }}
        >
          Terminar partida
        </Btn>
        <Btn
          variante="ghost"
          onClick={() => {
            salirDeSala();
            limpiarSala();
            salir();
          }}
        >
          Salir
        </Btn>
      </div>
    </div>
  );

  const equipoLP =
    partida.modo === "2v2" ? (
      <div className="mb-3 flex flex-wrap gap-3">
        <div className="flex items-center gap-3 border-2 border-hielo bg-hielo/10 px-4 py-2">
          <span className="font-ui text-[11px] uppercase tracking-widest text-hielo">Equipo 1</span>
          <span key={`e1-${lpGolpe}`} className="font-display text-4xl font-black tabnum text-hielo golpe">
            {partida.teamLP[1]}
          </span>
        </div>
        <div className="flex items-center gap-3 border-2 border-tinta bg-tinta/10 px-4 py-2">
          <span className="font-ui text-[11px] uppercase tracking-widest text-tinta">Equipo 2</span>
          <span key={`e2-${lpGolpe}`} className="font-display text-4xl font-black tabnum text-tinta golpe">
            {partida.teamLP[2]}
          </span>
        </div>
        <Btn variante="ghost" onClick={() => setModal({ t: "lp" })}>
          Modificar LP del equipo
        </Btn>
      </div>
    ) : null;

  const manos = (
    <div className="mt-3 space-y-2">
      {partida.modo === "2v2" && companeroId && partida.jugadores[companeroId] && (
        <div className="flex items-center gap-2 overflow-x-auto border-2 border-ink3 bg-ink px-3 py-2">
          <span className="shrink-0 font-ui text-[11px] uppercase tracking-widest text-hielo">
            Mano de tu compañero
          </span>
          {partida.jugadores[companeroId].mano.map((c, i) => (
            <CardTile key={i} card={c} className="h-16 w-12 shrink-0" compacta />
          ))}
          {partida.jugadores[companeroId].mano.length === 0 && (
            <span className="font-ui text-[11px] uppercase tracking-widest text-paper/40">vacía</span>
          )}
        </div>
      )}
      <div className="flex items-center gap-3 border-2 border-ink3 bg-ink px-3 py-2">
        <div className="shrink-0">
          <Rotulo className="text-gold">
            {esLocal ? `Mano de ${yoId} · ${yo.nombre} (${yo.mano.length})` : `Tu mano (${yo.mano.length})`}
          </Rotulo>
          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={() => setModal({ t: "lp" })}
              className="font-display text-2xl font-black tabnum text-gold golpe"
              title="Modificar LP"
              key={lpGolpe}
            >
              {lpDe(yo)}
            </button>
            <span className="font-ui text-[10px] uppercase tracking-widest text-paper/40">LP</span>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <Mano
            mano={yo.mano}
            seleccion={sel}
            onSeleccionar={(i) => setSel(sel === i ? null : i)}
            onContext={(i, e) => {
              e.preventDefault?.();
              setCtx({ x: e.clientX, y: e.clientY, items: menuMano(i) });
            }}
            onDragStart={(i, e) => e.dataTransfer.setData("text/plain", `i:${i}`)}
          />
        </div>
      </div>
      {sel !== null && (
        <p className="text-center font-ui text-[11px] uppercase tracking-widest text-gold">
          Carta seleccionada — elige una zona del campo o arrastra. Click en la carta para deseleccionar.
        </p>
      )}
    </div>
  );

  const tableros =
    partida.modo === "1v1" ? (
      <div className="space-y-3">
        {rivales[0] && (
          <TableroJugador
            j={partida.jugadores[rivales[0]]}
            lado="arriba"
            h={handlers}
            esTurno={turnoActual === rivales[0]}
            lpTexto={String(lpDe(partida.jugadores[rivales[0]]))}
            equipo={partida.jugadores[rivales[0]].equipo}
          />
        )}
        <div className="flex items-center gap-3">
          <Btn
            variante="ghost"
            onClick={() => setModal({ t: "lp" })}
            title="Modificar tus LP"
          >
            LP {lpDe(yo)} · modificar
          </Btn>
          <span className="font-ui text-[11px] uppercase tracking-widest text-paper/40">
            {sinRobo ? "Turno 1: no robas ni atacas" : "Todo es manual: el daño lo calculas tú"}
          </span>
        </div>
        <TableroJugador
          j={yo}
          lado="abajo"
          h={handlers}
          esTurno={esMiTurno}
          lpTexto={String(lpDe(yo))}
          equipo={yo.equipo}
        />
      </div>
    ) : (
      <div className="grid gap-3 lg:grid-cols-2">
        {rivales.slice(0, 2).map((id) => (
          <TableroJugador
            key={id}
            j={partida.jugadores[id]}
            lado="arriba"
            compacto
            h={handlers}
            esTurno={turnoActual === id}
            lpTexto={String(lpDe(partida.jugadores[id]))}
            equipo={partida.jugadores[id].equipo}
          />
        ))}
        <TableroJugador
          j={yo}
          lado="abajo"
          compacto
          h={handlers}
          esTurno={esMiTurno}
          lpTexto={String(lpDe(yo))}
          equipo={yo.equipo}
        />
        {companeroId && partida.jugadores[companeroId] && (
          <TableroJugador
            j={partida.jugadores[companeroId]}
            lado="abajo"
            compacto
            h={handlers}
            esTurno={turnoActual === companeroId}
            lpTexto={String(lpDe(partida.jugadores[companeroId]))}
            equipo={partida.jugadores[companeroId].equipo}
          />
        )}
      </div>
    );

  const propsModal = {
    partida,
    yo,
    yoId,
    esCompanero,
    onCerrar: () => {
      if (!infoCard) setModal(null);
    },
    onBuscar: buscarCarta,
    onColocar: colocar,
    onRegresar: regresarDelCementerio,
    onInvocar: invocarDeExtra,
    onDar: darCarta,
    onStats: modificarStat,
    onLP: modificarLP,
    onAtaque: declararAtaque,
    onInfo: (c: Card) => setInfoCard(c),
    onVerCompleta: (c: Card) => setCartaCompleta(c),
    onVerDeck: verCartaDeck,
    onApilar: apilarCarta,
    onMoverPila: moverDesdePila,
    onVoltearPila: voltearEnPila,
    onCancelarApilar: () => setApilarSel(null),
    onAbrirApilar: (uid: string) => setModal({ t: "apilarElegir", objetivoUid: uid }),
    onElegirApilar: (o: any) => {
      setApilarSel(o);
      setSel(null);
      setMoverFicha(null);
      notificar("Ahora haz click en la carta del campo donde quieres apilarla (o usa «Encima/Debajo» en su menú).");
    },
    esLocal,
    catalogo: cards,
  };

  return (
    <div className="min-h-screen pb-6">
      {barraSuperior}
      {equipoLP}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 overflow-x-auto pb-2">
          {tableros}
          {manos}
        </div>
        <aside className="hidden xl:block">{logPanel}</aside>
      </div>

      {/* registro móvil */}
      {logMovil && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/70" onClick={() => setLogMovil(false)}>
          <div className="h-full w-full max-w-md p-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex h-full flex-col gap-2">
              <Btn variante="ghost" onClick={() => setLogMovil(false)}>
                Cerrar registro
              </Btn>
              <div className="min-h-0 flex-1">{logPanel}</div>
            </div>
          </div>
        </div>
      )}

      {ctx && <ContextMenu x={ctx.x} y={ctx.y} items={ctx.items} onClose={() => setCtx(null)} />}
      {toast && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6 halftone">
          <div className="panel-gold panel max-w-lg p-6 text-center corta">
            <p className="font-display text-3xl font-black italic text-gold">{toast.texto}</p>
            {toast.card && (
              <div className="mx-auto mt-4 w-40">
                <CardTile card={toast.card} className="aspect-[3/4]" />
              </div>
            )}
          </div>
        </div>
      )}
      {aviso && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 border-2 border-tinta bg-tinta px-5 py-3 font-ui uppercase tracking-wider text-paper shadow-[6px_6px_0_#000] corta">
          {aviso}
        </div>
      )}

      {verReglas && <ReglasModal onClose={() => setVerReglas(false)} />}

      {modal && (modal.t === "permisoRobo" || modal.t === "permisoRoboLocal") && (
        <Modal titulo={modal.t === "permisoRobo" ? "Solicitud de robo" : "Confirmar robo"} onClose={() => { if (modal.t === "permisoRobo") emit({ tipo: "respRobo", de: yoId, nombre: cfg?.nombre || yoId, ok: false, para: modal.de, pid: String(Math.random()) }); setModal(null); }}>
          <div className="space-y-3">
            <p className="font-ui text-sm uppercase tracking-wider text-paper/80">
              {modal.t === "permisoRobo" ? (<><b className="text-gold">{modal.nombre}</b> quiere robar una carta.</>) : "Modo controlado: confirma que el otro jugador permite robar."}
            </p>
            <div className="flex gap-2">
              <Btn onClick={() => { if (modal.t === "permisoRobo") emit({ tipo: "respRobo", de: yoId, nombre: cfg?.nombre || yoId, ok: true, para: modal.de, pid: String(Math.random()) }); setModal(null); if (modal.t === "permisoRoboLocal") ejecutarRobo(); }}>Permitir{modal.t === "permisoRoboLocal" ? " y robar" : ""}</Btn>
              <Btn variante="ghost" onClick={() => { if (modal.t === "permisoRobo") emit({ tipo: "respRobo", de: yoId, nombre: cfg?.nombre || yoId, ok: false, para: modal.de, pid: String(Math.random()) }); setModal(null); }}>{modal.t === "permisoRoboLocal" ? "Cancelar" : "Rechazar"}</Btn>
            </div>
          </div>
        </Modal>
      )}

      {modal && !(modal.t === "permisoRobo" || modal.t === "permisoRoboLocal") && (
        <Modal
          titulo={modalTitulo(modal)}
          onClose={() => {
            if (!infoCard) setModal(null);
          }}
          ancho="max-w-3xl"
        >
          <ContenidoModal
            key={`${modal.t}-${modal.uid || modal.idx || ""}`}
            modal={modal}
            {...propsModal}
          />
        </Modal>
      )}
      {infoCard && (
        <Modal titulo="Información de la carta" onClose={() => setInfoCard(null)} ancho="max-w-3xl">
          <ContenidoModal
            key={`info-${nombre(infoCard)}`}
            modal={{ t: "info", card: infoCard }}
            {...propsModal}
            onCerrar={() => setInfoCard(null)}
          />
        </Modal>
      )}
      {cartaCompleta && <CardViewer card={cartaCompleta} onClose={() => setCartaCompleta(null)} />}
    </div>
  );
}

function modalTitulo(m: any): string {
  const t: Record<string, string> = {
    ce: "Cementerio",
    dc: "Destierro",
    ed: "Extra Deck",
    buscar: "Buscar carta en tu deck",
    colocar: "Colocar carta",
    info: "Información de la carta",
    pendulo: "Efecto Péndulo",
    ataque: "Declarar ataque",
    stat: "Modificar estadística",
    lp: "Modificar puntos de vida",
    dar: "Dar carta a otro jugador",
    pila: "Pila de cartas",
    apilarConfirm: "Apilar carta",
    apilarElegir: "Poner cartas en la pila",
  };
  return t[m.t] || "Acción";
}

function ContenidoModal({
  modal,
  partida,
  yo,
  yoId,
  esCompanero,
  onCerrar,
  onBuscar,
  onColocar,
  onRegresar,
  onInvocar,
  onDar,
  onStats,
  onLP,
  onAtaque,
  onInfo,
  onVerCompleta,
  onVerDeck,
  onApilar,
  onMoverPila,
  onVoltearPila,
  onCancelarApilar,
  onAbrirApilar,
  onElegirApilar,
  esLocal,
  catalogo,
}: any) {
  const [valor, setValor] = useState<string>("");
  const [destino, setDestino] = useState<string>("");

  if (modal.t === "colocar") {
    const c: Card = yo.mano[modal.idx];
    if (!c) return <p className="font-ui uppercase tracking-widest text-paper/60">La carta ya no está en tu mano.</p>;
    const esMon = esMonstruo(c);
    return (
      <div className="space-y-4">
        <div className="flex gap-4">
          <div className="w-32 shrink-0">
            <CardTile card={c} className="aspect-[3/4]" />
          </div>
          <div>
            <p className="font-display text-2xl font-black italic text-gold">{nombre(c)}</p>
            <p className="font-ui text-sm uppercase tracking-wider text-paper/60">
              {c.Tipo} {c.Subtipo ? `· ${c.Subtipo}` : ""} → {(ZONAS as Record<string, string>)[modal.zona]}
            </p>
            <p className="mt-1 font-ui text-[11px] uppercase tracking-wider text-gold">
              {esPendulo(c)
                ? `Péndulo: Sí · escala ${escala(c) ?? "—"} · puede ir en Zona Péndulo`
                : "Péndulo: No"}
            </p>
            <p className="mt-2 text-sm text-paper/70">{efecto(c).slice(0, 240)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {modal.zona === "Pe" ? (
            <>
              <Btn onClick={() => onColocar(modal.idx, modal.zona, "ATK", true, modal.slot)}>Colocar boca arriba</Btn>
              <Btn variante="violet" onClick={() => onColocar(modal.idx, modal.zona, "ATK", false, modal.slot)}>
                Colocar boca abajo
              </Btn>
            </>
          ) : esMon ? (
            <>
              <Btn onClick={() => onColocar(modal.idx, modal.zona, "ATK", true, modal.slot)}>Colocar en ATK (vertical)</Btn>
              <Btn variante="violet" onClick={() => onColocar(modal.idx, modal.zona, "DEF", false, modal.slot)}>
                Colocar en DEF (boca abajo)
              </Btn>
            </>
          ) : (
            <>
              <Btn onClick={() => onColocar(modal.idx, modal.zona, "ATK", true, modal.slot)}>Boca arriba</Btn>
              <Btn variante="violet" onClick={() => onColocar(modal.idx, modal.zona, "ATK", false, modal.slot)}>
                Boca abajo
              </Btn>
            </>
          )}
          <Btn variante="ghost" onClick={onCerrar}>
            Cancelar
          </Btn>
        </div>
      </div>
    );
  }

  if (modal.t === "pendulo") {
    const f: Ficha = modal.f;
    const card = f.card;
    return (
      <div className="space-y-4">
        <div className="flex gap-4">
          <div className="w-32 shrink-0">
            <CardTile card={card} className="aspect-[3/4]" />
          </div>
          <div>
            <p className="font-display text-2xl font-black italic text-gold">{nombre(card)}</p>
            <p className="mt-1 font-ui text-sm uppercase tracking-wider text-gold">
              Péndulo · escala {escala(card) ?? "—"} · Zona Péndulo
            </p>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-paper/90">
              {efectoPendulo(card) || "Sin texto de efecto péndulo en la hoja de cálculo."}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Btn onClick={onCerrar}>Cerrar</Btn>
        </div>
      </div>
    );
  }

  if (modal.t === "pila") {
    const ownerId = modal.ownerId || yoId;
    const dueno = partida.jugadores[ownerId];
    const current: Ficha | undefined = dueno?.campo.find((x: Ficha) => x.uid === modal.f?.uid) || modal.f;
    if (!current) return <p className="font-ui uppercase tracking-widest text-paper/60">La pila ya no está en el campo.</p>;
    const esDuenio = ownerId === yoId;
    const apiladas: Ficha[] = current.apiladas || [];
    const puedeVer = (m: Ficha) => esLocal || esDuenio || (!!m.cara && !m.tapada);
    return (
      <div className="space-y-4">
        <p className="font-ui text-xs uppercase tracking-wider text-gold">
          {dueno?.nombre || ownerId} · {current.zona} · {apiladas.length} carta(s) debajo
        </p>
        <div className="flex items-center gap-3 border-2 border-gold bg-gold/5 p-3">
          <div className="w-20 shrink-0">
            <CardTile card={current.card} onClick={() => onVerCompleta(current.card)} className="aspect-[3/4] cursor-pointer" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-2xl font-black italic text-gold">{nombre(current.card)}</p>
            <p className="font-ui text-[11px] uppercase tracking-wider text-paper/60">
              Carta superior · {current.pos} · {current.cara ? "boca arriba" : "boca abajo"}
            </p>
            {esDuenio && (
              <div className="mt-2 flex flex-wrap gap-2">
                <Btn variante="violet" onClick={() => onAbrirApilar(current.uid)}>
                  Poner cartas en esta pila…
                </Btn>
                <Btn variante="ghost" onClick={() => onInfo(current.card)}>Ver info</Btn>
              </div>
            )}
          </div>
        </div>
        <Rotulo className="text-gold">Cartas debajo (de arriba hacia abajo)</Rotulo>
        {apiladas.length === 0 ? (
          <p className="py-4 text-center font-ui text-xs uppercase tracking-widest text-paper/50">No hay cartas debajo.</p>
        ) : (
          <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
            {[...apiladas].reverse().map((m) => {
              const visible = puedeVer(m);
              return (
                <div key={m.uid} className="flex flex-wrap items-center gap-3 border border-ink3 bg-ink p-2">
                  {visible ? (
                    <CardTile card={m.card} onClick={() => onVerCompleta(m.card)} className="h-14 w-10 shrink-0 cursor-pointer" compacta />
                  ) : (
                    <div className="card-back h-14 w-10 shrink-0 border border-ink3" title="Carta oculta" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-ui text-sm font-bold uppercase tracking-wider text-gold">
                      {visible ? nombre(m.card) : "Carta oculta"}
                    </p>
                    <p className="font-ui text-[10px] uppercase tracking-wider text-paper/50">
                      {m.pos} · {m.cara ? "boca arriba" : "boca abajo"}{m.tapada ? " · tapada" : ""}
                    </p>
                    {esDuenio && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        <button onClick={() => onMoverPila(current.uid, m.uid, "cementerio")} className="border border-ink3 px-1.5 py-0.5 font-ui text-[10px] uppercase text-paper/80 hover:border-gold hover:text-gold">→ Cementerio</button>
                        <button onClick={() => onMoverPila(current.uid, m.uid, "mano")} className="border border-ink3 px-1.5 py-0.5 font-ui text-[10px] uppercase text-paper/80 hover:border-gold hover:text-gold">→ Mano</button>
                        <button onClick={() => onMoverPila(current.uid, m.uid, "destierro")} className="border border-ink3 px-1.5 py-0.5 font-ui text-[10px] uppercase text-paper/80 hover:border-gold hover:text-gold">→ Destierro</button>
                        <button onClick={() => onMoverPila(current.uid, m.uid, "campo")} className="border border-gold px-1.5 py-0.5 font-ui text-[10px] uppercase text-gold hover:bg-gold hover:text-ink">→ Campo</button>
                        <button onClick={() => onMoverPila(current.uid, m.uid, "deck")} className="border border-ink3 px-1.5 py-0.5 font-ui text-[10px] uppercase text-paper/80 hover:border-gold hover:text-gold">→ Deck</button>
                        <button onClick={() => onMoverPila(current.uid, m.uid, "extra")} className="border border-ink3 px-1.5 py-0.5 font-ui text-[10px] uppercase text-paper/80 hover:border-gold hover:text-gold">→ Extra</button>
                        <button onClick={() => onVoltearPila(current.uid, m.uid)} className="border border-ink3 px-1.5 py-0.5 font-ui text-[10px] uppercase text-paper/80 hover:border-gold hover:text-gold">{m.cara ? "Voltear" : "Mostrar"}</button>
                        {visible && <button onClick={() => onInfo(m.card)} className="border border-ink3 px-1.5 py-0.5 font-ui text-[10px] uppercase text-paper/80 hover:border-gold hover:text-gold">Ver info</button>}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {esDuenio && (
          <p className="font-ui text-[11px] uppercase tracking-wider text-paper/50">
            Todo se hace a mano: arrastra una carta de tu mano o del campo sobre esta carta para ponerla encima, o elige «Poner cartas en esta pila…».
          </p>
        )}
      </div>
    );
  }

  if (modal.t === "apilarConfirm") {
    const origen = modal.origen;
    const objetivo = yo.campo.find((x: Ficha) => x.uid === modal.objetivoUid);
    const c: Card | undefined = origen.origen === "mano" ? yo.mano[origen.idx]
      : origen.origen === "extra" ? yo.extra[origen.idx]
        : yo.campo.flatMap((x: Ficha) => [x, ...(x.apiladas || [])]).find((x: Ficha) => x.uid === origen.uid)?.card;
    if (!objetivo || !c) return <p className="font-ui uppercase tracking-widest text-paper/60">Las cartas ya no están disponibles.</p>;
    return (
      <div className="space-y-4">
        <p className="font-ui text-sm uppercase tracking-wider text-paper/70">
          ¿Cómo quieres apilar <b className="text-gold">{nombre(c)}</b> con <b className="text-gold">{nombre(objetivo.card)}</b>?
        </p>
        <div className="flex items-center justify-center gap-4">
          <div className="w-28 text-center">
            <CardTile card={c} className="aspect-[3/4]" />
            <p className="mt-1 font-ui text-[10px] uppercase tracking-wider text-paper/60">Carta elegida</p>
          </div>
          <span className="font-display text-3xl font-black italic text-gold">+</span>
          <div className="w-28 text-center">
            <CardTile card={objetivo.card} className="aspect-[3/4]" />
            <p className="mt-1 font-ui text-[10px] uppercase tracking-wider text-paper/60">En el campo</p>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Btn onClick={() => onApilar(origen, objetivo.uid, "encima")}>
            Poner ENCIMA de {nombre(objetivo.card)}
          </Btn>
          <Btn variante="violet" onClick={() => onApilar(origen, objetivo.uid, "debajo")}>
            Poner DEBAJO de {nombre(objetivo.card)}
          </Btn>
        </div>
        <p className="font-ui text-[11px] uppercase tracking-wider text-paper/50">
          «Encima» deja la carta elegida arriba y la del campo como material debajo (ideal para invocar un Xyz sobre sus tributos). «Debajo» agrega la carta elegida como material de la pila.
        </p>
        <Btn variante="ghost" onClick={() => { onCancelarApilar(); onCerrar(); }}>Cancelar</Btn>
      </div>
    );
  }

  if (modal.t === "apilarElegir") {
    const objetivo = yo.campo.find((x: Ficha) => x.uid === modal.objetivoUid);
    if (!objetivo) return <p className="font-ui uppercase tracking-widest text-paper/60">La pila ya no está en el campo.</p>;
    const filas: { key: string; card: Card; origen: any }[] = [
      ...yo.mano.map((c: Card, i: number) => ({ key: `m${i}`, card: c, origen: { origen: "mano", idx: i } })),
      ...yo.campo.flatMap((x: Ficha) => [x, ...(x.apiladas || [])])
        .filter((x: Ficha) => x.uid !== objetivo.uid)
        .map((x: Ficha) => ({ key: x.uid, card: x.card, origen: { origen: "campo", uid: x.uid } })),
    ];
    return (
      <div className="space-y-3">
        <p className="font-ui text-sm uppercase tracking-wider text-paper/70">
          Elige una carta para poner <b className="text-gold">encima</b> o <b className="text-gold">debajo</b> de{" "}
          <b className="text-gold">{nombre(objetivo.card)}</b>.
        </p>
        {filas.length === 0 ? (
          <p className="py-6 text-center font-ui text-xs uppercase tracking-widest text-paper/50">No hay cartas disponibles.</p>
        ) : (
          <div className="max-h-[50vh] space-y-1.5 overflow-y-auto pr-1">
            {filas.map((f) => (
              <div key={f.key} className="flex flex-wrap items-center gap-2 border border-ink3 bg-ink p-1.5">
                <CardTile card={f.card} className="h-12 w-9 shrink-0" compacta />
                <span className="min-w-0 flex-1 truncate font-ui text-xs font-bold uppercase tracking-wider text-paper">
                  {nombre(f.card)}
                </span>
                <button
                  onClick={() => onApilar(f.origen, objetivo.uid, "encima")}
                  className="border border-gold px-2 py-1 font-ui text-[10px] uppercase text-gold hover:bg-gold hover:text-ink"
                >
                  Encima
                </button>
                <button
                  onClick={() => onApilar(f.origen, objetivo.uid, "debajo")}
                  className="border border-violetdk bg-violetdk/20 px-2 py-1 font-ui text-[10px] uppercase text-paper hover:bg-violetdk hover:text-paper"
                >
                  Debajo
                </button>
              </div>
            ))}
          </div>
        )}
        <Btn variante="ghost" onClick={onCerrar}>Cancelar</Btn>
      </div>
    );
  }

  if (modal.t === "info") {
    const f: Ficha | null = modal.f || null;
    const card = f?.card || modal.card;
    if (!card) return null;
    return (
      <div className="flex flex-col gap-4 md:flex-row">
        <div className="w-40 shrink-0">
          <CardTile card={card} onClick={() => onVerCompleta(card)} className="aspect-[3/4] cursor-pointer" />
          <Btn variante="violet" className="mt-2 w-full" onClick={() => onVerCompleta(card)}>
            Ver carta completa
          </Btn>
          <p className="mt-2 text-center font-ui text-[11px] uppercase tracking-widest text-paper/50">
            {f ? `${f.zona} · ${f.pos} · ${f.cara ? "boca arriba" : "boca abajo"}` : (card.cardType === "monster" ? "Monstruo" : "Hechizo/Trampa")}
          </p>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-3xl font-black italic text-gold">{nombre(card)}</h3>
          <p className="font-ui text-sm uppercase tracking-wider text-paper/60">
            {card.Tipo} {card.Subtipo ? `· ${card.Subtipo}` : ""} {card.Parte ? `· Parte ${card.Parte}` : ""}
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 border-y border-ink3 py-2 font-ui uppercase tabnum">
            <span className="text-paper/50">ATQ <b className="ml-1 text-gold">{(f?.atk ?? (card.ATQ || "-"))}</b></span>
            <span className="text-paper/50">DEF <b className="ml-1 text-gold">{(f?.def ?? (card.DEF || "-"))}</b></span>
            <span className="text-paper/50">Nivel <b className="ml-1 text-gold">{card["Nivel-Rango-Link"] || "-"}</b></span>
          </div>
          <p className="mt-2 font-ui text-[11px] uppercase tracking-wider text-gold">
            Péndulo: <b>{esPendulo(card) ? "Sí" : "No"}</b>
            {esPendulo(card) && <> · escala <b>{escala(card) ?? "—"}</b></>}
          </p>
          {esPendulo(card) && efectoPendulo(card) && (
            <div className="mt-3 border-2 border-gold bg-gold/5 p-3">
              <Rotulo className="text-gold">Efecto Péndulo</Rotulo>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-paper/90">
                {efectoPendulo(card)}
              </p>
            </div>
          )}
          <p className="mt-3 max-h-56 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-paper/90">
            {efecto(card) || "Sin texto de efecto."}
          </p>
        </div>
      </div>
    );
  }
  if (modal.t === "ce" || modal.t === "dc" || modal.t === "ed" || modal.t === "buscar") {
    const enDeck = modal.t === "buscar";
    const lista: Card[] = enDeck
      ? yo.deck
      : modal.t === "ce"
        ? yo.cementerio
        : modal.t === "dc"
          ? yo.destierro
          : yo.extra;
    const titulo = enDeck
      ? `Tu deck — ${lista.length} cartas`
      : modal.t === "ce"
        ? `Cementerio — ${lista.length} cartas`
        : modal.t === "dc"
          ? `Destierro — ${lista.length} cartas`
          : `Extra Deck — ${lista.length} cartas`;
    return (
      <div>
        <p className="mb-3 font-ui text-xs uppercase tracking-widest text-gold">{titulo}</p>
        {lista.length === 0 ? (
          <p className="py-10 text-center font-ui uppercase tracking-widest text-paper/50">Vacío</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {lista.map((c, i) => (
              <div key={`${nombre(c)}-${i}`} className="space-y-1">
                <CardTile
                  card={c}
                  className="aspect-[3/4] cursor-pointer"
                  onClick={enDeck ? () => onVerDeck(c) : () => onInfo(c)}
                />
                {modal.t === "ce" && (
                  <div className="flex flex-wrap gap-1">
                    <button
                      onClick={() => onRegresar(i, "mano")}
                      className="border border-ink3 px-1 font-ui text-[10px] uppercase text-paper/80 hover:border-gold hover:text-gold"
                    >
                      → mano
                    </button>
                    <button
                      onClick={() => onRegresar(i, "Mo")}
                      className="border border-ink3 px-1 font-ui text-[10px] uppercase text-paper/80 hover:border-gold hover:text-gold"
                    >
                      → Mo
                    </button>
                    <button
                      onClick={() => onRegresar(i, "Me")}
                      className="border border-ink3 px-1 font-ui text-[10px] uppercase text-paper/80 hover:border-gold hover:text-gold"
                    >
                      → Me
                    </button>
                  </div>
                )}
                {enDeck && (
                  <button
                    onClick={() => onBuscar(c)}
                    className="w-full border border-gold px-1 font-ui text-[10px] uppercase text-gold hover:bg-gold hover:text-ink"
                  >
                    Sacar a la mano
                  </button>
                )}
                {modal.t === "ed" && (
                  <div className="flex flex-wrap gap-1">
                    <button
                      onClick={() => onInfo(c)}
                      className="border border-ink3 px-1 font-ui text-[10px] uppercase text-paper/80 hover:border-gold hover:text-gold"
                    >
                      Ver info
                    </button>
                    <button
                      onClick={() => setDestino(`inv:${i}`)}
                      className="border border-gold px-1 font-ui text-[10px] uppercase text-gold hover:bg-gold hover:text-ink"
                    >
                      Invocar…
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {modal.t === "ed" && destino.startsWith("inv:") && (
          <div className="mt-4 border-2 border-gold p-3">
            <p className="mb-2 font-ui text-xs uppercase tracking-widest text-gold">
              ¿Dónde invocas {nombre(lista[parseInt(destino.slice(4), 10)])}?
            </p>
            <div className="flex flex-wrap gap-2">
              <Btn onClick={() => onInvocar(parseInt(destino.slice(4), 10), "Me", "ATK")}>Zona Me · ATK</Btn>
              <Btn onClick={() => onInvocar(parseInt(destino.slice(4), 10), "Mo", "ATK")}>Zona Mo · ATK</Btn>
              <Btn variante="violet" onClick={() => onInvocar(parseInt(destino.slice(4), 10), "Mo", "DEF")}>
                Zona Mo · DEF
              </Btn>
              <Btn
                onClick={() => {
                  onElegirApilar({ origen: "extra", idx: parseInt(destino.slice(4), 10) });
                  setDestino("");
                  onCerrar();
                }}
              >
                Apilar sobre una carta del campo…
              </Btn>
              <Btn variante="ghost" onClick={() => setDestino("")}>
                Cancelar
              </Btn>
            </div>
          </div>
        )}
        {enDeck && (
          <p className="mt-3 font-ui text-[11px] uppercase tracking-wider text-paper/50">
            Click en una carta: ver su efecto y barajar el deck. «Sacar a la mano» también baraja.
            Solo tú (y tu compañero en 2v2) ves esta lista.
          </p>
        )}
      </div>
    );
  }

  if (modal.t === "ataque") {
    const f: Ficha = modal.f;
    const objetivos: { id: string; f: Ficha }[] = [];
    Object.values(partida.jugadores).forEach((j: any) => {
      if (j.id === yoId || esCompanero(j.id)) return;
      j.campo
        .filter((x: Ficha) => (x.zona === "Mo" || x.zona === "Me") && x.cara)
        .forEach((x: Ficha) => objetivos.push({ id: j.id, f: x }));
    });
    return (
      <div className="space-y-4">
        <p className="font-ui text-sm uppercase tracking-wider text-paper/70">
          Atacas con <b className="text-gold">{nombre(f.card)}</b> ({f.atk} ATQ). El daño lo calculan los jugadores.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {objetivos.map(({ id, f: o }) => (
            <button
              key={o.uid}
              onClick={() => onAtaque(f.uid, `${nombre(o.card)} (${id})`)}
              className="border-2 border-ink3 bg-ink px-3 py-2 text-left hover:border-gold"
            >
              <span className="font-ui text-sm uppercase tracking-wide text-paper">{nombre(o.card)}</span>
              <span className="ml-2 font-ui text-xs tabnum text-gold">
                {o.pos} {o.atk ?? "—"}/{o.def ?? "—"}
              </span>
            </button>
          ))}
        </div>
        <div className="border-t border-ink3 pt-3">
          <p className="mb-2 font-ui text-xs uppercase tracking-widest text-paper/50">Ataque directo</p>
          <div className="flex flex-wrap gap-2">
            {partida.orden
              .filter((id: string) => id !== yoId && !esCompanero(id))
              .map((id: string) => (
                <Btn key={id} variante="violet" onClick={() => onAtaque(f.uid, `directo a ${id}`)}>
                  Directo a {id}
                </Btn>
              ))}
          </div>
        </div>
      </div>
    );
  }

  if (modal.t === "stat") {
    const f: Ficha = modal.f;
    const actual = modal.stat === "ATQ" ? f.atk : f.def;
    return (
      <div className="space-y-4">
        <p className="font-ui text-sm uppercase tracking-wider text-paper/70">
          {modal.stat} de <b className="text-gold">{nombre(f.card)}</b> — escribe el nuevo valor total (suma o resta
          a mano).
        </p>
        <div className="flex items-center gap-3">
          <span className="font-display text-3xl font-black tabnum text-paper/50">{actual ?? "—"}</span>
          <span className="font-display text-3xl text-gold">→</span>
          <input
            autoFocus
            type="number"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder={String(actual ?? 0)}
            className="w-40 border-2 border-ink3 bg-ink px-3 py-2 font-display text-2xl tabnum text-gold outline-none focus:border-gold"
          />
        </div>
        <div className="flex gap-2">
          <Btn
            onClick={() => {
              const v = parseInt(valor, 10);
              if (Number.isNaN(v)) return;
              onStats(f, modal.stat, v);
            }}
          >
            Guardar nuevo valor
          </Btn>
          <Btn variante="ghost" onClick={onCerrar}>
            Cancelar
          </Btn>
        </div>
      </div>
    );
  }

  if (modal.t === "lp") {
    const esEquipo = partida.modo === "2v2";
    const actual = esEquipo ? partida.teamLP[yo.equipo] : yo.lp;
    const delta = Math.max(0, parseInt(valor || "0", 10) || 0);
    return (
      <div className="space-y-4">
        <p className="font-ui text-sm uppercase tracking-wider text-paper/70">
          {esEquipo ? `LP del Equipo ${yo.equipo}` : "Tus LP"}:{" "}
          <b className="text-gold tabnum">{actual}</b>
        </p>
        <p className="font-ui text-[11px] uppercase tracking-wider text-paper/50">
          Escribe la cantidad y elige si la quieres restar o sumar.
        </p>
        <input
          autoFocus
          type="number"
          min={0}
          value={valor}
          onChange={(e) => setValor(e.target.value.replace(/[^0-9]/g, ""))}
          placeholder="1000"
          className="w-56 border-2 border-ink3 bg-ink px-3 py-2 font-display text-3xl tabnum text-gold outline-none focus:border-gold"
        />
        <div className="flex flex-wrap gap-2">
          {[500, 1000, 2000].map((d) => (
            <button
              key={d}
              onClick={() => setValor(String(d))}
              className="border-2 border-ink3 px-2 py-1 font-ui text-sm tabnum text-paper/80 hover:border-gold hover:text-gold"
            >
              {d}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            disabled={delta <= 0}
            onClick={() => { if (delta > 0) onLP(-delta); }}
            className="border-2 border-tinta bg-tinta/10 px-4 py-3 font-ui text-sm uppercase tracking-wider text-tinta hover:bg-tinta hover:text-paper disabled:opacity-40"
          >
            - Restar LP
          </button>
          <button
            disabled={delta <= 0}
            onClick={() => { if (delta > 0) onLP(delta); }}
            className="border-2 border-emerald-500 bg-emerald-500/10 px-4 py-3 font-ui text-sm uppercase tracking-wider text-emerald-300 hover:bg-emerald-500 hover:text-ink disabled:opacity-40"
          >
            + Sumar LP
          </button>
        </div>
        <div className="flex gap-2">
          <Btn variante="ghost" onClick={onCerrar}>Cancelar</Btn>
        </div>
        <p className="font-ui text-[11px] uppercase tracking-wider text-paper/40">
          En 2v2 cualquier jugador del equipo puede modificar los LP compartidos.
        </p>
      </div>
    );
  }

  if (modal.t === "dar") {
    const otros: string[] = partida.orden.filter((id: string) => id !== yoId);
    return (
      <div className="space-y-3">
        <p className="font-ui text-sm uppercase tracking-wider text-paper/70">
          ¿A quién le das la carta? Saldrá de tu mano y entrará en la suya.
        </p>
        <div className="flex flex-wrap gap-2">
          {otros.map((id: string) => (
            <Btn key={id} onClick={() => onDar(modal.idx, id)}>
              {id} {esCompanero(id) ? "(compañero)" : "(rival)"}
            </Btn>
          ))}
          <Btn variante="ghost" onClick={onCerrar}>
            Cancelar
          </Btn>
        </div>
      </div>
    );
  }

  void catalogo;
  void onLP;
  return null;
}


