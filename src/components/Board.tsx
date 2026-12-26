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
  cara: boolean;
  pos: Posicion;
  atk: number | null;
  def: number | null;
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
  onZonaClick: (z: ZonaId) => void;
  onZonaContext: (z: ZonaId, e: { clientX: number; clientY: number; preventDefault?: () => void }) => void;
  onFichaContext: (f: Ficha, e: { clientX: number; clientY: number; preventDefault?: () => void }) => void;
  onFichaClick: (f: Ficha) => void;
  onDrop: (z: ZonaId, e: React.DragEvent) => void;
  seleccion: { origen: "mano"; idx: number } | null;
  onFichaDrop: (f: Ficha, e: React.DragEvent) => void;
};

const COLS = "grid-cols-8";

function Celda({
  z,
  cant,
  onClick,
  onContext,
  children,
  compacto,
  titulo,
}: {
  z: ZonaId;
  cant?: number;
  onClick?: () => void;
  onContext?: (e: { clientX: number; clientY: number; preventDefault?: () => void }) => void;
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
      {...(onContext ? (lp as any) : { onClick })}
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
}: {
  f: Ficha;
  compacto: boolean;
  onContext: (e: { clientX: number; clientY: number; preventDefault?: () => void }) => void;
  onClick: () => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
}) {
  const rotada = f.pos === "DEF" && (f.zona === "Mo" || f.zona === "Me");
  const lp = useLongPress({
    onLongPress: (p) => onContext({ clientX: p.clientX, clientY: p.clientY, preventDefault: () => {} }),
    onClick,
  });
  return (
    <div
      {...(lp as any)}
      draggable={draggable}
      onDragStart={(e) => { (lp as any).onDragStart?.(e); if (!e.defaultPrevented) onDragStart?.(e); }}
      title={f.cara ? `${nombre(f.card)} - ${f.pos}` : "Carta boca abajo"}
      className={`absolute inset-0.5 origin-center transition-transform select-none ${
        rotada ? "rotate-90 scale-[0.72]" : ""
      }`}
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", touchAction: "manipulation" } as any}
    >
      {f.cara ? (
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
  // En el tablero de un rival ninguna acción local tiene efecto sobre él.
  const h: Handlers =
    hBase.yoId === j.id
      ? hBase
      : { ...hBase, onZonaClick: () => {}, onZonaContext: () => {} };
  const enZona = (z: ZonaId) => j.campo.filter((f) => f.zona === z);
  const una = (z: ZonaId, i = 0) => enZona(z)[i];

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
      <Celda z="CE" cant={j.cementerio.length} compacto={compacto}
        titulo="Cementerio — click para abrir"
        onClick={() => h.onZonaClick("CE")}
        onContext={(e) => h.onZonaContext("CE", e)} />
      <Celda
        z="Pe"
        compacto={compacto}
        titulo="Zona Péndulo — solo cartas Péndulo"
        onClick={() => h.onZonaClick("Pe")}
        onContext={(e) => h.onZonaContext("Pe", e)}
      >
        {una("Pe", 0) && (
          <CartaEnCampo f={una("Pe", 0)!} compacto={compacto}
            onContext={(e) => h.onFichaContext(una("Pe", 0)!, e)}
            onClick={() => h.onFichaClick(una("Pe", 0)!)} />
        )}
      </Celda>
      {[0, 1, 2, 3].map((i) => (
        <Celda key={i} z="Ma" compacto={compacto} titulo="Zona Mágica/Trampa"
          onClick={() => h.onZonaClick("Ma")}
          onContext={(e) => h.onZonaContext("Ma", e)}>
          {una("Ma", i) && (
            <CartaEnCampo f={una("Ma", i)!} compacto={compacto}
              onContext={(e) => h.onFichaContext(una("Ma", i)!, e)}
              onClick={() => h.onFichaClick(una("Ma", i)!)} />
          )}
        </Celda>
      ))}
      <Celda
        z="Pe"
        compacto={compacto}
        titulo="Zona Péndulo — solo cartas Péndulo"
        onClick={() => h.onZonaClick("Pe")}
        onContext={(e) => h.onZonaContext("Pe", e)}
      >
        {una("Pe", 1) && (
          <CartaEnCampo f={una("Pe", 1)!} compacto={compacto}
            onContext={(e) => h.onFichaContext(una("Pe", 1)!, e)}
            onClick={() => h.onFichaClick(una("Pe", 1)!)} />
        )}
      </Celda>
      <Celda z="DK" cant={j.deck.length} compacto={compacto}
        titulo="Deck — click: robar · click derecho: buscar/barajar"
        onClick={() => h.onZonaClick("DK")}
        onContext={(e) => h.onZonaContext("DK", e)} />
    </div>
  );

  const filaInner = (
    <div className={`grid ${COLS} gap-1`}>
      <Celda z="DC" cant={j.destierro.length} compacto={compacto}
        titulo="Destierro — click para abrir"
        onClick={() => h.onZonaClick("DC")}
        onContext={(e) => h.onZonaContext("DC", e)} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Celda key={i} z="Mo" compacto={compacto} titulo="Zona Monstruo"
          onClick={() => h.onZonaClick("Mo")}
          onContext={(e) => h.onZonaContext("Mo", e)}>
          {una("Mo", i) && (
            <CartaEnCampo f={una("Mo", i)!} compacto={compacto}
              onContext={(e) => h.onFichaContext(una("Mo", i)!, e)}
              onClick={() => h.onFichaClick(una("Mo", i)!)} />
          )}
        </Celda>
      ))}
      <Celda z="ED" cant={j.extra.length} compacto={compacto}
        titulo="Extra Deck — click para abrir"
        onClick={() => h.onZonaClick("ED")}
        onContext={(e) => h.onZonaContext("ED", e)} />
    </div>
  );

  const filaCentro = (
    <div className="relative">
      <div className={`grid ${COLS} gap-1`}>
        <div />
        <div />
        <Celda z="Me" compacto={compacto} titulo="Monstruo Extra">
          {una("Me", 0) && (
            <CartaEnCampo f={una("Me", 0)!} compacto={compacto}
              onContext={(e) => h.onFichaContext(una("Me", 0)!, e)}
              onClick={() => h.onFichaClick(una("Me", 0)!)} />
          )}
        </Celda>
        <div />
        <div />
        <Celda z="Me" compacto={compacto} titulo="Monstruo Extra">
          {una("Me", 1) && (
            <CartaEnCampo f={una("Me", 1)!} compacto={compacto}
              onContext={(e) => h.onFichaContext(una("Me", 1)!, e)}
              onClick={() => h.onFichaClick(una("Me", 1)!)} />
          )}
        </Celda>
        <div />
        <div />
      </div>
      {/* Carta Campo centrada entre las dos zonas Extra */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="pointer-events-auto" style={{ width: "calc((100% - 1.75rem) / 8)" }}>
          <Celda z="C" compacto={compacto} titulo="Carta Campo"
            onClick={() => h.onZonaClick("C")}
            onContext={(e) => h.onZonaContext("C", e)}>
            {una("C", 0) && (
              <CartaEnCampo f={una("C", 0)!} compacto={compacto}
                onContext={(e) => h.onFichaContext(una("C", 0)!, e)}
                onClick={() => h.onFichaClick(una("C", 0)!)} />
            )}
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
