import React, { useEffect, useRef, useState } from "react";
import {
  Card,
  atq,
  def,
  esExtra,
  esMonstruo,
  esPendulo,
  nivel,
  nombre,
} from "../lib/cards";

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
export function colorBanda(c: Card): string {
  if (esExtra(c)) return "#6B2FA8";
  const t = (c.Tipo || "").toLowerCase();
  if (t.includes("trampa")) return "#D8342B";
  if (t.includes("mágica") || t.includes("magica") || t.includes("campo") || t.includes("mixta"))
    return "#2A0F4A";
  if (t.includes("requiem") || t.includes("heaven")) return "#9C6F1E";
  return "#3B3140";
}

export function CardTile({
  card,
  onClick,
  onContext,
  favorita,
  onFavorita,
  seleccionada,
  className = "",
  compacta = false,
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
  const esM = esMonstruo(card);
  const a = atq(card);
  const d = def(card);
  const nv = nivel(card);
  return (
    <div
      onClick={onClick}
      onContextMenu={onContext}
      title={n}
      className={`card-face group relative select-none ${seleccionada ? "ring-2 ring-gold" : ""} ${
        onClick ? "cursor-pointer" : ""
      } ${className}`}
    >
      <div className="h-2 w-full" style={{ background: colorBanda(card) }} />
      <div className={`relative z-10 px-1.5 py-1 ${compacta ? "pt-0.5" : ""}`}>
        <div
          className={`font-ui font-bold uppercase leading-[1.05] text-ink ${
            compacta ? "text-[8px]" : "text-[11px]"
          } line-clamp-2`}
        >
          {n}
        </div>
        {!compacta && (
          <div className="mt-0.5 font-ui text-[9px] uppercase tracking-wider text-ink/60 line-clamp-1">
            {esM ? (card.Subtipo || card.Tipo || "Monstruo").slice(0, 22) : (card.Tipo || "Carta").slice(0, 22)}
          </div>
        )}
        {esM && (
          <div
            className={`mt-1 flex items-end justify-between font-ui font-bold tabnum text-ink ${
              compacta ? "text-[8px]" : "text-[10px]"
            }`}
          >
            <span>
              {nv !== null && <b className="text-violetdk">N{nv}</b>}
              {esPendulo(card) && <b className="ml-1 text-golddk">P</b>}
            </span>
            <span>
              {a !== null ? a : "—"} / {d !== null ? d : "—"}
            </span>
          </div>
        )}
      </div>
      {onFavorita && (
        <span className="absolute right-0.5 top-1 z-20">
          <Estrella activa={!!favorita} onClick={onFavorita} size={13} />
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
