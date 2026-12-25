import { useEffect, useState } from "react";
import { Marca } from "./components/ui";
import { loadAllCards } from "./lib/cards";
import Admin from "./screens/Admin";
import DeckBuilder from "./screens/DeckBuilder";
import Feedback from "./screens/Feedback";
import Game from "./screens/Game";
import Gallery from "./screens/Gallery";
import Menu from "./screens/Menu";

function ruta() {
  const h = window.location.hash || "#/";
  return h.startsWith("#/") ? h : "#/";
}

export default function App() {
  const [r, setR] = useState(ruta());

  useEffect(() => {
    const f = () => {
      setR(ruta());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", f);
    loadAllCards().catch(() => {});
    return () => window.removeEventListener("hashchange", f);
  }, []);

  const ir = (destino: string) => {
    window.location.hash = destino;
    setR(destino);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="flex min-h-screen">
      {/* riel vertical: marca + onomatopeya */}
      <nav className="sticky top-0 hidden h-screen w-16 shrink-0 flex-col items-center gap-6 border-r-2 border-ink3 bg-ink py-5 md:flex halftone">
        <button onClick={() => ir("#/")} title="MenÃº principal">
          <Marca size={38} />
        </button>
        <span className="sfx font-display text-base font-black italic tracking-[0.2em] text-gold/80">
          MUDAMUDAMUDA
        </span>
        <span className="mt-auto sfx font-ui text-[10px] uppercase tracking-[0.3em] text-paper/35">
          beta 0.21
        </span>
      </nav>

      <main className="min-w-0 flex-1 px-4 py-6 md:px-8">
        <div className="mx-auto max-w-[1600px]">
          {r === "#/deckbuilder" ? (
            <DeckBuilder volver={() => ir("#/")} />
          ) : r === "#/cartas" ? (
            <Gallery volver={() => ir("#/")} />
          ) : r === "#/admin" ? (
            <Admin volver={() => ir("#/")} />
          ) : r === "#/feedback" ? (
            <Feedback volver={() => ir("#/")} />
          ) : r === "#/game" ? (
            <Game salir={() => ir("#/")} ir={ir} />
          ) : (
            <Menu ir={ir} />
          )}
        </div>
      </main>
    </div>
  );
}





