import { useMemo, useState } from "react";
import { BarraFiltros, aplicarFiltros, FILTROS_INICIALES, Filtros } from "../components/Filters";
import { CardViewer } from "../components/CardViewer";
import { Btn, CardTile, ContextMenu, Modal, Rotulo, type MenuItem } from "../components/ui";
import { Card, atq, def, efecto, efectoPendulo, esBaneada, esExtra, esMonstruo, esPendulo, nivel, nombre, useCards } from "../lib/cards";
import {
  COPIAS_MAX,
  EXTRA_MAX,
  MAZO_MAX,
  MAZO_MIN,
  MAZOS_GUARDADOS_MAX,
} from "../lib/config";
import {
  Deck,
  contar,
  exportarMazo,
  getActiveDeck,
  getDecks,
  getFavoritos,
  importarMazo,
  mazoAleatorio,
  RANDOM_DECK_DEFAULTS,
  type RandomDeckOpts,
  saveDecks,
  setActiveDeck,
  validarMazo,
} from "../lib/store";
import { useCargaProgresiva } from "../lib/useCargaProgresiva";

type Aviso = { texto: string; tono: "info" | "error" } | null;

export default function DeckBuilder({ volver }: { volver: () => void }) {
  const { cards, status } = useCards();
  const catalogo = useMemo(() => cards.filter((c) => !esBaneada(c)), [cards]);
  const baneadas = useMemo(() => cards.filter(esBaneada), [cards]);

  const [f, setF] = useState<Filtros>(FILTROS_INICIALES);
  const [favoritas, setFavoritas] = useState<string[]>(() => getFavoritos());
  const [principal, setPrincipal] = useState<string[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  const [mazoNombre, setMazoNombre] = useState("");
  const [decks, setDecks] = useState<Deck[]>(() => getDecks());
  const [activo, setActivo] = useState<Deck | null>(() => getActiveDeck());
  const [aviso, setAviso] = useState<Aviso>(null);
  const [modal, setModal] = useState<"guardar" | "exportar" | "importar" | null>(null);
  const [textoImport, setTextoImport] = useState("");
  const [pendiente, setPendiente] = useState<ReturnType<typeof importarMazo> | null>(null);
  const [detalle, setDetalle] = useState<Card | null>(null);
  const [completa, setCompleta] = useState<Card | null>(null);
  const [showAleatorio, setShowAleatorio] = useState(false);
  const [rand, setRand] = useState<RandomDeckOpts>({ ...RANDOM_DECK_DEFAULTS });
  const [menuColeccion, setMenuColeccion] = useState<{ card: Card; x: number; y: number } | null>(null);

  const lista = useMemo(
    () => aplicarFiltros(catalogo, f, favoritas),
    [catalogo, f, favoritas]
  );
  const pag = useCargaProgresiva(lista, f, 20);
  const idx = useMemo(() => new Map(catalogo.map((c) => [nombre(c), c])), [catalogo]);
  const cP = contar(principal);
  const cE = contar(extra);
  const validacion = validarMazo(principal, extra, catalogo);

  const mostrar = (texto: string, tono: "info" | "error" = "info") => {
    setAviso({ texto, tono });
    setTimeout(() => setAviso(null), 3400);
  };

  function agregar(c: Card) {
    const n = nombre(c);
    const enExtra = esExtra(c);
    const arr = enExtra ? extra : principal;
    if (arr.filter((x) => x === n).length >= COPIAS_MAX) {
      mostrar(`Máximo ${COPIAS_MAX} copias de "${n}".`, "error");
      return;
    }
    if (enExtra) {
      if (extra.length >= EXTRA_MAX) {
        mostrar(`Extra Deck lleno (${EXTRA_MAX}/15).`, "error");
        return;
      }
      setExtra([...extra, n]);
    } else {
      if (principal.length >= MAZO_MAX) {
        mostrar(`Mazo principal lleno (${MAZO_MAX}/60).`, "error");
        return;
      }
      setPrincipal([...principal, n]);
    }
  }

  function quitar(n: string, todo = false, deExtra?: boolean) {
    const enExtra = deExtra ?? esExtra(idx.get(n) || ({ cardType: "spell" } as Card));
    const arr = enExtra ? [...extra] : [...principal];
    const i = arr.indexOf(n);
    if (i >= 0) arr.splice(i, todo ? arr.filter((x) => x === n).length : 1);
    enExtra ? setExtra(arr) : setPrincipal(arr);
  }

  function guardar() {
    const nombreMazo = mazoNombre.trim() || `Mazo ${decks.length + 1}`;
    if (decks.length >= MAZOS_GUARDADOS_MAX && !decks.some((d) => d.nombre === nombreMazo)) {
      mostrar(`Máximo ${MAZOS_GUARDADOS_MAX} mazos guardados. Elimina uno.`, "error");
      return;
    }
    const nuevo: Deck = {
      nombre: nombreMazo,
      principal: [...principal],
      extra: [...extra],
      fecha: new Date().toISOString(),
    };
    const next = [...decks.filter((d) => d.nombre !== nombreMazo), nuevo];
    saveDecks(next);
    setDecks(next);
    setModal(null);
    mostrar(`Mazo "${nuevo.nombre}" guardado.`);
  }

  function cargar(d: Deck) {
    setPrincipal([...d.principal]);
    setExtra([...d.extra]);
    setMazoNombre(d.nombre);
    mostrar(`Mazo "${d.nombre}" cargado para editar.`);
  }

  function eliminar(d: Deck) {
    const next = decks.filter((x) => x.nombre !== d.nombre);
    saveDecks(next);
    setDecks(next);
    if (activo?.nombre === d.nombre) {
      setActiveDeck(null);
      setActivo(null);
    }
  }

  function seleccionar(d: Deck) {
    setActiveDeck(d);
    setActivo(d);
    mostrar(`"${d.nombre}" es tu mazo activo.`);
  }

  function generarAleatorio(opts?: RandomDeckOpts) {
    const d = mazoAleatorio(catalogo, opts ?? rand);
    setPrincipal([...d.principal]);
    setExtra([...d.extra]);
    setMazoNombre(d.nombre);
    setShowAleatorio(false);
    mostrar(`Mazo aleatorio generado: ${d.principal.length} cartas principales y ${d.extra.length} en Extra Deck.`);
  }

  function setRandTotal(total: number) {
    const t = Math.max(MAZO_MIN, Math.min(MAZO_MAX, total));
    setRand((r) => {
      const magias = Math.min(t, Math.max(0, r.magias));
      const mons = t - magias;
      return { ...r, total: t, magias, monNormales: Math.min(mons, r.monNormales) };
    });
  }
  function setRandMagias(magias: number) {
    setRand((r) => {
      const m = Math.max(0, Math.min(r.total, magias));
      const mons = r.total - m;
      // scale spell subparts proportionally to new total m
      const parts = [r.magCampo, r.magMixta, r.magMagica, r.magTrampa];
      const sum = parts.reduce((a,b)=>a+b,0) || 1;
      const scaled = parts.map((n)=>Math.round((n/sum)*m));
      let rem = m - scaled.reduce((a,b)=>a+b,0);
      for(let i=scaled.length-1;i>=0 && rem!==0;i--){ scaled[i]+= rem>0?1:-1; rem += rem>0?-1:1; }
      return { ...r, magias: m, magCampo: scaled[0], magMixta: scaled[1], magMagica: scaled[2], magTrampa: scaled[3], monNormales: Math.min(mons, r.monNormales) };
    });
  }
  function setSpellPart(key: 'magCampo'|'magMixta'|'magMagica'|'magTrampa', val: number) {
    setRand((r) => {
      const v = Math.max(0, Math.min(r.magias, Math.round(val)));
      const keys: ('magCampo'|'magMixta'|'magMagica'|'magTrampa')[] = ['magCampo','magMixta','magMagica','magTrampa'];
      const others = keys.filter(k=>k!==key);
      let remaining = r.magias - v;
      const next: any = { ...r, [key]: v };
      const otherSum = others.reduce((a,k)=>a+(r[k] as number),0) || 1;
      for(const k of others){
        const share = Math.round(( (r[k] as number) / otherSum) * remaining);
        next[k]=share;
      }
      // fix rounding
      let cur = keys.reduce((a,k)=>a+(next[k] as number),0);
      let i=0; while(cur !== r.magias && i<20){ const k=others[i%others.length]; next[k]=Math.max(0,(next[k] as number)+(r.magias-cur>0?1:-1)); cur = keys.reduce((a,kk)=>a+(next[kk] as number),0); i++; }
      return next;
    });
  }
  function setRandMonNormales(v: number){
    setRand((r)=>{ const mons=r.total-r.magias; return { ...r, monNormales: Math.max(0, Math.min(mons, Math.round(v))) }; });
  }
  function setExtraPart(key:'extraXyz'|'extraSincro'|'extraLink', val:number){
    setRand((r)=>{
      const v=Math.max(0, Math.min(EXTRA_MAX, Math.round(val)));
      const keys: ('extraXyz'|'extraSincro'|'extraLink')[]=['extraXyz','extraSincro','extraLink'];
      const others=keys.filter(k=>k!==key);
      const next:any={...r,[key]:v};
      let remaining = EXTRA_MAX - v;
      const otherSum = others.reduce((a,k)=>a+(r[k] as number),0) || 1;
      for(const k of others){ next[k]=Math.round(((r[k] as number)/otherSum)*remaining); }
      let cur = keys.reduce((a,k)=>a+(next[k] as number),0);
      let i=0; while(cur !== EXTRA_MAX && i<20){ const k=others[i%others.length]; next[k]=Math.max(0,(next[k] as number)+(EXTRA_MAX-cur>0?1:-1)); cur = keys.reduce((a,kk)=>a+(next[kk] as number),0); i++; }
      return next;
    });
  }

  function ejecutarImportacion(r: ReturnType<typeof importarMazo>) {
    setPrincipal(r.principal);
    setExtra(r.extra);
    setPendiente(null);
    setTextoImport("");
    setModal(null);
    mostrar(
      r.avisos.length
        ? `Mazo importado con ${r.avisos.length} aviso(s). Revísalo antes de guardar.`
        : "Mazo importado. Listo para editar.",
      r.avisos.length ? "error" : "info"
    );
  }

  function validarImport() {
    const r = importarMazo(textoImport, catalogo);
    if (r.fatal) {
      mostrar(r.fatal, "error");
      return;
    }
    if (r.faltantes.length) {
      setPendiente(r);
      return;
    }
    ejecutarImportacion(r);
  }

  const exportado = exportarMazo(principal, extra);

  return (
    <div className="min-h-screen">
      <div className="relative mb-5 overflow-hidden border-2 border-black shadow-[7px_7px_0_#2A0F4A]">
        <img src="images/deck-hero.jpg" alt="" className="h-44 w-full object-cover object-center opacity-75 sm:h-52" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/75 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-end p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-4xl font-black italic leading-none text-paper sm:text-5xl">
                Constructor de mazos
              </h1>
              <p className="mt-1 font-ui text-xs uppercase tracking-[0.2em] text-gold tabnum">
                Mazo principal {principal.length}/{MAZO_MAX} · Extra {extra.length}/{EXTRA_MAX} · mínimo {MAZO_MIN}
              </p>
            </div>
            <Btn variante="ghost" onClick={volver}>
              ← Volver al menú
            </Btn>
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        {/* -------- colección -------- */}
        <section className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-3 border-2 border-ink3 bg-ink2 px-3 py-2">
            <span className="font-ui text-[11px] uppercase tracking-widest text-gold">
              Colección · {lista.length} visibles
            </span>
            <span className="font-ui text-[11px] uppercase tracking-widest text-paper/40">
              Click izq: ver carta · Click der: agregar/quitar del mazo</span>
            {baneadas.length > 0 && (
              <span className="font-ui text-[11px] uppercase tracking-widest text-tinta">
                {baneadas.length} carta(s) baneada(s) ocultas
              </span>
            )}
          </div>

          <BarraFiltros f={f} setF={setF} favoritas={favoritas} total={catalogo.length} mostrando={pag.mostradas} />

          {status === "error" && catalogo.length === 0 ? (
            <div className="panel px-6 py-14 text-center">
              <p className="font-display text-3xl font-black italic text-tinta">¡SIN CARTAS!</p>
              <p className="mt-2 font-ui uppercase tracking-wider text-paper/70">
                No se pudo cargar el CSV ni hay caché local
              </p>
            </div>
          ) : (
            <>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
              {pag.visibles.map((c) => {
                const n = nombre(c);
                const enExtra = esExtra(c);
                const cant = (enExtra ? cE.get(n) : cP.get(n)) || 0;
                return (
                  <div key={`${c.cardType}-${c.Numero}-${n}`} className="relative">
                    <CardTile
                      card={c}
                      onClick={() => setDetalle(c)}
                      onContext={(e) => {
                        e.preventDefault();
                        setMenuColeccion({ card: c, x: e.clientX, y: e.clientY });
                      }}
                      favorita={favoritas.includes(n)}
                      onFavorita={(e) => {
                        e.stopPropagation();
                        setFavoritas(
                          favoritas.includes(n)
                            ? favoritas.filter((x) => x !== n)
                            : [...favoritas, n]
                        );
                      }}
                      seleccionada={cant > 0}
                      className="aspect-[3/4] hover:-translate-y-1 hover:shadow-[6px_6px_0_#2A0F4A]"
                    />
                    {cant > 0 && (
                      <span className="absolute bottom-1 right-1 z-20 border-2 border-black bg-gold px-1.5 font-ui text-[11px] font-bold tabnum text-ink shadow-[2px_2px_0_#000]">
                        x{cant}
                      </span>
                    )}
                  </div>
                );
              })}
              {lista.length === 0 && (
                <p className="col-span-full py-12 text-center font-ui uppercase tracking-widest text-paper/50">
                  Ninguna carta coincide con esos filtros
                </p>
              )}
            </div>
            {pag.faltan > 0 && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={pag.cargarMas}
                  className="flex items-center gap-3 border-2 border-gold bg-ink2 px-8 py-3 font-ui text-sm font-bold uppercase tracking-widest text-gold hover:bg-gold hover:text-ink"
                >
                  <span className="font-display text-2xl font-black leading-none">+</span>
                  <span>Cargar {Math.min(pag.paso, pag.faltan)} cartas m&#225;s ({pag.mostradas} de {pag.total})</span>
                </button>
                <button
                  onClick={pag.cargarTodas}
                  className="flex items-center gap-2 border-2 border-ink3 bg-ink px-6 py-3 font-ui text-sm font-bold uppercase tracking-widest text-paper/80 hover:border-gold hover:text-gold"
                >
                  <span className="font-display text-xl font-black leading-none">&#187;</span>
                  <span>Cargar todas ({pag.total})</span>
                </button>
              </div>
            )}
            </>
          )}
        </section>

        {/* -------- mazo actual -------- */}
        <aside className="min-w-0">
          <div className="panel sticky top-4">
            <div className="flex items-center justify-between border-b-2 border-ink3 bg-ink px-3 py-2">
              <Rotulo className="text-gold">Mazo actual</Rotulo>
              <span
                className={`font-ui text-sm uppercase tracking-wider tabnum ${
                  principal.length >= MAZO_MIN && principal.length <= MAZO_MAX
                    ? "text-emerald-400"
                    : "text-tinta"
                }`}
              >
                {principal.length}/{MAZO_MIN} cartas
              </span>
            </div>

            <div className="max-h-[42vh] overflow-y-auto px-2 py-2">
              {principal.length === 0 && (
                <p className="px-2 py-6 text-center font-ui text-xs uppercase tracking-widest text-paper/40">
                  Vacío — agrega cartas desde la colección
                </p>
              )}
                            {Array.from(cP.entries()).map(([n, cant]) => {
                const c = idx.get(n);
                return (
                  <div
                    key={n}
                    className="flex items-center gap-2 border-b border-ink3/70 px-1.5 py-1.5 hover:bg-ink3/60"
                  >
                    <span className="h-6 w-2 shrink-0" style={{ background: c?.cardType === "monster" ? "#9C6F1E" : "#6B2FA8" }} />
                    <button className="min-w-0 flex-1 truncate text-left font-ui text-[13px] uppercase tracking-wide text-paper hover:text-gold" onClick={() => c && setDetalle(c)} title="Ver carta">
                      {n}
                    </button>
                    <div className="flex items-center gap-1">
                      <button className="border border-ink3 px-1.5 font-ui text-xs text-paper/80 hover:border-gold hover:text-gold" onClick={() => c && setCompleta(c)} title="Ver carta completa">⤢</button>
                      <button className="border border-ink3 px-1.5 font-ui text-xs text-paper/80 hover:border-gold hover:text-gold" onClick={() => quitar(n, false, false)} title="Quitar una">-</button>
                      <span className="w-6 text-center font-ui text-[13px] font-bold tabnum text-paper/80">x{cant}</span>
                      <button className="border border-ink3 px-1.5 font-ui text-xs text-paper/80 hover:border-gold hover:text-gold" onClick={() => c && agregar(c)} title="Agregar una">+</button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between border-y-2 border-ink3 bg-ink px-3 py-2">
              <Rotulo className="text-gold">Extra Deck</Rotulo>
              <span
                className={`font-ui text-sm uppercase tracking-wider tabnum ${
                  extra.length <= EXTRA_MAX ? "text-emerald-400" : "text-tinta"
                }`}
              >
                {extra.length}/{EXTRA_MAX} cartas
              </span>
            </div>
            <div className="max-h-[18vh] overflow-y-auto px-2 py-2">
              {extra.length === 0 && (
                <p className="px-2 py-4 text-center font-ui text-xs uppercase tracking-widest text-paper/40">
                  Vacío (0 es válido)
                </p>
              )}
                            {Array.from(cE.entries()).map(([n, cant]) => {
                const c = idx.get(n);
                return (
                  <div
                    key={n}
                    className="flex items-center gap-2 border-b border-ink3/70 px-1.5 py-1.5 hover:bg-ink3/60"
                  >
                    <span className="h-6 w-2 shrink-0 bg-violet" />
                    <button className="min-w-0 flex-1 truncate text-left font-ui text-[13px] uppercase tracking-wide text-paper hover:text-gold" onClick={() => c && setDetalle(c)} title="Ver carta">
                      {n}
                    </button>
                    <div className="flex items-center gap-1">
                      <button className="border border-ink3 px-1.5 font-ui text-xs text-paper/80 hover:border-gold hover:text-gold" onClick={() => c && setCompleta(c)} title="Ver carta completa">⤢</button>
                      <button className="border border-ink3 px-1.5 font-ui text-xs text-paper/80 hover:border-gold hover:text-gold" onClick={() => quitar(n, false, true)} title="Quitar una">-</button>
                      <span className="w-6 text-center font-ui text-[13px] font-bold tabnum text-paper/80">x{cant}</span>
                      <button className="border border-ink3 px-1.5 font-ui text-xs text-paper/80 hover:border-gold hover:text-gold" onClick={() => c && agregar(c)} title="Agregar una">+</button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2 p-3">
              {!validacion.ok && principal.length > 0 && (
                <ul className="border-2 border-tinta/70 bg-tinta/10 p-2">
                  {validacion.errores.slice(0, 4).map((e) => (
                    <li key={e} className="font-ui text-[11px] uppercase tracking-wide text-tinta">
                      ▲ {e}
                    </li>
                  ))}
                </ul>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Btn onClick={() => setModal("guardar")}>Guardar mazo</Btn>
                <Btn variante="ghost" onClick={() => { setPrincipal([]); setExtra([]); setMazoNombre(""); }}>
                  Limpiar
                </Btn>
                <Btn variante="violet" onClick={() => setShowAleatorio((v) => !v)}>
                  {showAleatorio ? "Cerrar generador" : "Mazo aleatorio"}
                </Btn>
                {showAleatorio && (
                  <div className="col-span-2 border-2 border-violet bg-ink p-3 space-y-3">
                    <p className="font-ui text-[11px] uppercase tracking-widest text-violet">Generador aleatorio personalizable</p>

                    <div>
                      <div className="flex justify-between font-ui text-[11px] uppercase tracking-wider text-paper/70">
                        <span>Total mazo principal: <b className="text-gold tabnum">{rand.total}</b></span>
                        <span>40 - 60</span>
                      </div>
                      <input type="range" min={40} max={60} value={rand.total} onChange={(e)=>setRandTotal(Number(e.target.value))} className="w-full" />
                      <div className="flex justify-between font-ui text-[10px] text-paper/50"><span>40</span><span>60</span></div>
                    </div>

                    <div>
                      <div className="flex justify-between font-ui text-[11px] uppercase tracking-wider text-paper/70">
                        <span>Magicas/Trampas: <b className="text-gold tabnum">{rand.magias}</b></span>
                        <span>Monstruos: <b className="text-gold tabnum">{rand.total - rand.magias}</b></span>
                      </div>
                      <input type="range" min={0} max={rand.total} value={rand.magias} onChange={(e)=>setRandMagias(Number(e.target.value))} className="w-full" />
                      <p className="font-ui text-[10px] text-paper/40">Mueve la barra: izquierda = mas monstruos, derecha = mas magicas.</p>
                    </div>

                    <div className="border border-ink3 p-2 space-y-2">
                      <p className="font-ui text-[10px] uppercase tracking-widest text-paper/60">Division de magicas ({rand.magias})</p>
                      {([['magCampo','Campo'],['magMixta','Mixta'],['magMagica','Magica'],['magTrampa','Trampa']] as const).map(([k,label])=> (
                        <label key={k} className="block">
                          <div className="flex justify-between font-ui text-[10px] uppercase text-paper/60"><span>{label}</span><span className="tabnum">{(rand as any)[k]}</span></div>
                          <input type="range" min={0} max={rand.magias} value={(rand as any)[k]} onChange={(e)=>setSpellPart(k as any, Number(e.target.value))} className="w-full" />
                        </label>
                      ))}
                    </div>

                    <div className="border border-ink3 p-2 space-y-2">
                      <p className="font-ui text-[10px] uppercase tracking-widest text-paper/60">Division de monstruos ({rand.total - rand.magias})</p>
                      <label className="block">
                        <div className="flex justify-between font-ui text-[10px] uppercase text-paper/60"><span>Normales</span><span className="tabnum">{rand.monNormales}</span></div>
                        <input type="range" min={0} max={Math.max(0, rand.total-rand.magias)} value={rand.monNormales} onChange={(e)=>setRandMonNormales(Number(e.target.value))} className="w-full" />
                      </label>
                      <div className="flex justify-between font-ui text-[10px] uppercase text-paper/60"><span>Cantantes</span><span className="tabnum">{Math.max(0, rand.total-rand.magias-rand.monNormales)}</span></div>
                    </div>

                    <div>
                      <p className="font-ui text-[10px] uppercase tracking-widest text-paper/60 mb-1">Pendulos</p>
                      <div className="flex flex-wrap gap-2">
                        {([['pocos','Pocos pendulos'],['normales','Normales pendulo'],['muchos','Muchos pendulos']] as const).map(([v,label])=> (
                          <button key={v} onClick={()=>setRand(r=>({...r, pendulos:v}))} className={`border-2 px-2 py-1 font-ui text-[10px] uppercase tracking-wider ${rand.pendulos===v? 'border-gold bg-gold text-ink':'border-ink3 text-paper/70 hover:border-gold'}`}>{label}</button>
                        ))}
                      </div>
                    </div>

                    <div className="border border-ink3 p-2 space-y-2">
                      <p className="font-ui text-[10px] uppercase tracking-widest text-paper/60">Extra Deck ({EXTRA_MAX})</p>
                      {([['extraXyz','XYZ'],['extraSincro','Sincro'],['extraLink','Link']] as const).map(([k,label])=> (
                        <label key={k} className="block">
                          <div className="flex justify-between font-ui text-[10px] uppercase text-paper/60"><span>{label}</span><span className="tabnum">{(rand as any)[k]}</span></div>
                          <input type="range" min={0} max={EXTRA_MAX} value={(rand as any)[k]} onChange={(e)=>setExtraPart(k as any, Number(e.target.value))} className="w-full" />
                        </label>
                      ))}
                      <p className="font-ui text-[10px] text-paper/40">Las barritas reparten los 15 huecos entre XYZ/Sincro/Link.</p>
                    </div>

                    <div className="space-y-2">
                      <p className="font-ui text-[10px] uppercase tracking-widest text-paper/60">Incluir tipos especiales</p>
                      <label className="flex items-start gap-2 font-ui text-[10px] uppercase tracking-wider text-paper/70"><input type="checkbox" checked={rand.incluirGemini} onChange={(e)=>setRand(r=>({...r,incluirGemini:e.target.checked}))} /><span>Gemini <span className="text-paper/40 normal-case">(pueden necesitar efecto/condicion para usarse bien)</span></span></label>
                      <label className="flex items-start gap-2 font-ui text-[10px] uppercase tracking-wider text-paper/70"><input type="checkbox" checked={rand.incluirRequiem} onChange={(e)=>setRand(r=>({...r,incluirRequiem:e.target.checked}))} /><span>Requiem <span className="text-tinta normal-case">(invocacion especial dificil; ver info de la carta)</span></span></label>
                      <label className="flex items-start gap-2 font-ui text-[10px] uppercase tracking-wider text-paper/70"><input type="checkbox" checked={rand.incluirFusiones} onChange={(e)=>setRand(r=>({...r,incluirFusiones:e.target.checked}))} /><span>Fusiones <span className="text-paper/40 normal-case">(requieren materiales/condicion; ver info)</span></span></label>
                      <label className="flex items-start gap-2 font-ui text-[10px] uppercase tracking-wider text-paper/70"><input type="checkbox" checked={rand.incluirHeaven} onChange={(e)=>setRand(r=>({...r,incluirHeaven:e.target.checked}))} /><span>Heaven <span className="text-tinta normal-case">(invocacion especial muy especifica; ver info de la carta)</span></span></label>
                      <p className="font-ui text-[10px] text-paper/45 normal-case">Para mas informacion de como invocar/usar una carta, haz click en su imagen y revisa su info.</p>
                      <p className="font-ui text-[10px] text-gold/70 normal-case">Nota: las cartas de Parte 0 nunca se incluyen en mazos aleatorios.</p>
                    </div>

                    <div className="flex gap-2">
                      <Btn variante="violet" onClick={() => generarAleatorio(rand)}>Generar con esta config</Btn>
                      <Btn variante="ghost" onClick={() => setRand({ ...RANDOM_DECK_DEFAULTS })}>Reset</Btn>
                    </div>
                  </div>
                )}
                <Btn variante="ghost" onClick={() => setModal("exportar")}>
                  📤 Exportar
                </Btn>
                <Btn variante="ghost" onClick={() => setModal("importar")}>
                  📥 Importar
                </Btn>
                <Btn
                  variante="ghost"
                  disabled={!validacion.ok}
                  onClick={() => {
                    if (!mazoNombre.trim()) {
                      setModal("guardar");
                      return;
                    }
                    seleccionar({
                      nombre: mazoNombre.trim(),
                      principal,
                      extra,
                      fecha: new Date().toISOString(),
                    });
                  }}
                >
                  Jugar con este
                </Btn>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* -------- mazos guardados -------- */}
      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between border-b-2 border-ink3 pb-2">
          <h2 className="font-display text-2xl font-black italic text-paper">Mazos guardados</h2>
          <span className="font-ui text-[11px] uppercase tracking-widest text-paper/50 tabnum">
            {decks.length}/{MAZOS_GUARDADOS_MAX}
          </span>
        </div>
        {decks.length === 0 ? (
          <p className="panel px-4 py-8 text-center font-ui uppercase tracking-widest text-paper/50">
            Aún no guardaste ningún mazo
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {decks.map((d) => (
              <div key={d.nombre} className={`panel p-3 ${activo?.nombre === d.nombre ? "panel-gold" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-ui text-lg font-bold uppercase tracking-wide text-paper">{d.nombre}</h3>
                  {activo?.nombre === d.nombre && (
                    <span className="bg-gold px-2 py-0.5 font-ui text-[10px] uppercase tracking-widest text-ink">
                      Activo
                    </span>
                  )}
                </div>
                <p className="mt-1 font-ui text-[11px] uppercase tracking-wider text-paper/50 tabnum">
                  Principal {d.principal.length} · Extra {d.extra.length} ·{" "}
                  {new Date(d.fecha).toLocaleDateString("es-ES")}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Btn variante="ghost" onClick={() => cargar(d)}>Cargar</Btn>
                  <Btn variante="ghost" onClick={() => eliminar(d)}>Eliminar</Btn>
                  <Btn onClick={() => seleccionar(d)}>Seleccionar para jugar</Btn>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* -------- menú click derecho colección -------- */}
      {menuColeccion && (() => {
        const c = menuColeccion.card;
        const n = nombre(c);
        const enExtra = esExtra(c);
        const cant = (enExtra ? cE.get(n) : cP.get(n)) || 0;
        const items: MenuItem[] = [
          { label: "Ver carta completa", onClick: () => setCompleta(c) },
          { label: "Ver información", onClick: () => setDetalle(c) },
          { sep: true, label: "", onClick: () => {} },
        ];
        if (cant < COPIAS_MAX) items.push({ label: "Agregar otra copia", onClick: () => agregar(c) });
        if (cant > 0) items.push({ label: "Quitar una copia", onClick: () => quitar(n, false, enExtra) });
        return (
          <ContextMenu
            x={menuColeccion.x}
            y={menuColeccion.y}
            items={items}
            onClose={() => setMenuColeccion(null)}
          />
        );
      })()}

      {/* -------- detalle de carta -------- */}
      {detalle && (
        <Modal titulo={nombre(detalle)} onClose={() => setDetalle(null)} ancho="max-w-2xl">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 font-ui text-[11px] uppercase tracking-wider text-paper/70">
              <span className="border border-ink3 px-2 py-1">{detalle.cardType === "monster" ? "Monstruo" : "Hechizo/Trampa"}</span>
              {detalle.Tipo && <span className="border border-ink3 px-2 py-1">{detalle.Tipo}</span>}
              {detalle.Subtipo && <span className="border border-ink3 px-2 py-1">{detalle.Subtipo}</span>}
              {detalle.Atributo && <span className="border border-ink3 px-2 py-1">{detalle.Atributo}</span>}
            </div>
            {esMonstruo(detalle) && (
              <div className="flex flex-wrap gap-4 font-ui text-sm uppercase tracking-wider text-gold tabnum">
                <span>Nivel/Rango/Link: {nivel(detalle) ?? "-"}</span>
                <span>ATQ: {atq(detalle) ?? "-"}</span>
                <span>DEF: {def(detalle) ?? "-"}</span>
                {esPendulo(detalle) && <span>Escala: {detalle.Escala || "-"}</span>}
              </div>
            )}
            {efecto(detalle) && (
              <div>
                <Rotulo className="text-gold">Efecto</Rotulo>
                <p className="mt-1 whitespace-pre-wrap font-body text-sm leading-relaxed text-paper/90">{efecto(detalle)}</p>
              </div>
            )}
            {esPendulo(detalle) && efectoPendulo(detalle) && (
              <div>
                <Rotulo className="text-gold">Efecto Péndulo</Rotulo>
                <p className="mt-1 whitespace-pre-wrap font-body text-sm leading-relaxed text-paper/90">{efectoPendulo(detalle)}</p>
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-2">
              <Btn variante="violet" onClick={() => setCompleta(detalle)}>Ver carta completa</Btn>
              <Btn onClick={() => { agregar(detalle); }}>Agregar al mazo</Btn>
              {((esExtra(detalle) ? cE.get(nombre(detalle)) : cP.get(nombre(detalle))) || 0) > 0 && (
                <Btn variante="ghost" onClick={() => quitar(nombre(detalle), false, esExtra(detalle))}>Quitar una copia</Btn>
              )}
            </div>
          </div>
        </Modal>
      )}

      {completa && <CardViewer card={completa} onClose={() => setCompleta(null)} />}

      {/* -------- avisos -------- */}
      {aviso && (
        <div
          className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 border-2 px-5 py-3 font-ui uppercase tracking-wider shadow-[6px_6px_0_#000] corta ${
            aviso.tono === "error" ? "border-tinta bg-tinta text-paper" : "border-black bg-gold text-ink"
          }`}
        >
          {aviso.texto}
        </div>
      )}

      {/* -------- modales -------- */}
      {modal === "guardar" && (
        <Modal titulo="Guardar mazo" onClose={() => setModal(null)} ancho="max-w-lg">
          <label className="block">
            <Rotulo className="text-paper/60">Nombre del mazo</Rotulo>
            <input
              autoFocus
              value={mazoNombre}
              onChange={(e) => setMazoNombre(e.target.value)}
              placeholder="Ej: Mazo de Jotaro"
              className="mt-1 w-full border-2 border-ink3 bg-ink px-3 py-2 text-paper outline-none focus:border-gold"
            />
          </label>
          <div className="mt-4 flex gap-2">
            <Btn onClick={guardar}>Guardar</Btn>
            <Btn variante="ghost" onClick={() => setModal(null)}>Cancelar</Btn>
          </div>
        </Modal>
      )}

      {modal === "exportar" && (
        <Modal titulo="Exportar mazo" onClose={() => setModal(null)}>
          <p className="mb-2 font-ui text-xs uppercase tracking-wider text-paper/60">
            Copia este texto y pásaselo a tu amigo para importarlo en su constructor.
          </p>
          <textarea
            readOnly
            value={exportado}
            onFocus={(e) => e.currentTarget.select()}
            className="h-72 w-full resize-none border-2 border-ink3 bg-ink p-3 font-mono text-sm text-paper outline-none focus:border-gold"
          />
          <div className="mt-3 flex gap-2">
            <Btn
              onClick={() => {
                navigator.clipboard?.writeText(exportado).then(
                  () => mostrar("Mazo copiado al portapapeles."),
                  () => mostrar("No se pudo copiar: selecciónalo manualmente.", "error")
                );
              }}
            >
              Copiar al portapapeles
            </Btn>
            <Btn variante="ghost" onClick={() => setModal(null)}>Cerrar</Btn>
          </div>
        </Modal>
      )}

      {modal === "importar" && (
        <Modal titulo="Importar mazo" onClose={() => { setModal(null); setPendiente(null); }}>
          {!pendiente ? (
            <>
              <p className="mb-2 font-ui text-xs uppercase tracking-wider text-paper/60">
                Pega el texto exportado por tu amigo.
              </p>
              <textarea
                value={textoImport}
                onChange={(e) => setTextoImport(e.target.value)}
                placeholder={"=== MAZO PRINCIPAL ===\nJonathan Joestar x2\nDio Brando x1\n\n=== EXTRA DECK ===\n(vacío)"}
                className="h-72 w-full resize-none border-2 border-ink3 bg-ink p-3 font-mono text-sm text-paper outline-none placeholder:text-paper/25 focus:border-gold"
              />
              <div className="mt-3 flex gap-2">
                <Btn onClick={validarImport}>Validar y cargar</Btn>
                <Btn variante="ghost" onClick={() => setModal(null)}>Cancelar</Btn>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="border-2 border-gold bg-gold/10 p-3">
                <p className="font-ui uppercase tracking-wider text-gold">
                  ⚠️ Las siguientes cartas no se encontraron en la base de datos:
                </p>
                <ul className="mt-2 max-h-40 overflow-y-auto">
                  {pendiente.faltantes.map((n) => (
                    <li key={n} className="font-ui text-sm uppercase text-paper">- {n}</li>
                  ))}
                </ul>
                <p className="mt-2 text-sm text-paper/70">
                  Esto puede ocurrir si las cartas fueron renombradas o eliminadas. ¿Deseas importar el
                  mazo sin estas cartas?
                </p>
              </div>
              <div className="flex gap-2">
                <Btn onClick={() => ejecutarImportacion(pendiente)}>Sí, importar sin ellas</Btn>
                <Btn variante="ghost" onClick={() => setPendiente(null)}>Cancelar</Btn>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}



