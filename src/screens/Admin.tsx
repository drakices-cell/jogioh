import { useEffect, useState } from "react";
import { Btn, Cabecera, Rotulo } from "../components/ui";
import { MONSTER_SHEET_URL, SPELL_SHEET_URL } from "../lib/config";
import { loadAllCards, norm, useCards } from "../lib/cards";
import { getFeedback } from "../lib/store";

export default function Admin({ volver }: { volver: () => void }) {
  const { cards, status, timestamp, error, total } = useCards();
  const [estadoSheets, setEstadoSheets] = useState<{ ok: boolean; msg: string } | null>(null);
  const [revisando, setRevisando] = useState(false);
  const fb = getFeedback();

  const ranking = Object.entries(fb.cardLikes).sort((a, b) => b[1] - a[1]);
  const deseos = Object.entries(fb.cardWishlist).sort((a, b) => b[1] - a[1]);

  const duplicadas = (() => {
    const m = new Map<string, number>();
    cards.forEach((c) => {
      const n = norm(c.Nombre);
      m.set(n, (m.get(n) || 0) + 1);
    });
    return [...m.entries()].filter(([, c]) => c > 1);
  })();

  async function revisar() {
    setRevisando(true);
    try {
      const [a, b] = await Promise.all([
        fetch(MONSTER_SHEET_URL).then((r) => ({ ok: r.ok, status: r.status })),
        fetch(SPELL_SHEET_URL).then((r) => ({ ok: r.ok, status: r.status })),
      ]);
      setEstadoSheets({
        ok: a.ok && b.ok,
        msg: `Monstruos HTTP ${a.status} · No-monstruos HTTP ${b.status}`,
      });
    } catch (e: any) {
      setEstadoSheets({ ok: false, msg: `Sin respuesta: ${String(e?.message || e)}` });
    } finally {
      setRevisando(false);
    }
  }

  useEffect(() => {
    revisar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen">
      <Cabecera
        titulo="Panel de administración"
        bajada="Sin contraseña · accedible desde /#/admin"
        derecha={
          <Btn variante="ghost" onClick={volver}>
            ← Volver al menú
          </Btn>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel p-4">
          <h2 className="mb-3 font-display text-2xl font-black italic text-gold">
            1 · Ranking de cartas más gustadas
          </h2>
          {ranking.length === 0 ? (
            <p className="font-ui uppercase tracking-widest text-paper/50">
              Nadie dio 👍 todavía en el feedback post-partida.
            </p>
          ) : (
            <ol className="space-y-1">
              {ranking.map(([n, c], i) => (
                <li
                  key={n}
                  className="flex items-center gap-3 border-b border-ink3 py-1.5 font-ui uppercase tracking-wider"
                >
                  <span className="w-6 text-right text-gold tabnum">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{n}</span>
                  <span className="text-paper/60 tabnum">👍 {c}</span>
                  <span className="text-gold tabnum">⭐ {fb.cardWishlist[n] || 0}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="panel p-4">
          <h2 className="mb-3 font-display text-2xl font-black italic text-gold">2 · Lista de deseos</h2>
          {deseos.length === 0 ? (
            <p className="font-ui uppercase tracking-widest text-paper/50">
              Nadie marcó ⭐ en el feedback todavía.
            </p>
          ) : (
            <ol className="space-y-1">
              {deseos.map(([n, c], i) => (
                <li
                  key={n}
                  className="flex items-center gap-3 border-b border-ink3 py-1.5 font-ui uppercase tracking-wider"
                >
                  <span className="w-6 text-right text-gold tabnum">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{n}</span>
                  <span className="text-gold tabnum">⭐ {c}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="panel p-4">
          <h2 className="mb-3 font-display text-2xl font-black italic text-gold">
            3 · Estado de Google Sheets
          </h2>
          <ul className="space-y-2 font-ui text-sm uppercase tracking-wider">
            <li>
              Caché:{" "}
              <b className={status === "ok" ? "text-gold" : status === "cache" ? "text-hielo" : "text-tinta"}>
                {status === "ok"
                  ? "CSV en vivo"
                  : status === "cache"
                    ? "caché local"
                    : status === "cargando"
                      ? "cargando…"
                      : "sin datos"}
              </b>{" "}
              · {total} cartas
            </li>
            <li>
              Última carga:{" "}
              <b className="text-paper">
                {timestamp ? new Date(timestamp).toLocaleString("es-ES") : "nunca"}
              </b>
            </li>
            {error && <li className="text-tinta">Error: {error}</li>}
            {estadoSheets && (
              <li className={estadoSheets.ok ? "text-emerald-400" : "text-tinta"}>
                {estadoSheets.ok ? "✓" : "✗"} {estadoSheets.msg}
              </li>
            )}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn onClick={revisar} disabled={revisando}>
              {revisando ? "Revisando…" : "Probar URLs"}
            </Btn>
            <Btn
              variante="violet"
              onClick={async () => {
                await loadAllCards(true);
                revisar();
              }}
            >
              Forzar recarga
            </Btn>
          </div>
          <p className="mt-3 break-all font-mono text-[10px] text-paper/40">{MONSTER_SHEET_URL}</p>
          <p className="break-all font-mono text-[10px] text-paper/40">{SPELL_SHEET_URL}</p>
        </section>

        <section className="panel p-4">
          <h2 className="mb-3 font-display text-2xl font-black italic text-gold">
            4 · Detector de duplicados
          </h2>
          {duplicadas.length === 0 ? (
            <p className="font-ui uppercase tracking-widest text-emerald-400">
              ✓ Sin nombres duplicados en el CSV
            </p>
          ) : (
            <ul className="space-y-2">
              {duplicadas.map(([n, c]) => (
                <li
                  key={n}
                  className="border-2 border-gold bg-gold/10 px-3 py-2 font-ui uppercase tracking-wider text-gold"
                >
                  ⚠️ Se encontraron {c} cartas llamadas “{n}”
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 border-t border-ink3 pt-3">
            <Rotulo className="text-paper/50">Feedback acumulado</Rotulo>
            <p className="font-ui text-sm uppercase tracking-wider text-paper/70 tabnum">
              {fb.partidas.length} partida(s) registradas · {ranking.length} likes · {deseos.length} deseos
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
