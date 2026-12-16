import { useState } from "react";
import { Btn, Cabecera, CardTile, Estrella } from "../components/ui";
import { nombre, useCards } from "../lib/cards";
import { getUsadas } from "../lib/feedback";
import { guardarFeedback } from "../lib/store";

export default function Feedback({ volver }: { volver: () => void }) {
  const { cards } = useCards();
  const usadas = getUsadas();
  const [likes, setLikes] = useState<string[]>([]);
  const [star, setStar] = useState<string[]>([]);

  const cartas = usadas
    .map((n) => cards.find((c) => nombre(c) === n))
    .filter(Boolean) as ReturnType<typeof useCards>["cards"];

  const toggle = (arr: string[], set: (v: string[]) => void, n: string) =>
    set(arr.includes(n) ? arr.filter((x) => x !== n) : [...arr, n]);

  return (
    <div className="min-h-screen">
      <Cabecera
        titulo="¿Qué te pareció la partida?"
        bajada="Feedback opcional · se guarda solo en este navegador"
        derecha={
          <Btn variante="ghost" onClick={volver}>
            Saltar
          </Btn>
        }
      />

      {cartas.length === 0 ? (
        <p className="panel px-6 py-16 text-center font-ui uppercase tracking-widest text-paper/60">
          No se registraron cartas usadas en esta partida.
        </p>
      ) : (
        <>
          <p className="mb-4 max-w-2xl font-ui text-sm uppercase tracking-wider text-paper/70">
            Marca 👍 las cartas que te gustaron y ⭐ las que quieres en tu mazo. Las ⭐ quedan guardadas
            como favoritas en todo el juego.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7">
            {cartas.map((c, i) => {
              const n = nombre(c);
              return (
                <div key={`${n}-${i}`} className="space-y-1.5">
                  <CardTile card={c} className="aspect-[3/4]" />
                  <div className="flex gap-1">
                    <button
                      onClick={() => toggle(likes, setLikes, n)}
                      className={`flex-1 border-2 py-1 text-sm ${
                        likes.includes(n)
                          ? "border-emerald-400 bg-emerald-400/20 text-emerald-300"
                          : "border-ink3 text-paper/60 hover:border-emerald-400"
                      }`}
                      title="Me gustó esta carta"
                    >
                      👍
                    </button>
                    <button
                      onClick={() => toggle(star, setStar, n)}
                      className={`flex-1 border-2 py-1 ${
                        star.includes(n) ? "border-gold bg-gold/20" : "border-ink3 hover:border-gold"
                      }`}
                      title="Quiero esta carta en mi mazo"
                    >
                      <span className="flex justify-center">
                        <Estrella activa={star.includes(n)} onClick={(e) => e.stopPropagation()} size={15} />
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        <Btn
          onClick={() => {
            guardarFeedback(likes, star, usadas);
            volver();
          }}
        >
          Enviar y volver al menú
        </Btn>
        <Btn variante="ghost" onClick={volver}>
          Saltar
        </Btn>
      </div>
    </div>
  );
}
