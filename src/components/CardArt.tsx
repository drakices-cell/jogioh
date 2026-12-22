import { useLayoutEffect, useRef, useState } from "react";
import { Card, atq, def, efecto, efectoPendulo, esMonstruo, esPendulo, nivel, nombre, norm } from "../lib/cards";

const W = 1180;
const H = 1720;
const P = (v: number, total: number) => `${(v / total) * 100}%`;
const ASSET = (file: string) => `cards/${encodeURIComponent(file)}`;

function pad2(n: number) { return String(n).padStart(2, "0"); }
function normTipo(c: Card) { return norm(c.Tipo || ""); }
function normSub(c: Card) { return norm(c.Subtipo || ""); }
function esLink(c: Card) { return /link/.test(norm(c["Nivel-Rango-Link"] || "")); }
function esRango(c: Card) { return /rango/.test(norm(c["Nivel-Rango-Link"] || "")); }
function esEstrellas(c: Card) { return /estrella/.test(norm(c["Nivel-Rango-Link"] || "")); }
function linkNum(c: Card) { const m = (c["Nivel-Rango-Link"] || "").match(/(\d+)/); return m ? parseInt(m[1], 10) : (nivel(c) ?? 0); }
function pipNum(c: Card) { const m = (c["Nivel-Rango-Link"] || "").match(/(\d+)/); return m ? parseInt(m[1], 10) : (nivel(c) ?? 0); }

function frameName(c: Card): string {
  const t = normTipo(c);
  const sub = normSub(c);
  const pend = esPendulo(c);
  const n = nombre(c).toLowerCase();

  if (c.cardType !== "monster") {
    if (sub.includes("trampa") || t.includes("trampa")) return "1_TIPO_TRAMPA.png";
    return "1_TIPO_MAGICA.MIXTA.CAMPO.png";
  }
  if (t.includes("requiem")) {
    if (n.includes("giorno") || n.includes("gold experience requiem")) return "1_TIPO_REQUIEM_GOLD EXPERIENCE REQUIEM.png";
    if (n.includes("polnareff") || n.includes("silver chariot requiem")) return "1_TIPO_REQUIEM_SILVER CHARIOT REQUIEM.png";
    if (n.includes("wonder of u")) return "1_TIPO_REQUIEM_WONDER OF U.png";
    return pend ? "1_TIPO_NORMAL_PENDULO.png" : "1_TIPO_NORMAL.png";
  }
  if (t.includes("heaven")) return "1_TIPO_HEAVEN.png";
  if (t.includes("link")) return "1_TIPO_LINK.png";
  if (t.includes("xyz")) return pend ? "1_TIPO_XYZ_PENDULO.png" : "1_TIPO_XYZ.png";
  if (t.includes("sincro")) return pend ? "1_TIPO_SYNCRO_PENDULO.png" : "1_TIPO_SYNCRO.png";
  if (t.includes("fusion") || t.includes("fusi")) return pend ? "1_TIPO_FUSION_PENDULO.png" : "1_TIPO_FUSION.png";
  if (t.includes("cantante")) return pend ? "1_TIPO_CANTANTE_PENDULO.png" : "1_TIPO_CANTANTE.png";
  if (t.includes("gemini")) return pend ? "1_TIPO_GEMINI_PENDULO.png" : "1_TIPO_GEMINI.png";
  if (t.includes("normal")) return pend ? "1_TIPO_NORMAL_PENDULO.png" : "1_TIPO_NORMAL.png";
  return pend ? "1_TIPO_NORMAL_PENDULO.png" : "1_TIPO_NORMAL.png";
}

function pipImages(c: Card): string[] {
  if (!esMonstruo(c)) return [];
  if (esLink(c)) {
    const raw = (c.Direccion || c.direccion || "").toUpperCase();
    const codes = raw.match(/NW|NE|SE|SW|N|E|S|W/g) || [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const code of codes) {
      if (seen.has(code)) continue;
      seen.add(code);
      out.push(`2_LINK_${code}.png`);
    }
    return out;
  }
  const n = pipNum(c);
  if (n < 1 || n > 12) return [];
  if (esRango(c)) return [`2_NIVELES_${pad2(n)}.png`];
  if (esEstrellas(c)) return [`2_ESTRELLAS_${pad2(n)}.png`];
  return [`2_ESTRELLAS_${pad2(n)}.png`];
}

function subtipoImage(c: Card): string | null {
  // En la hoja de mágicas/trampas no hay columna Subtipo: el dato está en Tipo.
  const s = normSub(c) || normTipo(c);
  if (!s) return null;
  const map: [RegExp, string][] = [
    [/vampir/, "3_SUBTIPO_VAMPIRO.png"],
    [/hammond/, "3_SUBTIPO_HAMMOND.png"],
    [/humano/, "3_SUBTIPO_HUMANO.png"],
    [/stand/, "3_SUBTIPO_STAND.png"],
    [/taroth/, "3_SUBTIPO_TAROTH.png"],
    [/animal/, "3_SUBTIPO_ANIMAL.png"],
    [/asesin/, "3_SUBTIPO_ASESINO.png"],
    [/ciudadan/, "3_SUBTIPO_CIUDADANO.png"],
    [/passione/, "3_SUBTIPO_PASSIONE.png"],
    [/heaven/, "3_SUBTIPO_HEAVEN.png"],
    [/campo/, "3_SUBTIPO_CAMPO.png"],
    [/mixta/, "3_SUBTIPO_MIXTA.png"],
    [/trampa/, "3_SUBTIPO_TRAMPA.png"],
    [/magica|mágica/, "3_SUBTIPO_MAGICA.png"],
  ];
  for (const [re, file] of map) if (re.test(s)) return file;
  return null;
}

function filaA(c: Card): string {
  const parts: string[] = [];
  if (esPendulo(c)) parts.push("PENDULO");
  const t = (c.Tipo || "").trim();
  const tNorm = normTipo(c);
  if (t && !tNorm.includes("normal") && !tNorm.includes("magica") && !tNorm.includes("mágica") && !tNorm.includes("trampa") && !tNorm.includes("campo") && !tNorm.includes("mixta")) {
    parts.push(t.toUpperCase());
  }
  const sub = (c.Subtipo || "").trim();
  if (sub) parts.push(sub.toUpperCase());
  return parts.length ? `(${parts.join("/")})` : "";
}

function isXyz(c: Card) { return normTipo(c).includes("xyz"); }
function isHeaven(c: Card) { return normTipo(c).includes("heaven"); }

function useScale(ref: React.RefObject<HTMLElement | null>) {
  const [s, setS] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const calc = () => {
      const w = el.clientWidth;
      if (w > 0) setS(w / W);
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return s;
}

function FitText({
  text, x, y, w, h, scale,
  font,
  color = "#000",
  align = "left",
  max,
  min = 6,
  weight = 400,
  singleLine = false,
  centerY = false,
  lineHeight = 1.12,
  stroke,
  strokeWidth = 1.2,
}: {
  text: string; x: number; y: number; w: number; h: number; scale: number;
  font: string; color?: string; align?: "left" | "center" | "right";
  max: number; min?: number; weight?: number; singleLine?: boolean; centerY?: boolean; lineHeight?: number;
  stroke?: string; strokeWidth?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(max * scale);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const boxW = w * scale;
    const boxH = h * scale;
    let lo = min * scale;
    let hi = max * scale;
    let best = lo;
    const fits = (px: number) => {
      el.style.fontSize = `${px}px`;
      el.style.lineHeight = String(lineHeight);
      return el.scrollHeight <= boxH + 2 && (!singleLine || el.scrollWidth <= boxW + 2);
    };
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) { best = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    setSize(best);
  }, [text, w, h, scale, max, min, singleLine, lineHeight]);

  return (
    <div
      style={{
        position: "absolute",
        left: P(x, W),
        top: P(y, H),
        width: P(w, W),
        height: P(h, H),
        color,
        fontFamily: font,
        fontSize: `${size}px`,
        fontWeight: weight,
        WebkitTextStroke: stroke ? `${Math.max(0.5, strokeWidth * scale)}px ${stroke}` : undefined,
        paintOrder: stroke ? "stroke fill" : undefined,
        textAlign: align,
        lineHeight,
        overflow: "hidden",
        whiteSpace: singleLine ? "nowrap" : "pre-wrap",
        display: "flex",
        alignItems: centerY ? "center" : (singleLine ? "center" : "flex-start"),
        justifyContent: align === "right" ? "flex-end" : align === "center" ? "center" : "flex-start",
      }}
    >
      <div ref={ref} style={{ width: "100%" }}>{text}</div>
    </div>
  );
}

export function CardArt({ card, className = "" }: { card: Card; className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const s = useScale(rootRef);
  const isMonster = esMonstruo(card);
  const pend = esPendulo(card);
  const link = esLink(card);
  const frame = frameName(card);
  const pips = pipImages(card);
  const subImg = subtipoImage(card);
  const name = nombre(card) || "Sin nombre";
  const heaven = isHeaven(card);
  const xyz = isXyz(card);
  const GOLD = "#E2DC00";
  const stroke = heaven ? "#FFFFFF" : undefined;
  const textColor = heaven ? GOLD : "#000000";
  const effectColor = heaven ? GOLD : xyz ? "#FFFFFF" : "#000000";
  const nameColor = heaven ? GOLD : xyz ? "#FFFFFF" : "#000000";
  const textStrokeProps = stroke
    ? { stroke, strokeWidth: 1.4, WebkitTextStroke: `${Math.max(0.5, 1.4 * s)}px ${stroke}`, paintOrder: "stroke fill" as const }
    : {};

  const atkVal = atq(card);
  const defVal = def(card);
  const atkText = atkVal === null ? "?" : String(atkVal);
  const defText = defVal === null ? "?" : String(defVal);
  const statFont = '"ITC Stone Serif", "Times New Roman", Georgia, serif';
  const effectFont = '"Matrix Book", Palatino, "Palatino Linotype", Georgia, serif';
  const nameFont = '"ITC Stone Serif", "Times New Roman", Georgia, serif';

  const subtipoLabel = (card.Subtipo || card.Tipo || "").toUpperCase();
  const magicLabel = subtipoLabel ? `(CARTA ${subtipoLabel})` : "(CARTA)";
  const fs = (px: number) => Math.max(6, px * s);

  return (
    <div ref={rootRef} className={`relative overflow-hidden bg-[#1a1410] ${className}`} style={{ aspectRatio: `${W} / ${H}` }}>
      <div className="absolute inset-0 bg-[#d8cfbf]" />
      <img src={ASSET(frame)} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
      {pips.map((p) => (
        <img key={p} src={ASSET(p)} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
      ))}
      {subImg && <img src={ASSET(subImg)} alt="" className="absolute inset-0 h-full w-full" draggable={false} />}

      <FitText text={name} x={68} y={62} w={936} h={112} scale={s} font={nameFont} color={nameColor} max={78} min={16} weight={700} singleLine {...textStrokeProps} />

      {!isMonster ? (
        <>
          <FitText text={magicLabel} x={114} y={194} w={952} h={77} scale={s} font={nameFont} color={textColor} align="right" max={54} min={14} weight={700} singleLine {...textStrokeProps} />
          <FitText text={efecto(card)} x={80} y={1306} w={1020} h={313} scale={s} font={effectFont} color={effectColor} max={30} min={10} lineHeight={1.14} {...textStrokeProps} />
        </>
      ) : (
        <>
          <FitText text={filaA(card)} x={80} y={1306} w={1018} h={40} scale={s} font={statFont} color={textColor} max={30} min={10} weight={700} singleLine {...textStrokeProps} />
          {pend ? (
            <>
              <FitText text={String(card.Escala ?? "")} x={76} y={1183} w={65} h={82} scale={s} font={statFont} color={textColor} align="center" max={68} min={16} weight={700} singleLine centerY {...textStrokeProps} />
              <FitText text={String(card.Escala ?? "")} x={1039} y={1183} w={65} h={82} scale={s} font={statFont} color={textColor} align="center" max={68} min={16} weight={700} singleLine centerY {...textStrokeProps} />
              <FitText text={efectoPendulo(card) || efecto(card)} x={165} y={1088} w={850} h={192} scale={s} font={effectFont} color={effectColor} max={26} min={9} lineHeight={1.12} {...textStrokeProps} />
              <FitText text={efecto(card)} x={81} y={1354} w={1018} h={209} scale={s} font={effectFont} color={effectColor} max={23} min={8} lineHeight={1.12} {...textStrokeProps} />
            </>
          ) : (
            <FitText text={efecto(card)} x={81} y={1354} w={1018} h={209} scale={s} font={effectFont} color={effectColor} max={23} min={8} lineHeight={1.12} {...textStrokeProps} />
          )}
          <div style={{ position: "absolute", left: P(81, W), top: P(1567, H), width: P(1018, W), height: P(4, H), background: heaven ? GOLD : "#000" }} />
          <div style={{ position: "absolute", left: P(81, W), top: P(1577, H), width: P(1018, W), height: P(40, H), fontFamily: statFont, fontWeight: 700, color: textColor, fontSize: fs(30), lineHeight: 1, ...textStrokeProps }}>
            <div style={{ position: "absolute", left: P(590, 1018), top: 0, height: "100%", display: "flex", alignItems: "center", whiteSpace: "nowrap" }}>
              <span>ATK/</span><span>{atkText}</span>
            </div>
            <div style={{ position: "absolute", left: P(800, 1018), top: 0, height: "100%", display: "flex", alignItems: "center", whiteSpace: "nowrap" }}>
              <span>{link ? "LINK-" : "DEF/"}</span><span>{link ? String(linkNum(card) || "?") : defText}</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
