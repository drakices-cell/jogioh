import type { ReactNode } from "react";
import { ORDENAMIENTOS, PARTES, TIPOS } from "../lib/config";
import { Card, esExtra, esMonstruo, nivel, norm } from "../lib/cards";
import { Btn } from "./ui";

export type Filtros = {
  q: string;
  categoria: "todos" | "monstruo" | "magia";
  tipo: string;
  parte: string;
  nivel: string;
  pendulo: "todos" | "si" | "no";
  ubicacion: "todos" | "principal" | "extra";
  favoritas: boolean;
  orden: string;
};

export const FILTROS_INICIALES: Filtros = {
  q: "",
  categoria: "todos",
  tipo: "",
  parte: "",
  nivel: "",
  pendulo: "todos",
  ubicacion: "todos",
  favoritas: false,
  orden: "az",
};

export function aplicarFiltros(
  cards: Card[],
  f: Filtros,
  favoritas: string[]
): Card[] {
  const q = norm(f.q);
  let out = cards.filter((c) => {
    if (q && !norm(c.Nombre).includes(q)) return false;
    if (f.categoria === "monstruo" && !esMonstruo(c)) return false;
    if (f.categoria === "magia" && esMonstruo(c)) return false;
    if (f.tipo) {
      const objetivo = norm(f.tipo);
      if (objetivo === "pendulo") {
        if (norm(c.Pendulo) !== "si") return false;
      } else {
        const t = norm(`${c.Tipo || ""} ${c.Subtipo || ""}`);
        if (!t.includes(objetivo)) return false;
      }
    }
    if (f.parte && (c.Parte || "").trim() !== f.parte) return false;
    if (f.nivel) {
      const n = nivel(c);
      if (n === null || String(n) !== f.nivel) return false;
    }
    if (f.pendulo === "si" && norm(c.Pendulo) !== "si") return false;
    if (f.pendulo === "no" && norm(c.Pendulo) === "si") return false;
    if (f.ubicacion === "principal" && esExtra(c)) return false;
    if (f.ubicacion === "extra" && !esExtra(c)) return false;
    if (f.favoritas && !favoritas.includes((c.Nombre || "").trim())) return false;
    return true;
  });

  const num = (c: Card, k: string) => {
    const v = parseInt((c[k] || "").replace(/[^\d-]/g, ""), 10);
    return Number.isNaN(v) ? null : v;
  };
  const cmpNum = (a: Card, b: Card, k: string, desc: boolean) => {
    const av = num(a, k);
    const bv = num(b, k);
    if (av === null && bv === null) return norm(a.Nombre).localeCompare(norm(b.Nombre));
    if (av === null) return 1; // sin valor → al final
    if (bv === null) return -1;
    return desc ? bv - av : av - bv;
  };
  const cmpNombre = (a: Card, b: Card) =>
    (a.Nombre || "").localeCompare(b.Nombre || "", "es", { sensitivity: "base" });

  out = [...out].sort((a, b) => {
    switch (f.orden) {
      case "za":
        return cmpNombre(b, a);
      case "atk_desc":
        return cmpNum(a, b, "ATQ", true);
      case "atk_asc":
        return cmpNum(a, b, "ATQ", false);
      case "def_desc":
        return cmpNum(a, b, "DEF", true);
      case "def_asc":
        return cmpNum(a, b, "DEF", false);
      case "nv_desc":
        return cmpNum(a, b, "Nivel-Rango-Link", true);
      case "nv_asc":
        return cmpNum(a, b, "Nivel-Rango-Link", false);
      default:
        return cmpNombre(a, b);
    }
  });
  return out;
}

function Chip({
  activo,
  onClick,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`border-2 px-2.5 py-1 font-ui text-[11px] uppercase tracking-wider transition-colors ${
        activo
          ? "border-gold bg-gold text-ink"
          : "border-ink3 bg-ink2 text-paper/70 hover:border-gold hover:text-gold"
      }`}
    >
      {children}
    </button>
  );
}

function Select({
  value,
  onChange,
  children,
  etiqueta,
}: {
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
  etiqueta: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-ui text-[10px] uppercase tracking-[0.18em] text-paper/50">{etiqueta}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="border-2 border-ink3 bg-ink2 px-2 py-1.5 font-ui text-sm uppercase tracking-wide text-paper outline-none focus:border-gold"
      >
        {children}
      </select>
    </label>
  );
}

export function BarraFiltros({
  f,
  setF,
  favoritas,
  total,
  mostrando,
}: {
  f: Filtros;
  setF: (f: Filtros) => void;
  favoritas: string[];
  total: number;
  mostrando: number;
}) {
  const up = (patch: Partial<Filtros>) => setF({ ...f, ...patch });
  const hayFiltro =
    f.q || f.categoria !== "todos" || f.tipo || f.parte || f.nivel || f.pendulo !== "todos" ||
    f.ubicacion !== "todos" || f.favoritas;

  return (
    <div className="panel mb-4 p-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[210px] flex-1 flex-col gap-1">
          <span className="font-ui text-[10px] uppercase tracking-[0.18em] text-paper/50">
            Buscar por nombre
          </span>
          <input
            value={f.q}
            onChange={(e) => up({ q: e.target.value })}
            placeholder="Escribe mientras buscas…"
            className="border-2 border-ink3 bg-ink px-3 py-1.5 text-sm text-paper outline-none placeholder:text-paper/30 focus:border-gold"
          />
        </label>

        <Select
          etiqueta="Categoría"
          value={f.categoria}
          onChange={(v) => up({ categoria: v as Filtros["categoria"] })}
        >
          <option value="todos">Todas</option>
          <option value="monstruo">Monstruo</option>
          <option value="magia">Magia / Trampa</option>
        </Select>

        <Select etiqueta="Tipo" value={f.tipo} onChange={(v) => up({ tipo: v })}>
          <option value="">Todos los tipos</option>
          {TIPOS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>

        <Select etiqueta="Parte" value={f.parte} onChange={(v) => up({ parte: v })}>
          <option value="">Todas las partes</option>
          {PARTES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </Select>

        <Select etiqueta="Nivel / Rango / Link" value={f.nivel} onChange={(v) => up({ nivel: v })}>
          <option value="">Todos</option>
          {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>

        <Select
          etiqueta="Ubicación"
          value={f.ubicacion}
          onChange={(v) => up({ ubicacion: v as Filtros["ubicacion"] })}
        >
          <option value="todos">Todo el mazo</option>
          <option value="principal">Mazo principal</option>
          <option value="extra">Extra Deck</option>
        </Select>

        <Select
          etiqueta="Péndulo"
          value={f.pendulo}
          onChange={(v) => up({ pendulo: v as Filtros["pendulo"] })}
        >
          <option value="todos">Todas</option>
          <option value="si">Solo Péndulo</option>
          <option value="no">Sin Péndulo</option>
        </Select>

        <Select etiqueta="Ordenar por" value={f.orden} onChange={(v) => up({ orden: v })}>
          {ORDENAMIENTOS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </Select>

        <div className="flex flex-col gap-1">
          <span className="font-ui text-[10px] uppercase tracking-[0.18em] text-paper/50">Favoritas</span>
          <Chip activo={f.favoritas} onClick={() => up({ favoritas: !f.favoritas })}>
            ★ Solo favoritas ({favoritas.length})
          </Chip>
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-ui text-[10px] uppercase tracking-[0.18em] text-paper/50">&nbsp;</span>
          <Btn variante="ghost" onClick={() => setF({ ...FILTROS_INICIALES, orden: f.orden })}>
            Limpiar filtros
          </Btn>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-ink3 pt-2">
        <span className="font-ui uppercase tracking-[0.16em] text-gold text-xs tabnum">
          Mostrando {mostrando} de {total} cartas
        </span>
        {!!hayFiltro && (
          <span className="font-ui text-[11px] uppercase tracking-wider text-paper/40">
            filtros activos
          </span>
        )}
      </div>
    </div>
  );
}
