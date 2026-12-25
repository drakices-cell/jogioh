import { useEffect, useRef, useState } from "react";
import { Btn, Marca, Modal, Rotulo } from "../components/ui";
import { ReglasModal } from "../components/ReglasModal";
import { useCards } from "../lib/cards";
import { codigoAleatorio, enviar, netEstado, salirDeSala, unirseASala } from "../lib/network";

import { Deck, getActiveDeck, getDecks, getNombre, setNombre } from "../lib/store";
import { setSala } from "../lib/sala";

type Modo = "1v1" | "2v2";
type Paso = "menu" | "elegir" | "sala" | "equipos" | "local";

export default function Menu({ ir }: { ir: (ruta: string) => void }) {
  const { status, total } = useCards();
  const [nombreJug, setNombreJug] = useState(() => getNombre());
  const [mazo, setMazo] = useState(() => getActiveDeck());
  const [mazoLocalA, setMazoLocalA] = useState<Deck | null>(() => getDecks()[0] || getActiveDeck());
  const [mazoLocalB, setMazoLocalB] = useState<Deck | null>(
    () => getDecks()[1] || getDecks()[0] || getActiveDeck()
  );
  const [paso, setPaso] = useState<Paso>("menu");
  const [modo, setModo] = useState<Modo>("1v1");
  const [codigo, setCodigo] = useState("");
  const [codigoInput, setCodigoInput] = useState("");
  const [jugadores, setJugadores] = useState<string[]>([]);
  const [esCreador, setEsCreador] = useState(false);
  const [equipos, setEquipos] = useState<{ 1: string[]; 2: string[] }>({ 1: [], 2: [] });
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [verAdmin, setVerAdmin] = useState(() => localStorage.getItem("jogioh_admin") === "1");
  const [red, setRed] = useState(netEstado().mode);
  const [pedirPermisoRobo, setPedirPermisoRobo] = useState(false);
  const [usarReloj, setUsarReloj] = useState(false);
  const [minutosPorTurno, setMinutosPorTurno] = useState(2);
  const [minutosTotales, setMinutosTotales] = useState(25);
  const [verReglas, setVerReglas] = useState(false);
  const jugadoresRef = useRef<string[]>([]);
  const equiposRef = useRef(equipos);
  const esCreadorRef = useRef(false);

  useEffect(() => setMazo(getActiveDeck()), [paso]);
  equiposRef.current = equipos;

  const requeridos = modo === "1v1" ? 2 : 4;

  function asegurar(): boolean {
    setError(null);
    if (!nombreJug.trim()) {
      setError("Escribe tu nombre antes de jugar.");
      return false;
    }
    setNombre(nombreJug.trim());
    if (!mazo) {
      setError("No tienes un mazo seleccionado — ve al Constructor de Mazos.");
      return false;
    }
    return true;
  }

  function conectar(cod: string, creador: boolean, listaInicial: string[]) {
    jugadoresRef.current = listaInicial;
    setJugadores(listaInicial);
    esCreadorRef.current = creador;
    setEsCreador(creador);
    setCodigo(cod);
    unirseASala(cod, {
      onMessage: (m) => {
        if (!m) return;
        if (m.tipo === "hola" || m.tipo === "presencia") {
          const lista = jugadoresRef.current.includes(m.nombre)
            ? jugadoresRef.current
            : [...jugadoresRef.current, m.nombre];
          jugadoresRef.current = lista;
          setJugadores(lista);
          if (m.tipo === "hola" && m.nombre !== nombreJug.trim()) {
            enviar({ tipo: "presencia", nombre: nombreJug.trim() });
          }
        } else if (m.tipo === "iniciar") {
          setSala({
            modo: m.modo,
            codigo: cod,
            nombre: nombreJug.trim(),
            esCreador: false,
            creador: m.creador,
            orden: m.orden,
            equipo1: m.equipo1,
            equipo2: m.equipo2,
            practica: false,
            pedirPermisoRobo: !!m.pedirPermisoRobo,
            usarReloj: !!m.usarReloj,
            minutosPorTurno: typeof m.minutosPorTurno === "number" ? m.minutosPorTurno : 2,
            minutosTotales: typeof m.minutosTotales === "number" ? m.minutosTotales : 25,
          });
          ir("#/game");
        } else if (m.tipo === "equipoUpdate") {
          equiposRef.current = m.equipos;
          setEquipos(m.equipos);
        } else if (m.tipo === "equipoPedido" && esCreadorRef.current && m.nombre) {
          mover(m.nombre, m.equipo === 2 ? 2 : 1);
        } else if (m.tipo === "chau") {
          const lista = jugadoresRef.current.filter((n) => n !== m.nombre);
          jugadoresRef.current = lista;
          setJugadores(lista);
        }
      },
      onPeers: (n, evt) => {
        setRed(netEstado().mode);
        void n;
        void evt;
      },
    })
      .then((m) => {
        setRed(m);
        enviar({ tipo: "hola", nombre: nombreJug.trim() });
      })
      .catch(() => setRed("ninguna"));
  }

  // el creador reparte automáticamente a los recién llegados al Equipo 1
  useEffect(() => {
    if (!esCreador || jugadores.length < 2) return;
    setEquipos((prev) => {
      const e1 = prev[1].filter((n) => jugadores.includes(n));
      const e2 = prev[2].filter((n) => jugadores.includes(n));
      jugadores.forEach((n) => {
        if (!e1.includes(n) && !e2.includes(n)) e1.push(n);
      });
      const next = { 1: e1, 2: e2 };
      enviar({ tipo: "equipoUpdate", equipos: next });
      return next;
    });
  }, [jugadores, esCreador]);

  function crearSala() {
    if (!asegurar()) return;
    const cod = codigoAleatorio();
    const yo = nombreJug.trim();
    setModo(modo);
    setEquipos({ 1: [yo], 2: [] });
    setPaso("sala");
    conectar(cod, true, [yo]);
  }

  function unirseSala() {
    if (!asegurar()) return;
    const cod = codigoInput.trim().toUpperCase();
    if (!cod) {
      setError("Pega el código de sala que te compartió tu amigo.");
      return;
    }
    setPaso("sala");
    conectar(cod, false, [nombreJug.trim()]);
  }

  function practicar() {
    if (!asegurar()) return;
    salirDeSala();
    const yo = nombreJug.trim();
    setSala({
      modo,
      codigo: "PRACTICA",
      nombre: yo,
      esCreador: true,
      creador: yo,
      orden: [yo],
      equipo1: modo === "2v2" ? [yo] : [yo],
      equipo2: [],
      practica: true,
      pedirPermisoRobo,
      usarReloj,
      minutosPorTurno,
      minutosTotales,
    });
    ir("#/game");
  }

  function iniciarLocal() {
    if (!mazoLocalA || !mazoLocalB) {
      setError("Guarda al menos dos mazos en el Constructor de Mazos antes de empezar.");
      return;
    }
    salirDeSala();
    setSala({
      modo: "1v1",
      codigo: "LOCAL",
      nombre: "J1",
      esCreador: true,
      creador: "J1",
      orden: ["J1", "J2"],
      equipo1: ["J1"],
      equipo2: ["J2"],
      practica: false,
      local: true,
      decksLocales: [mazoLocalA, mazoLocalB],
      nombresLocales: [mazoLocalA.nombre, mazoLocalB.nombre],
      pedirPermisoRobo,
      usarReloj,
      minutosPorTurno,
      minutosTotales,
    });
    ir("#/game");
  }

  function iniciarPartida() {
    const yo = nombreJug.trim();
    let orden: string[];
    let e1: string[];
    let e2: string[];
    if (modo === "1v1") {
      const otro = jugadores.find((n) => n !== yo) || yo;
      e1 = [yo];
      e2 = [otro];
      orden = [yo, otro];
    } else {
      e1 = [...equipos[1]];
      e2 = [...equipos[2]];
      if (e1.length !== 2 || e2.length !== 2) {
        setAviso("En 2v2 debe haber exactamente 2 jugadores por equipo.");
        setTimeout(() => setAviso(null), 2500);
        return;
      }
      // Orden alterno: E1, E2, E1, E2. Empieza el primero del Equipo 1.
      orden = [e1[0], e2[0], e1[1], e2[1]].filter(Boolean);
    }
    enviar({ tipo: "iniciar", modo, orden, equipo1: e1, equipo2: e2, creador: yo, pedirPermisoRobo, usarReloj, minutosPorTurno, minutosTotales });
    setSala({
      modo,
      codigo,
      nombre: yo,
      esCreador: true,
      creador: yo,
      orden,
      equipo1: e1,
      equipo2: e2,
      practica: false,
      pedirPermisoRobo,
      usarReloj,
      minutosPorTurno,
      minutosTotales,
    });
    ir("#/game");
  }

  function mover(jugador: string, destino: 1 | 2) {
    if (!esCreadorRef.current) return;
    const actual = equiposRef.current;
    const e1 = actual[1].filter((n) => n !== jugador);
    const e2 = actual[2].filter((n) => n !== jugador);
    if (destino === 1) e1.push(jugador);
    else e2.push(jugador);
    const next = { 1: e1, 2: e2 };
    equiposRef.current = next;
    setEquipos(next);
    enviar({ tipo: "equipoUpdate", equipos: next });
  }

  // Cualquier jugador puede pedir su equipo; el creador aplica el cambio y lo difunde.
  function pedirEquipo(jugador: string, equipo: 1 | 2) {
    if (esCreadorRef.current) mover(jugador, equipo);
    else enviar({ tipo: "equipoPedido", nombre: jugador, equipo });
  }

  function equiposAlAzar() {
    if (!esCreadorRef.current) return;
    const lista = [...jugadoresRef.current].sort(() => Math.random() - 0.5);
    const next = {
      1: [lista[0], lista[2]].filter(Boolean),
      2: [lista[1], lista[3]].filter(Boolean),
    };
    equiposRef.current = next;
    setEquipos(next);
    enviar({ tipo: "equipoUpdate", equipos: next });
    setAviso("Equipos repartidos al azar.");
    setTimeout(() => setAviso(null), 2000);
  }

  const botones = [
    {
      n: "01",
      t: "JUGAR 1 vs 1",
      s: "Duelo contra un amigo",
      icono: "👤",
      acc: () => {
        setModo("1v1");
        setPaso("elegir");
      },
    },
    {
      n: "02",
      t: "JUGAR 2 vs 2",
      s: "Duelo en equipos",
      icono: "👥",
      acc: () => {
        setModo("2v2");
        setPaso("elegir");
      },
    },
    {
      n: "03",
      t: "MODO LOCAL 2 TABLEROS",
      s: "Un operador, dos jugadores, sin conexión",
      icono: "🎲",
      acc: () => {
        setError(null);
        setPaso("local");
      },
    },
    { n: "04", t: "CONSTRUCTOR DE MAZOS", s: "Arma tu mazo", icono: "🃏", acc: () => ir("#/deckbuilder") },
    { n: "05", t: "VER TODAS LAS CARTAS", s: "Colección completa", icono: "📖", acc: () => ir("#/cartas") },
        { n: "06", t: "REGLAS", s: "Como se juega", icono: "??", acc: () => setVerReglas(true) },
    ...(verAdmin
      ? [{ n: "06", t: "ADMIN", s: "Panel oculto", icono: "⚙️", acc: () => ir("#/admin") }]
      : []),
  ];

  return (
    <div className="min-h-screen">
      {/* ---------- viñeta principal + índice ---------- */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
        <section className="relative overflow-hidden border-2 border-black shadow-[8px_8px_0_#2A0F4A] corta">
          <img
            src="images/menu-hero.jpg"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-ink/10" />
          <div className="relative flex min-h-[340px] flex-col justify-end p-5 lg:min-h-[460px]">
            <div className="mb-2 flex items-center gap-3">
              <Marca size={46} />
              <span className="sfx font-display text-lg font-black italic tracking-widest text-gold">
                GOGOGOGO
              </span>
            </div>
            <h1 className="font-display text-6xl font-black italic leading-[0.85] tracking-tight text-paper sm:text-7xl">
              JO-GI
              <span className="text-gold">-</span>
              OH
            </h1>
            <p className="mt-2 font-ui text-sm uppercase tracking-[0.24em] text-gold">
              JoJo&apos;s Bizarre Card Game
            </p>
            <p className="mt-1 font-ui text-xs uppercase tracking-[0.3em] text-paper/60">
              BETA · simulador de mesa manual
            </p>
            <div className="mt-4 border-t-2 border-gold/40 pt-3">
              <Rotulo className="text-paper/60">¿Cuál es tu nombre, aventurero?</Rotulo>
              <input
                value={nombreJug}
                onChange={(e) => {
                  setNombreJug(e.target.value);
                  setNombre(e.target.value);
                }}
                placeholder="Escribe aquí…"
                className="mt-1 w-full border-2 border-ink3 bg-ink/90 px-3 py-2 font-ui text-lg uppercase tracking-wider text-paper outline-none focus:border-gold"
              />
              <p className="mt-1 font-ui text-[10px] uppercase tracking-widest text-paper/40">
                {status === "ok"
                  ? `${total} cartas cargadas desde Google Sheets`
                  : status === "cache"
                    ? `${total} cartas desde la caché local`
                    : status === "cargando"
                      ? "Cargando cartas…"
                      : "Sin conexión y sin caché"}
              </p>
            </div>
          </div>
        </section>

        <section className="flex flex-col justify-between corta">
          <div className="border-t-2 border-ink3">
            {botones.map((b) => (
              <button
                key={b.n}
                onClick={b.acc}
                className="group flex w-full items-baseline gap-4 border-b-2 border-ink3 px-2 py-4 text-left transition-all duration-150 hover:bg-gold hover:text-ink hover:pl-5"
              >
                <span className="font-ui text-xs tabnum tracking-widest text-gold group-hover:text-ink">
                  {b.n}
                </span>
                <span className="font-display text-2xl font-black italic leading-none sm:text-3xl">
                  {b.icono} {b.t}
                </span>
                <span className="ml-auto hidden font-ui text-[11px] uppercase tracking-[0.2em] text-paper/50 group-hover:text-ink sm:block">
                  {b.s}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-5 panel flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <Rotulo className="text-paper/50">Mazo activo</Rotulo>
              {mazo ? (
                <p className="font-display text-2xl font-black italic text-gold">{mazo.nombre}</p>
              ) : (
                <p className="font-ui text-sm uppercase tracking-wider text-tinta">
                  Sin mazo seleccionado — ve al Constructor de Mazos
                </p>
              )}
              {mazo && (
                <p className="font-ui text-[11px] uppercase tracking-widest text-paper/45 tabnum">
                  {mazo.principal.length} cartas · {mazo.extra.length} en Extra Deck
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn variante="ghost" onClick={() => ir("#/deckbuilder")}>
                Ir al constructor
              </Btn>
              <Btn
                variante="ghost"
                onClick={() => {
                  const next = !verAdmin;
                  setVerAdmin(next);
                  localStorage.setItem("jogioh_admin", next ? "1" : "0");
                }}
                title="Mostrar u ocultar la entrada de administración"
              >
                ⚙
              </Btn>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-ink3 pt-3 font-ui text-[11px] uppercase tracking-widest text-paper/40">
            <span>
              Red:{" "}
              <b className={red === "p2p" ? "text-gold" : "text-hielo"}>
                {red === "p2p" ? "P2P nostr" : red === "local" ? "local" : "—"}
              </b>
            </span>
            <span>Efectos: solo texto, todo manual</span>
            <span className="ml-auto">v0.20 beta</span>
          </div>
        </section>
      </div>

      {/* ---------- modo local (hot-seat) ---------- */}
      {paso === "local" && (
        <Modal
          titulo="Modo local · 2 tableros"
          onClose={() => {
            setPaso("menu");
            setError(null);
          }}
          ancho="max-w-xl"
        >
          <div className="space-y-4">
            {error && (
              <p className="border-2 border-tinta bg-tinta/15 px-3 py-2 font-ui uppercase tracking-wider text-tinta">
                {error}
              </p>
            )}
            <p className="font-ui text-sm uppercase leading-relaxed tracking-wider text-paper/70">
              Un operador mueve por los dos jugadores en esta misma pantalla. Según el turno se muestra
              la mano de uno y la del otro queda tapada. No se usa conexión ni código de sala.
            </p>
            {getDecks().length < 1 && (
              <p className="border-2 border-tinta bg-tinta/10 px-3 py-2 font-ui text-xs uppercase tracking-wider text-tinta">
                Aún no hay mazos guardados. Ve al Constructor de Mazos y guarda dos.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ["Jugador 1", mazoLocalA, setMazoLocalA],
                ["Jugador 2", mazoLocalB, setMazoLocalB],
              ] as const).map(([etiqueta, seleccionado, setter]) => (
                <label key={etiqueta} className="block border-2 border-ink3 p-3">
                  <Rotulo className="text-gold">{etiqueta}</Rotulo>
                  <select
                    value={seleccionado?.nombre || ""}
                    onChange={(e) => setter(getDecks().find((d) => d.nombre === e.target.value) || null)}
                    className="mt-2 w-full border-2 border-ink3 bg-ink px-2 py-2 font-ui text-sm uppercase tracking-wider text-paper outline-none focus:border-gold"
                  >
                    <option value="">— sin mazo —</option>
                    {getDecks().map((d) => (
                      <option key={d.nombre} value={d.nombre}>
                        {d.nombre} ({d.principal.length} cartas)
                      </option>
                    ))}
                  </select>
                  {seleccionado && (
                    <p className="mt-1 font-ui text-[10px] uppercase tracking-widest text-paper/45 tabnum">
                      {seleccionado.extra.length} en Extra Deck
                    </p>
                  )}
                </label>
              ))}
            </div>
            <label className="flex items-start gap-3 border-2 border-ink3 bg-ink/60 p-3 font-ui text-xs uppercase tracking-wider text-paper/80">
              <input type="checkbox" checked={pedirPermisoRobo} onChange={(e) => setPedirPermisoRobo(e.target.checked)} className="mt-0.5" />
              <span>Pedir permiso al otro jugador antes de robar carta (modo controlado)</span>
            </label>
            <div className="border-2 border-ink3 bg-ink/60 p-3 space-y-3">
              <label className="flex items-start gap-3 font-ui text-xs uppercase tracking-wider text-paper/80">
                <input type="checkbox" checked={usarReloj} onChange={(e) => setUsarReloj(e.target.checked)} className="mt-0.5" />
                <span>Usar temporizador</span>
              </label>
              {usarReloj && (
                <div className="grid gap-3 sm:grid-cols-2 pl-6">
                  <label className="block">
                    <span className="font-ui text-[10px] uppercase tracking-widest text-paper/60">Minutos totales por jugador</span>
                    <input type="number" min={1} max={180} value={minutosTotales} onChange={(e)=>setMinutosTotales(Math.max(1, Math.min(180, parseInt(e.target.value||"1",10)||1)))} className="mt-1 w-full border-2 border-ink3 bg-ink px-2 py-1.5 font-ui text-sm text-paper outline-none focus:border-gold" />
                  </label>
                  <label className="block">
                    <span className="font-ui text-[10px] uppercase tracking-widest text-paper/60">Minutos por turno (0 = sin limite por turno)</span>
                    <input type="number" min={0} max={60} value={minutosPorTurno} onChange={(e)=>setMinutosPorTurno(Math.max(0, Math.min(60, parseInt(e.target.value||"0",10)||0)))} className="mt-1 w-full border-2 border-ink3 bg-ink px-2 py-1.5 font-ui text-sm text-paper outline-none focus:border-gold" />
                  </label>
                  <p className="sm:col-span-2 font-ui text-[10px] text-paper/45 normal-case">Si desactivas el temporizador, la partida no tendra limite de tiempo.</p>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2 border-t border-ink3 pt-3">
              <Btn onClick={iniciarLocal}>Comenzar partida local</Btn>
              <Btn variante="ghost" onClick={() => ir("#/deckbuilder")}>
                Ir al constructor
              </Btn>
            </div>
          </div>
        </Modal>
      )}

      {/* ---------- flujo de sala ---------- */}
      {paso === "elegir" && (
        <Modal
          titulo={modo === "1v1" ? "Jugar 1 vs 1" : "Jugar 2 vs 2"}
          onClose={() => {
            setPaso("menu");
            setError(null);
          }}
          ancho="max-w-xl"
        >
          <div className="space-y-4">
            {error && (
              <p className="border-2 border-tinta bg-tinta/15 px-3 py-2 font-ui uppercase tracking-wider text-tinta">
                {error}
              </p>
            )}
            <p className="font-ui text-sm uppercase tracking-wider text-paper/70">
              {modo === "1v1"
                ? "Necesitas un amigo con el mismo código de sala."
                : "Necesitas 3 amigos con el mismo código de sala."}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                onClick={crearSala}
                className="border-2 border-gold bg-gold/10 p-4 text-left hover:bg-gold hover:text-ink"
              >
                <span className="font-display text-2xl font-black italic">A) Crear sala</span>
                <p className="mt-1 font-ui text-[11px] uppercase tracking-wider opacity-70">
                  Genera un código corto de 4 caracteres para compartir
                </p>
              </button>
              <div className="border-2 border-ink3 p-4">
                <span className="font-display text-2xl font-black italic">B) Unirse a sala</span>
                <div className="mt-2 flex gap-2">
                  <input
                    value={codigoInput}
                    onChange={(e) => setCodigoInput(e.target.value.toUpperCase())}
                    placeholder="A1B2"
                    className="min-w-0 flex-1 border-2 border-ink3 bg-ink px-2 py-1.5 font-ui text-sm tracking-wider text-paper outline-none focus:border-gold"
                  />
                  <Btn onClick={unirseSala}>Unirme</Btn>
                </div>
              </div>
            </div>
            <label className="flex items-start gap-3 border-2 border-ink3 bg-ink/60 p-3 font-ui text-xs uppercase tracking-wider text-paper/80">
              <input type="checkbox" checked={pedirPermisoRobo} onChange={(e) => setPedirPermisoRobo(e.target.checked)} className="mt-0.5" />
              <span>Pedir permiso al rival antes de robar carta (modo controlado)</span>
            </label>
            <div className="border-2 border-ink3 bg-ink/60 p-3 space-y-3">
              <label className="flex items-start gap-3 font-ui text-xs uppercase tracking-wider text-paper/80">
                <input type="checkbox" checked={usarReloj} onChange={(e) => setUsarReloj(e.target.checked)} className="mt-0.5" />
                <span>Usar temporizador</span>
              </label>
              {usarReloj && (
                <div className="grid gap-3 sm:grid-cols-2 pl-6">
                  <label className="block">
                    <span className="font-ui text-[10px] uppercase tracking-widest text-paper/60">Minutos totales por jugador</span>
                    <input type="number" min={1} max={180} value={minutosTotales} onChange={(e)=>setMinutosTotales(Math.max(1, Math.min(180, parseInt(e.target.value||"1",10)||1)))} className="mt-1 w-full border-2 border-ink3 bg-ink px-2 py-1.5 font-ui text-sm text-paper outline-none focus:border-gold" />
                  </label>
                  <label className="block">
                    <span className="font-ui text-[10px] uppercase tracking-widest text-paper/60">Minutos por turno (0 = sin limite por turno)</span>
                    <input type="number" min={0} max={60} value={minutosPorTurno} onChange={(e)=>setMinutosPorTurno(Math.max(0, Math.min(60, parseInt(e.target.value||"0",10)||0)))} className="mt-1 w-full border-2 border-ink3 bg-ink px-2 py-1.5 font-ui text-sm text-paper outline-none focus:border-gold" />
                  </label>
                  <p className="sm:col-span-2 font-ui text-[10px] text-paper/45 normal-case">Si desactivas el temporizador, la partida no tendra limite de tiempo.</p>
                </div>
              )}
            </div>
            <div className="border-t border-ink3 pt-3">
              <Btn variante="ghost" onClick={practicar}>
                Practicar solo (sin conexión)
              </Btn>
            </div>
          </div>
        </Modal>
      )}

      {paso === "sala" && (
        <Modal
          titulo={modo === "1v1" ? "Sala 1 vs 1" : "Sala 2 vs 2"}
          onClose={() => {
            salirDeSala();
            setPaso("menu");
          }}
          ancho="max-w-2xl"
        >
          <div className="space-y-5">
            <div className="border-2 border-gold bg-gold/10 p-4 text-center">
              <Rotulo className="text-gold">Comparte este código</Rotulo>
              <p className="mt-1 break-words font-display text-4xl font-black italic tracking-[0.35em] text-gold">
                {codigo}
              </p>
              <div className="mt-3 flex justify-center">
                <Btn
                  variante="ghost"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(codigo);
                      setAviso("Código copiado.");
                      setTimeout(() => setAviso(null), 1800);
                    } catch {
                      setAviso("No se pudo copiar automáticamente.");
                      setTimeout(() => setAviso(null), 2400);
                    }
                  }}
                >
                  Copiar código
                </Btn>
              </div>
              <p className="mt-2 font-ui text-[11px] uppercase tracking-widest text-paper/50">
                Conexión {red === "p2p" ? "en línea (Firebase)" : "local entre pestañas"} · sala: {codigo}
              </p>
            </div>

            <div className="panel p-4">
              <Rotulo className="text-paper/60">
                Jugadores en la sala ({Math.min(jugadores.length, requeridos)}/{requeridos}):
              </Rotulo>
              <ul className="mt-2 space-y-1">
                {jugadores.map((n, i) => (
                  <li key={n} className="font-ui text-lg uppercase tracking-wider text-paper">
                    <span className="mr-2 text-gold tabnum">{String(i + 1).padStart(2, "0")}</span>
                    {n}
                    {n === nombreJug.trim() && <span className="ml-2 text-[11px] text-gold">(tú)</span>}
                  </li>
                ))}
                {Array.from({ length: Math.max(0, requeridos - jugadores.length) }).map((_, i) => (
                  <li key={`v${i}`} className="font-ui text-lg uppercase tracking-wider text-paper/30">
                    <span className="mr-2 tabnum">{String(jugadores.length + i + 1).padStart(2, "0")}</span>
                    esperando…
                  </li>
                ))}
              </ul>
              <p className="mt-3 font-ui text-[11px] uppercase tracking-widest text-paper/50">
                {jugadores.length < requeridos
                  ? "Esperando al otro jugador…"
                  : modo === "1v1"
                    ? "¡Ambos listos!"
                    : "¡4 jugadores! Elijan sus equipos."}
              </p>
            </div>

            {modo === "1v1" && jugadores.length >= requeridos && esCreador && (
              <Btn onClick={iniciarPartida} className="w-full">
                ¡Comenzar partida!
              </Btn>
            )}
            {modo === "1v1" && jugadores.length >= requeridos && !esCreador && (
              <p className="font-ui uppercase tracking-widest text-gold">
                Esperando que {codigo} inicie la partida…
              </p>
            )}
            {modo === "2v2" && jugadores.length >= requeridos && (
              <Btn onClick={() => setPaso("equipos")} className="w-full">
                Elegir equipos
              </Btn>
            )}
            {modo === "2v2" && jugadores.length < requeridos && (
              <Btn variante="ghost" onClick={practicar} className="w-full">
                Practicar mientras esperan (sin oponentes)
              </Btn>
            )}
          </div>
        </Modal>
      )}

      {paso === "equipos" && (
        <Modal titulo="Reparto de equipos" onClose={() => setPaso("sala")} ancho="max-w-3xl">
          <div className="space-y-4">
            <p className="font-ui text-sm uppercase tracking-wider text-paper/70">
              {esCreador
                ? "Cada jugador elige su equipo con E1/E2. Tú también puedes moverlos o sortearlos. Los cambios son en tiempo real."
                : "Elige tu equipo con E1/E2. El creador también puede mover jugadores o sortearlos."}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {([1, 2] as const).map((e) => (
                <div
                  key={e}
                  className={`border-2 p-3 ${e === 1 ? "border-hielo" : "border-tinta"}`}
                >
                  <p
                    className={`mb-2 font-ui uppercase tracking-[0.2em] ${
                      e === 1 ? "text-hielo" : "text-tinta"
                    }`}
                  >
                    Equipo {e}
                  </p>
                  <div className="space-y-2">
                    {(equipos[e] || []).map((n) => (
                      <div
                        key={n}
                        className="flex items-center justify-between border border-ink3 bg-ink px-3 py-2"
                      >
                        <span className="font-ui uppercase tracking-wider">
                          {n}
                          {n === nombreJug.trim() && <span className="ml-1 text-[10px] text-gold">(tú)</span>}
                        </span>
                        {(esCreador || n === nombreJug.trim()) && (
                          <div className="flex gap-1">
                            <Btn
                              variante={e === 1 ? "gold" : "ghost"}
                              onClick={() => pedirEquipo(n, 1)}
                              title="Poner en el Equipo 1"
                            >
                              E1
                            </Btn>
                            <Btn
                              variante={e === 2 ? "gold" : "ghost"}
                              onClick={() => pedirEquipo(n, 2)}
                              title="Poner en el Equipo 2"
                            >
                              E2
                            </Btn>
                          </div>
                        )}
                      </div>
                    ))}
                    {(equipos[e] || []).length === 0 && (
                      <p className="py-6 text-center font-ui text-xs uppercase tracking-widest text-paper/40">
                        Sin jugadores
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {esCreador && (
                <Btn variante="violet" onClick={equiposAlAzar}>
                  Equipos al azar
                </Btn>
              )}
              {esCreador ? (
                <Btn onClick={iniciarPartida} className="flex-1">
                  ¡Comenzar partida!
                </Btn>
              ) : (
                <p className="font-ui uppercase tracking-widest text-gold">
                  Esperando a que el creador comience…
                </p>
              )}
              <Btn variante="ghost" onClick={() => setPaso("sala")}>
                Volver
              </Btn>
            </div>
            {jugadores.length < 4 && (
              <p className="font-ui text-[11px] uppercase tracking-widest text-tinta">
                Aún faltan jugadores en la sala.
              </p>
            )}
          </div>
        </Modal>
      )}
      {(error || aviso) && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 border-2 border-tinta bg-tinta px-5 py-3 font-ui uppercase tracking-wider text-paper shadow-[6px_6px_0_#000] corta">
          {error || aviso}
        </div>
      )}

      {verReglas && <ReglasModal onClose={() => setVerReglas(false)} />}
    </div>
  );
}





