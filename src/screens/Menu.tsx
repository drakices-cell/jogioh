import { useEffect, useRef, useState } from "react";
import { Btn, Marca, Modal, Rotulo } from "../components/ui";
import { useCards } from "../lib/cards";
import { codigoAleatorio, enviar, netEstado, salirDeSala, unirseASala } from "../lib/network";
import { ROOM_WORDS } from "../lib/config";
import { getActiveDeck, getNombre, setNombre } from "../lib/store";
import { setSala } from "../lib/sala";

type Modo = "1v1" | "2v2";
type Paso = "menu" | "elegir" | "sala" | "equipos";

export default function Menu({ ir }: { ir: (ruta: string) => void }) {
  const { status, total } = useCards();
  const [nombreJug, setNombreJug] = useState(() => getNombre());
  const [mazo, setMazo] = useState(() => getActiveDeck());
  const [paso, setPaso] = useState<Paso>("menu");
  const [modo, setModo] = useState<Modo>("1v1");
  const [codigo, setCodigo] = useState("");
  const [codigoInput, setCodigoInput] = useState("");
  const [jugadores, setJugadores] = useState<string[]>([]);
  const [esCreador, setEsCreador] = useState(false);
  const [equipos, setEquipos] = useState<{ 1: string[]; 2: string[] }>({ 1: [], 2: [] });
  const [error, setError] = useState<string | null>(null);
  const [verAdmin, setVerAdmin] = useState(() => localStorage.getItem("jogioh_admin") === "1");
  const [red, setRed] = useState(netEstado().mode);
  const jugadoresRef = useRef<string[]>([]);
  const equiposRef = useRef(equipos);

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
      setError("No tienes un mazo seleccionado â€” ve al Constructor de Mazos.");
      return false;
    }
    return true;
  }

  function conectar(cod: string, creador: boolean, listaInicial: string[]) {
    jugadoresRef.current = listaInicial;
    setJugadores(listaInicial);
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
          });
          ir("#/game");
        } else if (m.tipo === "equipoUpdate") {
          setEquipos(m.equipos);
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

  // el creador reparte automÃ¡ticamente a los reciÃ©n llegados al Equipo 1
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
    const cod = codigoAleatorio(ROOM_WORDS);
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
      setError("Pega el cÃ³digo de sala que te compartiÃ³ tu amigo.");
      return;
    }
    setPaso("sala");
    conectar(cod, false, [nombreJug.trim()]);
  }

  function practicar() {
    if (!asegurar()) return;
    const yo = nombreJug.trim();
    setSala({
      modo,
      codigo: "PRÃCTICA",
      nombre: yo,
      esCreador: true,
      creador: yo,
      orden: [yo],
      equipo1: modo === "2v2" ? [yo] : [yo],
      equipo2: [],
      practica: true,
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
      orden = [e1[0], e2[0], e1[1], e2[1]].filter(Boolean);
    }
    enviar({ tipo: "iniciar", modo, orden, equipo1: e1, equipo2: e2, creador: yo });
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
    });
    ir("#/game");
  }

  function mover(jugador: string, destino: 1 | 2) {
    if (!esCreador) return;
    const e1 = equipos[1].filter((n) => n !== jugador);
    const e2 = equipos[2].filter((n) => n !== jugador);
    if (destino === 1) e1.push(jugador);
    else e2.push(jugador);
    const next = { 1: e1, 2: e2 };
    setEquipos(next);
    enviar({ tipo: "equipoUpdate", equipos: next });
  }

  const botones = [
    {
      n: "01",
      t: "JUGAR 1 vs 1",
      s: "Duelo contra un amigo",
      icono: "ðŸ‘¤",
      acc: () => {
        setModo("1v1");
        setPaso("elegir");
      },
    },
    {
      n: "02",
      t: "JUGAR 2 vs 2",
      s: "Duelo en equipos",
      icono: "ðŸ‘¥",
      acc: () => {
        setModo("2v2");
        setPaso("elegir");
      },
    },
    { n: "03", t: "CONSTRUCTOR DE MAZOS", s: "Arma tu mazo", icono: "ðŸƒ", acc: () => ir("#/deckbuilder") },
    { n: "04", t: "VER TODAS LAS CARTAS", s: "ColecciÃ³n completa", icono: "ðŸ“–", acc: () => ir("#/cartas") },
    ...(verAdmin
      ? [{ n: "05", t: "ADMIN", s: "Panel oculto", icono: "âš™ï¸", acc: () => ir("#/admin") }]
      : []),
  ];

  return (
    <div className="min-h-screen">
      {/* ---------- viÃ±eta principal + Ã­ndice ---------- */}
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
              BETA Â· simulador de mesa manual
            </p>
            <div className="mt-4 border-t-2 border-gold/40 pt-3">
              <Rotulo className="text-paper/60">Â¿CuÃ¡l es tu nombre, aventurero?</Rotulo>
              <input
                value={nombreJug}
                onChange={(e) => {
                  setNombreJug(e.target.value);
                  setNombre(e.target.value);
                }}
                placeholder="Escribe aquÃ­â€¦"
                className="mt-1 w-full border-2 border-ink3 bg-ink/90 px-3 py-2 font-ui text-lg uppercase tracking-wider text-paper outline-none focus:border-gold"
              />
              <p className="mt-1 font-ui text-[10px] uppercase tracking-widest text-paper/40">
                {status === "ok"
                  ? `${total} cartas cargadas desde Google Sheets`
                  : status === "cache"
                    ? `${total} cartas desde la cachÃ© local`
                    : status === "cargando"
                      ? "Cargando cartasâ€¦"
                      : "Sin conexiÃ³n y sin cachÃ©"}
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
                  Sin mazo seleccionado â€” ve al Constructor de Mazos
                </p>
              )}
              {mazo && (
                <p className="font-ui text-[11px] uppercase tracking-widest text-paper/45 tabnum">
                  {mazo.principal.length} cartas Â· {mazo.extra.length} en Extra Deck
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
                title="Mostrar u ocultar la entrada de administraciÃ³n"
              >
                âš™
              </Btn>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-ink3 pt-3 font-ui text-[11px] uppercase tracking-widest text-paper/40">
            <span>
              Red:{" "}
              <b className={red === "p2p" ? "text-gold" : "text-hielo"}>
                {red === "p2p" ? "P2P nostr" : red === "local" ? "local" : "â€”"}
              </b>
            </span>
            <span>Efectos: solo texto, todo manual</span>
            <span className="ml-auto">v0.1 beta</span>
          </div>
        </section>
      </div>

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
                ? "Necesitas un amigo con el mismo cÃ³digo de sala."
                : "Necesitas 3 amigos con el mismo cÃ³digo de sala."}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                onClick={crearSala}
                className="border-2 border-gold bg-gold/10 p-4 text-left hover:bg-gold hover:text-ink"
              >
                <span className="font-display text-2xl font-black italic">A) Crear sala</span>
                <p className="mt-1 font-ui text-[11px] uppercase tracking-wider opacity-70">
                  Genera un cÃ³digo de 4 palabras para compartir
                </p>
              </button>
              <div className="border-2 border-ink3 p-4">
                <span className="font-display text-2xl font-black italic">B) Unirse a sala</span>
                <div className="mt-2 flex gap-2">
                  <input
                    value={codigoInput}
                    onChange={(e) => setCodigoInput(e.target.value.toUpperCase())}
                    placeholder="FUEGO-VAMPIRO-JOJO-ORO"
                    className="min-w-0 flex-1 border-2 border-ink3 bg-ink px-2 py-1.5 font-ui text-sm tracking-wider text-paper outline-none focus:border-gold"
                  />
                  <Btn onClick={unirseSala}>Unirme</Btn>
                </div>
              </div>
            </div>
            <div className="border-t border-ink3 pt-3">
              <Btn variante="ghost" onClick={practicar}>
                Practicar solo (sin conexiÃ³n)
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
              <Rotulo className="text-gold">Comparte este cÃ³digo</Rotulo>
              <p className="mt-1 break-words font-display text-3xl font-black italic tracking-wide text-gold">
                {codigo}
              </p>
              <p className="mt-1 font-ui text-[11px] uppercase tracking-widest text-paper/50">
                Conexi�n {red === "p2p" ? "en línea (Firebase)" : "local entre pesta�as"} � sala: {codigo}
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
                    {n === nombreJug.trim() && <span className="ml-2 text-[11px] text-gold">(tÃº)</span>}
                  </li>
                ))}
                {Array.from({ length: Math.max(0, requeridos - jugadores.length) }).map((_, i) => (
                  <li key={`v${i}`} className="font-ui text-lg uppercase tracking-wider text-paper/30">
                    <span className="mr-2 tabnum">{String(jugadores.length + i + 1).padStart(2, "0")}</span>
                    esperandoâ€¦
                  </li>
                ))}
              </ul>
              <p className="mt-3 font-ui text-[11px] uppercase tracking-widest text-paper/50">
                {jugadores.length < requeridos
                  ? "Esperando al otro jugadorâ€¦"
                  : modo === "1v1"
                    ? "Â¡Ambos listos!"
                    : "Â¡4 jugadores! Reparte los equipos."}
              </p>
            </div>

            {modo === "1v1" && jugadores.length >= requeridos && esCreador && (
              <Btn onClick={iniciarPartida} className="w-full">
                Â¡Comenzar partida!
              </Btn>
            )}
            {modo === "1v1" && jugadores.length >= requeridos && !esCreador && (
              <p className="font-ui uppercase tracking-widest text-gold">
                Esperando que {codigo} inicie la partidaâ€¦
              </p>
            )}
            {modo === "2v2" && jugadores.length >= requeridos && (
              <Btn onClick={() => setPaso("equipos")} className="w-full">
                Repartir equipos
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
                ? "Mueve a cada jugador con las flechas. Los demÃ¡s ven los cambios en tiempo real."
                : "El creador de la sala estÃ¡ repartiendo los equipos."}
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
                        <span className="font-ui uppercase tracking-wider">{n}</span>
                        {esCreador && (
                          <div className="flex gap-1">
                            <Btn variante="ghost" onClick={() => mover(n, e === 1 ? 2 : 1)}>
                              â† â†’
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
              {esCreador ? (
                <Btn onClick={iniciarPartida} className="flex-1">
                  Â¡Comenzar partida!
                </Btn>
              ) : (
                <p className="font-ui uppercase tracking-widest text-gold">
                  Esperando a que el creador comienceâ€¦
                </p>
              )}
              <Btn variante="ghost" onClick={() => setPaso("sala")}>
                Volver
              </Btn>
            </div>
            {jugadores.length < 4 && (
              <p className="font-ui text-[11px] uppercase tracking-widest text-tinta">
                AÃºn faltan jugadores en la sala.
              </p>
            )}
          </div>
        </Modal>
      )}
      {error && paso === "menu" && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 border-2 border-tinta bg-tinta px-5 py-3 font-ui uppercase tracking-wider text-paper shadow-[6px_6px_0_#000] corta">
          {error}
        </div>
      )}
    </div>
  );
}

