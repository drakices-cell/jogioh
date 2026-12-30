import React from "react";
import { Card, nombre } from "../lib/cards";
import { useLongPress } from "../lib/longpress";
import { ZonaId, ZONAS } from "../lib/config";
import { CardArt } from "./CardArt";

export type Posicion = "ATK" | "DEF";

export type Ficha = {
  uid: string;
  card: Card;
  zona: ZonaId;
  slot: number; // índice de casilla dentro de la zona (permite mover cartas)
  cara: boolean;
  pos: Posicion;
  atk: number | null;
  def: number | null;
  tapada?: boolean; // casilla tapada visualmente (oculta contenido al rival)
  bloqueo?: boolean; // marcador de casilla bloqueada (sin carta real)
  apiladas?: Ficha[]; // cartas debajo de esta (materias / pila), de abajo hacia arriba
};

export type Jugador = {
  id: string;
  nombre: string;
  equipo: 1 | 2 | null;
  lp: number;
  deck: Card[];
  mano: Card[];
  cementerio: Card[];
  destierro: Card[];
  extra: Card[];
  campo: Ficha[];
  fase: 1 | 2;
  robado: boolean;
};

export type Partida = {
  modo: "1v1" | "2v2";
  creador: string;
  orden: string[];
  turno: number;
  primeraRonda: boolean;
  equipo1: string[];
  equipo2: string[];
  teamLP: { 1: number; 2: number };
  jugadores: Record<string, Jugador>;
  iniciada: boolean;
};

export type Handlers = {
  onZonaClick: (z: ZonaId, slot: number) => void;
  onZonaContext: (z: ZonaId, slot: number, e: { clientX: number; clientY: number; preventDefault?: () => void }, ownerId?: string) => void;
  onFichaContext: (f: Ficha, e: { clientX: number; clientY: number; preventDefault?: () => void }, ownerId?: string) => void;
  onFichaClick: (f: Ficha) => void;
  onDrop: (z: ZonaId, slot: number, e: React.DragEvent) => void;
  onFichaDrop?: (f: Ficha, e: React.DragEvent) => void;
  seleccion: { origen: "mano" | "campo"; idx?: number; uid?: string } | null;
};

const COLS = "grid-cols-8";

function Celda({
  z,
  cant,
  onClick,
  onContext,
  onDrop,
  children,
  compacto,
  titulo,
}: {
  z: ZonaId;
  cant?: number;
  onClick?: () => void;
  onContext?: (e: { clientX: number; clientY: number; preventDefault?: () => void }) => void;
  onDrop?: (e: React.DragEvent) => void;
  children?: React.ReactNode;
  compacto?: boolean;
  titulo?: string;
}) {
  const lp = useLongPress({
    onLongPress: (p) => onContext?.({ clientX: p.clientX, clientY: p.clientY, preventDefault: () => {} }),
    onClick: onClick,
  });
  return (
    <div
      {...(onContext ? (lp as any) : (onClick ? { onClick } : {}))}
      onDragOver={onDrop ? (e) => e.preventDefault() : undefined}
      onDrop={onDrop ? (e) => { e.preventDefault(); onDrop(e); } : undefined}
      title={titulo ?? ZONAS[z]}
      className={`zone relative flex min-h-[4.5rem] items-center justify-center select-none ${compacto ? "min-h-[3.5rem]" : "min-h-[5.5rem]"}`}
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", touchAction: "manipulation" } as any}
    >
      {cant === undefined ? (
        <span className="zone-label">{ZONAS[z]}</span>
      ) : (
        <>
          <span className="zone-label absolute left-1 top-0.5">{ZONAS[z]}</span>
          {cant !== undefined && (
            <span className="font-ui text-sm font-bold tabnum text-paper/80">{cant}</span>
          )}
        </>
      )}
      {children}
    </div>
  );
}

function CartaEnCampo({
  f,
  compacto,
  onContext,
  onClick,
  draggable,
  onDragStart,
  onDrop,
}: {
  f: Ficha;
  compacto: boolean;
  onContext: (e: { clientX: number; clientY: number; preventDefault?: () => void }) => void;
  onClick: () => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}) {
  const rotada = f.pos === "DEF" && (f.zona === "Mo" || f.zona === "Me");
  const lp = useLongPress({
    onLongPress: (p) => onContext({ clientX: p.clientX, clientY: p.clientY, preventDefault: () => {} }),
    onClick,
  });
  const apiladas = f.apiladas || [];
  return (
    <div
      {...(lp as any)}
      onPointerDown={(e: React.PointerEvent) => { e.stopPropagation(); (lp as any).onPointerDown(e); }}
      onPointerUp={(e: React.PointerEvent) => { e.stopPropagation(); (lp as any).onPointerUp(e); }}
      onContextMenu={(e: React.MouseEvent) => { e.stopPropagation(); (lp as any).onContextMenu(e); }}
      draggable={draggable}
      onDragStart={(e) => {
        (lp as any).onDragStart?.(e);
        if (!e.defaultPrevented) {
          e.dataTransfer?.setData("text/plain", `f:${f.uid}`);
          e.dataTransfer && (e.dataTransfer.effectAllowed = "move");
          onDragStart?.(e);
        }
      }}
      onDragOver={onDrop ? (e) => { e.preventDefault(); e.stopPropagation(); } : undefined}
      onDrop={onDrop ? (e) => { e.preventDefault(); e.stopPropagation(); onDrop(e); } : undefined}
      title={f.tapada
        ? "Casilla tapada (click para ver)"
        : apiladas.length
          ? `${nombre(f.card)} · ${apiladas.length} carta(s) debajo (click para ver la pila)`
          : f.cara ? `${nombre(f.card)} - ${f.pos}` : "Carta boca abajo"}
      className={`absolute inset-0.5 origin-center transition-transform select-none ${
        rotada ? "rotate-90 scale-[0.72]" : ""
      }`}
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", touchAction: "manipulation" } as any}
    >
      {apiladas.slice(-3).map((m, i) => (
        <div
          key={m.uid || i}
          className={`pointer-events-none absolute inset-0 border shadow-[1px_1px_0_rgba(0,0,0,.8)] ${
            m.tapada || !m.cara ? "card-back" : "border-gold/70 bg-[#232033]"
          }`}
          style={{
            transform: `translate(${-2 - (i + 1) * 3}px, ${2 + (i + 1) * 3}px)`,
            zIndex: i + 1,
          }}
        />
      ))}
      <div className="relative z-10 h-full w-full">
        {f.tapada ? (
          <div className="relative flex h-full w-full items-center justify-center border-2 border-paper/20 bg-[#0b0b10] shadow-[2px_2px_0_rgba(0,0,0,.8)]">
            <div className="absolute inset-1 border border-paper/10" />
            <span className="font-ui text-[9px] font-bold uppercase tracking-widest text-paper/25">tapada</span>
          </div>
        ) : f.cara ? (
          <div className="card-face flex h-full w-full flex-col justify-between shadow-[2px_2px_0_rgba(0,0,0,.6)]">
            <div className="h-1 w-full bg-violetdk" />
            <div className="px-1 text-center font-ui font-bold uppercase leading-[1.02] text-ink line-clamp-3"
              style={{ fontSize: compacto ? 6.5 : 9 }}
            >
              {nombre(f.card)}
            </div>
            {f.atk !== null || f.def !== null ? (
              <div
                className="pb-0.5 text-center font-ui font-bold tabnum text-ink/80"
                style={{ fontSize: compacto ? 6 : 8 }}
              >
                {f.atk ?? "?"}/{f.def ?? "?"}
              </div>
            ) : (
              <div className="pb-0.5 text-center font-ui text-ink/50" style={{ fontSize: compacto ? 6 : 8 }}>
                {f.zona}
              </div>
            )}
          </div>
        ) : (
          <div className="card-back h-full w-full shadow-[2px_2px_0_rgba(0,0,0,.6)]" />
        )}
      </div>
      {apiladas.length > 0 && (
        <span className="pointer-events-none absolute -right-1 -top-1 z-20 border border-ink bg-gold px-1 font-ui text-[9px] font-black leading-tight text-ink tabnum shadow-[1px_1px_0_#000]">
          ×{apiladas.length}
        </span>
      )}
    </div>
  );
}

export function TableroJugador({
  j: jRaw,
  lado,
  compacto = false,
  h: hBase,
  esTurno,
  lpTexto,
  equipo,
}: {
  j: Jugador;
  lado: "arriba" | "abajo";
  compacto?: boolean;
  h: Handlers & { yoId?: string };
  esTurno: boolean;
  lpTexto: string;
  equipo?: 1 | 2 | null;
}) {
  // Normaliza datos incompletos para que un mensaje viejo nunca rompa el render.
  const j: Jugador = {
    ...(jRaw || ({} as Jugador)),
    mano: Array.isArray(jRaw?.mano) ? jRaw.mano : [],
    deck: Array.isArray(jRaw?.deck) ? jRaw.deck : [],
    campo: Array.isArray(jRaw?.campo) ? jRaw.campo : [],
    cementerio: Array.isArray(jRaw?.cementerio) ? jRaw.cementerio : [],
    destierro: Array.isArray(jRaw?.destierro) ? jRaw.destierro : [],
    extra: Array.isArray(jRaw?.extra) ? jRaw.extra : [],
  };
  // En el tablero de un rival no se mueven cartas, pero sí se puede tapar una casilla.
  const soyDuenio = hBase.yoId === j.id;
  const h: Handlers = soyDuenio
    ? {
        ...hBase,
        onZonaContext: (z, slot, e) => hBase.onZonaContext(z, slot, e, j.id),
        onFichaContext: (f, e) => hBase.onFichaContext(f, e, j.id),
      }
    : {
        ...hBase,
        onZonaClick: () => {},
        onZonaContext: (z, slot, e) => hBase.onZonaContext(z, slot, e, j.id),
        onFichaContext: (f, e) => hBase.onFichaContext(f, e, j.id),
        onDrop: () => {},
        onFichaDrop: () => {},
      };
  const enSlot = (z: ZonaId, slot: number) => j.campo.find((f) => f.zona === z && (f.slot ?? -1) === slot);
  const onZone = (z: ZonaId, slot: number, titulo?: string) => ({
    z,
    compacto,
    titulo,
    onClick: () => h.onZonaClick(z, slot),
    onContext: (e: { clientX: number; clientY: number; preventDefault?: () => void }) => h.onZonaContext(z, slot, e),
    onDrop: (e: React.DragEvent) => h.onDrop(z, slot, e),
  });
  const fichaProps = (f: Ficha) => ({
    f,
    compacto,
    draggable: soyDuenio,
    onDragStart: (e: React.DragEvent) => { e.dataTransfer?.setData("text/plain", `f:${f.uid}`); if (e.dataTransfer) e.dataTransfer.effectAllowed = "move"; },
    onContext: (e: { clientX: number; clientY: number; preventDefault?: () => void }) => h.onFichaContext(f, e),
    onClick: () => h.onFichaClick(f),
    onDrop: (e: React.DragEvent) => h.onFichaDrop?.(f, e),
  });

const cabecera = (
    <div className="mb-1 flex items-center gap-2 border-b-2 border-ink3 pb-1">
      <span
        className={`h-2.5 w-2.5 shrink-0 ${
          equipo === 1 ? "bg-hielo" : equipo === 2 ? "bg-tinta" : "bg-gold"
        }`}
      />
      <span
        className={`truncate font-ui text-sm font-bold uppercase tracking-wider ${
          esTurno ? "text-gold" : "text-paper/85"
        }`}
      >
        {j.nombre}
      </span>
      {esTurno && (
        <span className="bg-gold px-1.5 font-ui text-[9px] font-bold uppercase tracking-widest text-ink">
          turno
        </span>
      )}
      <span className="ml-auto font-display text-lg font-black tabnum leading-none text-gold golpe">
        {lpTexto}
      </span>
      <span className="font-ui text-[10px] uppercase tracking-widest text-paper/45 tabnum">
        {j.deck.length}DK · {j.mano.length}MC
      </span>
    </div>
  );

  const manoOculta = (
    <div className="mb-1 flex gap-[3px]">
      {Array.from({ length: j.mano.length }).map((_, i) => (
        <div key={i} className="card-back h-8 w-5 border shadow-[1px_1px_0_#000]" />
      ))}
      {j.mano.length === 0 && (
        <span className="font-ui text-[10px] uppercase tracking-widest text-paper/30">sin cartas</span>
      )}
    </div>
  );

  const filaOuter = (
    <div className={`grid ${COLS} gap-1`}>
      <Celda {...onZone("CE", 0, "Cementerio - click para abrir")} cant={j.cementerio.length} />
      <Celda {...onZone("Pe", 0, "Zona Pendulo - solo cartas Pendulo")}>
        {enSlot("Pe", 0) && <CartaEnCampo {...fichaProps(enSlot("Pe", 0)!)} />}
      </Celda>
      {[0, 1, 2, 3].map((i) => (
        <Celda key={i} {...onZone("Ma", i, "Zona Magica/Trampa")}>
          {enSlot("Ma", i) && <CartaEnCampo {...fichaProps(enSlot("Ma", i)!)} />}
        </Celda>
      ))}
      <Celda {...onZone("Pe", 1, "Zona Pendulo - solo cartas Pendulo")}>
        {enSlot("Pe", 1) && <CartaEnCampo {...fichaProps(enSlot("Pe", 1)!)} />}
      </Celda>
      <Celda {...onZone("DK", 0, "Deck - click: robar / click derecho: buscar/barajar")} cant={j.deck.length} />
    </div>
  );

  const filaInner = (
    <div className={`grid ${COLS} gap-1`}>
      <Celda {...onZone("DC", 0, "Destierro - click para abrir")} cant={j.destierro.length} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Celda key={i} {...onZone("Mo", i, "Zona Monstruo")}>
          {enSlot("Mo", i) && <CartaEnCampo {...fichaProps(enSlot("Mo", i)!)} />}
        </Celda>
      ))}
      <Celda {...onZone("ED", 0, "Extra Deck - click para abrir")} cant={j.extra.length} />
    </div>
  );

  const filaCentro = (
    <div className="relative">
      <div className={`grid ${COLS} gap-1`}>
        <div />
        <div />
        <Celda {...onZone("Me", 0, "Monstruo Extra")}>
          {enSlot("Me", 0) && <CartaEnCampo {...fichaProps(enSlot("Me", 0)!)} />}
        </Celda>
        <div />
        <div />
        <Celda {...onZone("Me", 1, "Monstruo Extra")}>
          {enSlot("Me", 1) && <CartaEnCampo {...fichaProps(enSlot("Me", 1)!)} />}
        </Celda>
        <div />
        <div />
      </div>
      {/* Carta Campo centrada entre las dos zonas Extra */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="pointer-events-auto" style={{ width: "calc((100% - 1.75rem) / 8)" }}>
          <Celda {...onZone("C", 0, "Carta Campo")}>
            {enSlot("C", 0) && <CartaEnCampo {...fichaProps(enSlot("C", 0)!)} />}
          </Celda>
        </div>
      </div>
    </div>
  );

  return (
    <div
      data-owner={j.id}
      className={`relative border-2 p-2 ${
        esTurno ? "border-gold bg-gold/[0.05]" : "border-ink3 bg-ink/70"
      } halftone`}
      style={{
        backgroundImage: "url(images/playmat.jpg)",
        backgroundSize: "cover",
        backgroundPosition: "center",
        maxWidth: compacto ? 560 : 780,
        minWidth: compacto ? 330 : 480,
        margin: "0 auto",
      }}
    >
      <div className="absolute inset-0 bg-ink/70" />
      <div className="relative space-y-1">
        {lado === "arriba" && cabecera}
        {lado === "arriba" && manoOculta}
        {lado === "arriba" ? (
          <>
            {filaOuter}
            {filaInner}
            {filaCentro}
          </>
        ) : (
          <>
            {filaCentro}
            {filaInner}
            {filaOuter}
            {cabecera}
          </>
        )}
      </div>
    </div>
  );
}

/* ---------- mano del jugador local ---------- */
export function Mano({
  mano,
  onContext,
  onDragStart,
  seleccion,
  onSeleccionar,
}: {
  mano: Card[];
  onContext: (idx: number, e: { clientX: number; clientY: number; preventDefault?: () => void }) => void;
  onDragStart: (idx: number, e: React.DragEvent) => void;
  seleccion: number | null;
  onSeleccionar: (idx: number) => void;
}) {
  if (!mano.length)
    return (
      <div className="flex h-24 items-center justify-center border-2 border-dashed border-ink3 bg-ink/70">
        <span className="font-ui uppercase tracking-[0.25em] text-paper/40">Tu mano está vacía</span>
      </div>
    );
  return (
    <div className="flex items-end justify-center gap-1 overflow-x-auto px-2 pt-6">
      {mano.map((c, i) => (
        <HandCard
          key={`${nombre(c)}-${i}`}
          c={c}
          i={i}
          seleccionada={seleccion === i}
          onSeleccionar={onSeleccionar}
          onContext={onContext}
          onDragStart={onDragStart}
        />
      ))}
    </div>
  );
}

function HandCard({ c, i, seleccionada, onSeleccionar, onContext, onDragStart }: {
  c: Card; i: number; seleccionada: boolean;
  onSeleccionar: (i: number) => void;
  onContext: (idx: number, e: { clientX: number; clientY: number; preventDefault?: () => void }) => void;
  onDragStart: (idx: number, e: React.DragEvent) => void;
}) {
  const lp = useLongPress({
    onLongPress: (p) => onContext(i, { clientX: p.clientX, clientY: p.clientY, preventDefault: () => {} }),
    onClick: () => onSeleccionar(i),
  });
  return (
    <div
      {...(lp as any)}
      draggable
      onDragStart={(e) => { (lp as any).onDragStart?.(e); if (!e.defaultPrevented) onDragStart(i, e); }}
      title={nombre(c)}
      className={`relative h-32 w-24 shrink-0 cursor-grab border-2 border-black bg-black/30 shadow-[4px_4px_0_rgba(0,0,0,.45)] transition-transform duration-150 sm:h-40 sm:w-[116px] ${
        seleccionada ? "-translate-y-4 ring-2 ring-gold" : "hover:-translate-y-3"
      }`}
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", touchAction: "manipulation" } as any}
    >
      <div className="pointer-events-none h-full w-full">
        <CardArt card={c} />
      </div>
    </div>
  );
}
