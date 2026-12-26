import { useMemo, useState } from "react";
import { BarraFiltros, aplicarFiltros, FILTROS_INICIALES, Filtros } from "../components/Filters";
import { CardViewer } from "../components/CardViewer";
import { Btn, Cabecera, CardTile, ContextMenu, Estrella, Modal, Rotulo, type MenuItem } from "../components/ui";
import {
  Card,
  atq,
  def,
  efecto,
  efectoPendulo,
  esExtra,
  esMonstruo,
  esPendulo,
  escala,
  nivel,
  nombre,
  useCards,
} from "../lib/cards";
import { alternarFavorito, getFavoritos } from "../lib/store";
import { useCargaProgresiva } from "../lib/useCargaProgresiva";

export default function Gallery({ volver }: { volver: () => void }) {
  const { cards, status, timestamp, total } = useCards();
  const [f, setF] = useState<Filtros>(FILTROS_INICIALES);
  const [favoritas, setFavoritas] = useState<string[]>(() => getFavoritos());
  const [abierta, setAbierta] = useState<Card | null>(null);
  const [completa, setCompleta] = useState<Card | null>(null);
  const [menu, setMenu] = useState<{ card: Card; x: number; y: number } | null>(null);

  const lista = useMemo(() => aplicarFiltros(cards, f, favoritas), [cards, f, favoritas]);
  const pag = useCargaProgresiva(lista, f, 20);

  const toggleFav = (n: string) => setFavoritas([...alternarFavorito(n)]);

  return (
    <div className="min-h-screen">
      <Cabecera
        titulo="Todas las cartas"
        bajada={`Catálogo completo · ${total} cartas en base`}
        derecha={
          <div className="flex items-center gap-3">
            <span className="font-ui text-[11px] uppercase tracking-widest text-paper/50">
              {status === "ok"
                ? `CSV en vivo · ${new Date(timestamp).toLocaleString("es-ES")}`
                : status === "cache"
                  ? "Caché local (sin conexión al CSV)"
                  : status === "cargando"
                    ? "Cargando CSV…"
                    : "Sin datos"}
            </span>
            <Btn variante="ghost" onClick={volver}>
              ← Volver al menú
            </Btn>
          </div>
        }
      />

      <BarraFiltros f={f} setF={setF} favoritas={favoritas} total={total} mostrando={pag.mostradas} />

      {lista.length === 0 ? (
        <div className="panel flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
          <span className="sfx font-display text-5xl font-black italic text-gold/70">¡SILENCIO!</span>
          <p className="font-ui uppercase tracking-[0.2em] text-paper/70">
            Ninguna carta coincide con esos filtros
          </p>
          <Btn onClick={() => setF({ ...FILTROS_INICIALES })}>Limpiar filtros</Btn>
        </div>
      ) : (
        <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {pag.visibles.map((c) => (
            <CardTile
              key={`${c.cardType}-${c.Numero}-${nombre(c)}`}
              card={c}
              favorita={favoritas.includes(nombre(c))}
              onFavorita={(e) => {
                e.stopPropagation();
                toggleFav(nombre(c));
              }}
              onClick={() => setAbierta(c)}
              onContext={(e) => {
                e.preventDefault();
                setMenu({ card: c, x: e.clientX, y: e.clientY });
              }}
              className="aspect-[3/4] hover:-translate-y-1 hover:shadow-[6px_6px_0_#2A0F4A]"
            />
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {pag.faltan > 0 ? (
            <>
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
            </>
          ) : pag.total > pag.paso ? (
            <p className="font-ui text-[11px] uppercase tracking-widest text-paper/40">
              Todas las cartas cargadas ({pag.total})
            </p>
          ) : null}
        </div>
        </>
      )}

      {abierta && (
        <Detalle
          card={abierta}
          favorita={favoritas.includes(nombre(abierta))}
          onFav={() => toggleFav(nombre(abierta))}
          onVerCompleta={() => setCompleta(abierta)}
          onClose={() => setAbierta(null)}
        />
      )}

      {menu && (() => {
        const c = menu.card;
        const fav = favoritas.includes(nombre(c));
        const items: MenuItem[] = [
          { label: "Ver carta completa", onClick: () => setCompleta(c) },
          { label: "Ver información", onClick: () => setAbierta(c) },
          { sep: true, label: "", onClick: () => {} },
          { label: fav ? "Quitar de favoritas" : "Marcar como favorita", onClick: () => toggleFav(nombre(c)) },
        ];
        return <ContextMenu x={menu.x} y={menu.y} items={items} onClose={() => setMenu(null)} />;
      })()}

      {completa && <CardViewer card={completa} onClose={() => setCompleta(null)} />}
    </div>
  );
}

function Detalle({
  card,
  favorita,
  onFav,
  onVerCompleta,
  onClose,
}: {
  card: Card;
  favorita: boolean;
  onFav: () => void;
  onVerCompleta: () => void;
  onClose: () => void;
}) {
  const a = atq(card);
  const d = def(card);
  const nv = nivel(card);
  const es = escala(card);
  const filas: [string, string][] = [
    ["Tipo", card.Tipo || "—"],
    ["Subtipo", card.Subtipo || "—"],
    ["Parte", card.Parte || "—"],
    ["Péndulo", card.Pendulo || "—"],
    ["Ubicación", esExtra(card) ? "Extra Deck" : "Mazo principal"],
  ];
  if (esMonstruo(card)) {
    filas.push(["ATQ", a !== null ? String(a) : "—"]);
    filas.push(["DEF", d !== null ? String(d) : "—"]);
    filas.push(["Nivel / Rango / Link", nv !== null ? String(nv) : "—"]);
    if (es !== null) filas.push(["Escala", String(es)]);
  }
  if (card.Baneada) filas.push(["Baneada", card.Baneada]);

  return (
    <Modal titulo={nombre(card)} onClose={onClose} ancho="max-w-2xl">
      <div className="flex flex-col gap-4 md:flex-row">
        <div className="w-full shrink-0 md:w-44">
          <CardTile card={card} onClick={onVerCompleta} className="aspect-[3/4] cursor-pointer" />
          <div className="mt-3 flex items-center gap-2 border-2 border-ink3 bg-ink px-3 py-2">
            <Estrella activa={favorita} onClick={onFav} size={22} />
            <span className="font-ui text-xs uppercase tracking-wider text-paper/70">
              {favorita ? "En favoritas" : "Marcar favorita"}
            </span>
          </div>
          <Btn variante="violet" className="mt-2 w-full" onClick={onVerCompleta}>
            Ver carta completa
          </Btn>
        </div>

        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-b border-ink3 pb-3">
            {filas.map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-2 border-b border-dotted border-ink3/80 py-0.5">
                <Rotulo className="text-paper/50">{k}</Rotulo>
                <span className="text-right font-ui text-sm uppercase tracking-wide text-gold tabnum">{v}</span>
              </div>
            ))}
          </div>

          <div className="mt-3">
            <Rotulo className="text-paper/50">Efecto</Rotulo>
            <p className="mt-1 max-h-52 overflow-y-auto pr-1 text-sm leading-relaxed text-paper/90">
              {efecto(card) || "Sin texto de efecto en la hoja de cálculo."}
            </p>
          </div>

          {esPendulo(card) && (
            <div className="mt-3 border-l-4 border-violet bg-violetdk/50 p-3">
              <Rotulo className="text-violet-200">Efecto Péndulo</Rotulo>
              <p className="mt-1 text-sm leading-relaxed text-paper/90">
                {efectoPendulo(card) || "—"}
              </p>
            </div>
          )}

          <p className="mt-4 font-ui text-[11px] uppercase tracking-wider text-paper/40">
            Los efectos son solo texto: en esta beta nada se resuelve solo. Se ejecuta a mano.
          </p>
        </div>
      </div>
    </Modal>
  );
}
