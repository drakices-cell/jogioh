import React, { useEffect, useRef, useState } from "react";
import { Card, nombre } from "../lib/cards";
import { useLongPress } from "../lib/longpress";
import { CardArt } from "./CardArt";

/* ---------------- Marca (SVG original) ---------------- */
export function Marca({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-label="JO-GI-OH">
      <defs>
        <linearGradient id="oro" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F6DFA0" />
          <stop offset="55%" stopColor="#E8B33C" />
          <stop offset="100%" stopColor="#9C6F1E" />
        </linearGradient>
      </defs>
      {/* estrella de 8 puntas */}
      <path
        d="M50 2 L61 30 L90 20 L72 45 L98 60 L68 63 L74 94 L50 74 L26 94 L32 63 L2 60 L28 45 L10 20 L39 30 Z"
        fill="url(#oro)"
        stroke="#0B0A0C"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* diamante central con la J */}
      <path d="M50 26 L70 50 L50 74 L30 50 Z" fill="#2A0F4A" stroke="#0B0A0C" strokeWidth="3" />
      <path
        d="M56 38 L56 58 Q56 64 48 64 Q41 64 41 57"
        fill="none"
        stroke="#F2EDE3"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx="50" cy="50" r="3" fill="#E8B33C" />
    </svg>
  );
}

/* ---------------- Botón ---------------- */
export function Btn({
  children,
  onClick,
  variante = "gold",
  className = "",
  disabled,
  title,
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variante?: "gold" | "ghost" | "violet";
  className?: string;
  disabled?: boolean;
  title?: string;
  type?: "button" | "submit";
}) {
  const v = variante === "gold" ? "btn-gold" : variante === "violet" ? "btn-violet" : "btn-ghost";
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`btn ${v} ${className}`}
    >
      {children}
    </button>
  );
}

/* ---------------- Etiqueta / rótulo ---------------- */
export function Rotulo({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`font-ui uppercase tracking-[0.18em] text-[11px] ${className}`}>{children}</span>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({
  titulo,
  children,
  onClose,
  ancho = "max-w-3xl",
}: {
  titulo: string;
  children: React.ReactNode;
  onClose: () => void;
  ancho?: string;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 halftone">
      <div className={`panel-gold panel w-full ${ancho} max-h-[88vh] overflow-hidden flex flex-col corta`}>
        <div className="flex items-center justify-between border-b-2 border-black bg-gold px-4 py-2">
          <h3 className="font-ui uppercase tracking-[0.16em] text-ink text-lg font-bold">{titulo}</h3>
          <button
            onClick={onClose}
            className="font-ui uppercase tracking-widest text-ink hover:text-tinta border-2 border-ink px-2"
          >
            Cerrar ✕
          </button>
        </div>
        <div className="overflow-y-auto p-4 bg-ink2 text-paper">{children}</div>
      </div>
    </div>
  );
}

/* ---------------- Menú contextual ---------------- */
export type MenuItem = { label: string; onClick: () => void; sep?: boolean; sub?: string };

export function ContextMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      left: Math.min(x, window.innerWidth - r.width - 12),
      top: Math.min(y, window.innerHeight - r.height - 12),
    });
  }, [x, y]);
  return (
    <div
      className="fixed inset-0 z-[60]"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={ref}
        style={{ left: pos.left, top: pos.top }}
        className="absolute min-w-[240px] border-2 border-gold bg-ink shadow-[7px_7px_0_rgba(0,0,0,.7)]"
        onClick={(e) => e.stopPropagation()}
      >
        {items.map((it, i) =>
          it.sep ? (
            <div key={i} className="h-px bg-ink3" />
          ) : (
            <button
              key={i}
              onClick={() => {
                it.onClick();
                onClose();
              }}
              className="block w-full px-3 py-2 text-left font-ui uppercase tracking-wider text-sm text-paper hover:bg-gold hover:text-ink"
            >
              {it.label}
              {it.sub && <span className="ml-2 text-[11px] opacity-60 normal-case">{it.sub}</span>}
            </button>
          )
        )}
      </div>
    </div>
  );
}

/* ---------------- Estrella de favoritas ---------------- */
export function Estrella({
  activa,
  onClick,
  size = 18,
}: {
  activa: boolean;
  onClick: (e: React.MouseEvent) => void;
  size?: number;
}) {
  return (
    <button
      onClick={onClick}
      title={activa ? "Quitar de favoritas" : "Marcar como favorita"}
      className="leading-none transition-transform hover:scale-125"
      style={{ fontSize: size }}
    >
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
        <path
          d="M12 2.5l2.9 6.2 6.6.9-4.8 4.6 1.2 6.7L12 17.7 6.1 20.9l1.2-6.7L2.5 9.6l6.6-.9z"
          fill={activa ? "#E8B33C" : "none"}
          stroke={activa ? "#0B0A0C" : "currentColor"}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/* ---------------- Ficha de carta ---------------- */
export function CardTile({
  card,
  onClick,
  onContext,
  favorita,
  onFavorita,
  seleccionada,
  className = "",
}: {
  card: Card;
  onClick?: () => void;
  onContext?: (e: React.MouseEvent) => void;
  favorita?: boolean;
  onFavorita?: (e: React.MouseEvent) => void;
  seleccionada?: boolean;
  className?: string;
  compacta?: boolean;
}) {
  const n = nombre(card);
  const lp = useLongPress({
    onLongPress: (p) => onContext?.({ clientX: p.clientX, clientY: p.clientY, preventDefault: () => {}, stopPropagation: () => {} } as any),
    onClick: onClick,
  });
  const handlers = onContext ? lp : (onClick ? { onClick, onContextMenu: (e: any) => { e.preventDefault(); } } : { onContextMenu: (e: any) => { e.preventDefault(); } });
  return (
    <div
      {...(handlers as any)}
      title={n}
      className={`group relative select-none ${seleccionada ? "ring-2 ring-gold" : ""} ${
        onClick || onContext ? "cursor-pointer" : ""
      } ${className}`}
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", touchAction: "manipulation" } as any}
    >
      <div className="border-2 border-black shadow-[4px_4px_0_rgba(0,0,0,.45)] bg-black/30 pointer-events-none">
        <CardArt card={card} />
      </div>
      {onFavorita && (
        <span className="absolute right-1 top-1 z-20 rounded bg-black/35 p-0.5 pointer-events-auto"
          onPointerDown={(e)=>e.stopPropagation()} onPointerUp={(e)=>e.stopPropagation()} onClick={(e)=>{e.stopPropagation();}}>
          <Estrella activa={!!favorita} onClick={onFavorita} size={16} />
        </span>
      )}
    </div>
  );
}

/* ---------------- Cabecera de pantalla ---------------- */
export function Cabecera({
  titulo,
  bajada,
  derecha,
}: {
  titulo: string;
  bajada?: string;
  derecha?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink3 pb-3">
      <div>
        <h1 className="font-display text-4xl font-black italic leading-none text-paper md:text-5xl">
          {titulo}
        </h1>
        {bajada && <p className="mt-1 font-ui uppercase tracking-[0.2em] text-gold text-xs">{bajada}</p>}
      </div>
      {derecha}
    </div>
  );
}
