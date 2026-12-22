import { useEffect, useState } from "react";
import { Card, nombre } from "../lib/cards";
import { CardArt } from "./CardArt";
import { Btn } from "./ui";

/** Visor a pantalla completa para ver la carta renderizada en grande y con detalle. */
export function CardViewer({ card, onClose }: { card: Card; onClose: () => void }) {
  const [ampliar, setAmpliar] = useState(false);

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black/95 halftone">
      <div className="flex items-center justify-between gap-3 border-b-2 border-gold bg-ink px-4 py-2">
        <h3 className="truncate font-ui text-sm font-bold uppercase tracking-wider text-gold">
          {nombre(card)}
        </h3>
        <div className="flex shrink-0 items-center gap-2">
          <Btn variante="ghost" onClick={() => setAmpliar((a) => !a)}>
            {ampliar ? "Ajustar" : "Ampliar"}
          </Btn>
          <Btn onClick={onClose}>Cerrar ✕</Btn>
        </div>
      </div>
      <div
        className="min-h-0 flex-1 overflow-auto p-3"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className="m-auto border-2 border-gold shadow-[0_0_40px_rgba(0,0,0,.9)]"
          style={
            ampliar
              ? { width: "min(1180px, 170vw)", aspectRatio: "1180 / 1720" }
              : { height: "100%", maxHeight: "100%", aspectRatio: "1180 / 1720" }
          }
        >
          <CardArt card={card} />
        </div>
      </div>
      <p className="border-t border-ink3 bg-ink px-4 py-1 text-center font-ui text-[10px] uppercase tracking-widest text-paper/50">
        Clic fuera de la carta o Esc para cerrar
      </p>
    </div>
  );
}
