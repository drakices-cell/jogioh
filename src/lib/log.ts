export type LogEntry = {
  hora: string;
  jugador: string;
  accion: string;
  datos: Record<string, any>;
  texto: string;
  rel: "yo" | "compañero" | "rival" | "sistema";
};

export function formatearAccion(
  jugador: string,
  accion: string,
  datos: Record<string, any> = {}
): string {
  const d = datos || {};
  const mensajes: Record<string, string> = {
    robarCarta: `${jugador} robó una carta del deck y barajó`,
    repartirInicial: `${jugador} tomó ${d.cantidad || 5} cartas iniciales`,
    barajear: `${jugador} barajeó su deck`,
    buscarCarta: `${jugador} buscó ${d.carta} en el deck y sacó una carta; barajó`,
    verEfectoDeck: `${jugador} miró el efecto de ${d.carta} del deck y barajó`,
    guardarDeck: `${jugador} guardó ${d.carta} en su deck y barajó`,
    guardarExtra: `${jugador} guardó ${d.carta} en su Extra Deck`,
    colocarCarta: `${jugador} colocó ${d.boca === "abajo" ? "una carta boca abajo" : d.carta} en ${d.zona}`,
    activarEfectoPendulo: `${jugador} activó el efecto péndulo de ${d.carta}`,
    voltearCarta: `${jugador} volteó ${d.boca === "abajo" ? "una carta" : d.carta} en ${d.zona}`,
    cambiarPosicion: `${jugador} cambió ${d.carta} a posición ${d.posicion}`,
    modificarStats: `${jugador} modificó el ${d.stat} de ${d.carta}: ${d.anterior} → ${d.nuevo}`,
    modificarLP: `${jugador} modificó ${d.alcance || "LP"}: ${d.anterior} → ${d.nuevo} (${Number(d.diferencia) > 0 ? "+" : ""}${d.diferencia})`,
    declararAtaque: `${jugador} atacó con ${d.atacante} a ${d.objetivo}`,
    enviarCementerio: `${jugador} envió ${d.carta} al cementerio`,
    desterrar: `${jugador} desterró ${d.carta}`,
    darCarta: `${jugador} le dio una carta a ${d.receptor}`,
    mostrarCarta: `${jugador} mostró ${d.carta} a ${d.receptor}`,
    invocarExtraDeck: `${jugador} invocó ${d.carta} desde el Extra Deck`,
    regresarMano: `${jugador} regresó ${d.carta} a su mano`,
    regresarCementerio: `${jugador} regresó ${d.carta} del cementerio al ${d.destino}`,
    moverCartaCampo: d.intercambio
      ? `${jugador} intercambió dos cartas del campo`
      : `${jugador} movió una carta a otra casilla del campo`,
    taparCasilla: d.tapada ? `${jugador} tapó una casilla del campo` : `${jugador} destapó una casilla del campo`,
    bloquearCasilla: `${jugador} bloqueó una casilla del campo`,
    apilarCarta: `${jugador} apiló una carta ${d.posicion === "debajo" ? "debajo de otra" : "encima de otra"} en el campo`,
    desapilarCarta: `${jugador} sacó una carta de una pila al campo`,
    voltearEnPila: `${jugador} volteó una carta dentro de una pila`,
    pasarFase: `${jugador} pasó a Fase de Activación`,
    terminarTurno: `${jugador} terminó su turno`,
    inicioPartida: `⚔ ${jugador} inició la partida`,
    sistema: `${jugador} ${d.texto || ""}`.trim(),
  };
  if (d?.desde === "pila") {
    const desdePila: Record<string, string> = {
      enviarCementerio: `${jugador} sacó una carta de una pila y la envió al cementerio`,
      desterrar: `${jugador} sacó una carta de una pila y la desterró`,
      regresarMano: `${jugador} sacó una carta de una pila y la regresó a su mano`,
      guardarDeck: `${jugador} sacó una carta de una pila y la guardó en su deck`,
      guardarExtra: `${jugador} sacó una carta de una pila y la guardó en su Extra Deck`,
    };
    if (desdePila[accion]) return desdePila[accion];
  }
  return mensajes[accion] || `${jugador}: ${accion}`;
}

export function horaAhora(): string {
  return new Date().toLocaleTimeString("es-ES", { hour12: false });
}

export function descargarLog(entradas: LogEntry[]) {
  const txt = entradas
    .map((e) => `[${e.hora}] [${e.jugador}] ${e.texto.replace(/^\[[^\]]+\]\s*/, "")}`)
    .join("\r\n");
  const blob = new Blob([`JO-GI-OH — Registro de la partida\r\n${new Date().toLocaleString("es-ES")}\r\n${"=".repeat(50)}\r\n${txt}\r\n`], {
    type: "text/plain;charset=utf-8",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `jogioh-log-${Date.now()}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
