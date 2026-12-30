import { Modal, Rotulo } from "./ui";

export function ReglasModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal titulo="Reglas" onClose={onClose} ancho="max-w-4xl">
      <div className="space-y-5 font-body text-sm leading-relaxed text-paper/90 normal-case">
        <section className="space-y-2">
          <Rotulo className="text-gold">1. Reglas básicas del duelo</Rotulo>
          <ul className="list-disc space-y-1 pl-5">
            <li><b className="text-paper">Deck Principal:</b> 40 a 60 cartas (máximo 2 copias por carta, respetando la Lista de Cartas Limitadas y Prohibidas).</li>
            <li><b className="text-paper">Deck Extra:</b> hasta 15 cartas (Fusión, Sincronía, Xyz y Link).</li>
            <li><b className="text-paper">Campo:</b> Zonas de Monstruos Principales, Zonas de Magias y Trampas, 1 Zona de Campo, 1 Cementerio, 1 Deck Principal, 1 Deck Extra, Zona de Destierro y 2 Zonas de Monstruos Extra compartidas.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <Rotulo className="text-gold">Estructura del turno</Rotulo>
          <p>El turno tiene <b className="text-paper">Fase de Invocación</b> y <b className="text-paper">Fase de Activación</b>.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><b className="text-paper">Fase de Invocación:</b> solo se pueden invocar/colocar cartas en el campo; no se pueden activar efectos, a menos que el efecto del monstruo lo permita o sea automático al colocarse en el campo.</li>
            <li><b className="text-paper">Fase de Activación:</b> se activan efectos y se declaran ataques entre monstruos.</li>
            <li><b className="text-paper">Inicio de partida:</b> el jugador que empieza solo tiene Fase de Invocación y luego pasa inmediatamente el turno al rival.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <Rotulo className="text-gold">Invocación y combate</Rotulo>
          <ul className="list-disc space-y-1 pl-5">
            <li><b className="text-paper">Invocación Normal:</b> Nivel 1–4 sin tributos; Nivel 5–6 con 1 tributo; Nivel 7+ con 2 tributos.</li>
            <li><b className="text-paper">Posiciones:</b> Ataque (boca arriba) o Defensa (boca arriba o boca abajo/colocada).</li>
            <li><b className="text-paper">Daño de batalla:</b> si atacas a un monstruo en Ataque, se destruye el de menor ATK y el dueño recibe la diferencia. Si atacas a un monstruo en Defensa, no hay daño de batalla salvo efectos de penetración; si tu ATK es menor a la DEF del monstruo atacado, tu monstruo es destruido si estaba en Ataque, y si estaba en Defensa no se destruye pero recibes daño residual. Si el rival no tiene monstruos, puedes atacar directo a sus LP.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <Rotulo className="text-gold">Casillas, movimiento y casillas tapadas</Rotulo>
          <ul className="list-disc space-y-1 pl-5">
            <li><b className="text-paper">Posición fija:</b> cada carta ocupa una casilla concreta. Arrastra una carta del campo a otra casilla libre para moverla, o sobre otra carta para intercambiarlas. En móvil mantén pulsada una carta y elige «Mover a otra casilla».</li>
            <li><b className="text-paper">Casillas tapadas (negras):</b> desde el menú (clic derecho o mantener pulsado) de una casilla o carta puedes «Tapar casilla» para cubrir su contenido, incluso en el campo del rival. La carta sigue en el registro y en el campo, pero el rival solo ve la casilla negra y no su identidad ni posición real. Haz clic en la casilla negra para ver su contenido como una carta boca abajo (solo su dueño o compañero).</li>
          </ul>
        </section>

        <section className="space-y-2">
          <Rotulo className="text-gold">Pilas y apilado manual (materias Xyz)</Rotulo>
          <ul className="list-disc space-y-1 pl-5">
            <li><b className="text-paper">Apilar a mano:</b> arrastra una carta de tu mano o del campo <b>encima de otra carta</b> del campo para ponerla arriba (la carta del campo pasa a quedar debajo como material). También puedes usar «Apilar esta carta encima/debajo de otra…» desde el menú de una carta de tu mano, del campo o del Extra Deck, o «Poner cartas en esta pila…» desde el menú de una carta del campo.</li>
            <li><b className="text-paper">Encima o debajo:</b> al elegir una carta y hacer click sobre otra (o usar su menú) decide «Poner ENCIMA» —la elegida queda arriba y la base y sus materiales debajo, ideal para invocar un Xyz sobre sus tributos— o «Poner DEBAJO» —la elegida se agrega como material bajo la carta superior.</li>
            <li><b className="text-paper">Ver y sacar cada carta:</b> las pilas muestran una esquina con el número de cartas debajo. Haz <b>click en la carta superior</b> para abrir la pila y actuar sobre cada carta por separado: «→ Cementerio», «→ Mano», «→ Destierro», «→ Campo» (desapilar a una casilla libre), «→ Deck», «→ Extra», voltear o ver su información. Nada se quita automáticamente: tú decides cuándo se retira cada material.</li>
            <li><b className="text-paper">Mover la pila:</b> si mueves o envías la carta superior de una pila a otra zona, las cartas apiladas debajo la siguen. Para separar solo una, ábrela y elige esa carta.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <Rotulo className="text-gold">2. Reglas de cartas, efectos, cadenas y prioridad</Rotulo>
          <ul className="list-disc space-y-1 pl-5">
            <li><b className="text-paper">Regla de oro:</b> el texto de una carta prevalece sobre las reglas generales cuando hay contradicción.</li>
            <li><b className="text-paper">Categorías de cartas:</b> Monstruos y Mágicas (Normales: tu turno; Trampas: turno rival; Mixtas: ambos; Campo).</li>
          </ul>
        </section>

        <section className="space-y-2">
          <Rotulo className="text-gold">3. Reglas especializadas por tipo de carta</Rotulo>
          <ul className="list-disc space-y-1 pl-5">
            <li><b className="text-paper">Monstruos Géminis:</b> van en el Deck Principal. Pueden invocarse con o sin sacrificio; dependiendo de cuántos tributos se usaron tendrán más o menos efectos.</li>
            <li><b className="text-paper">Monstruos de Fusión:</b> van en el Deck Extra. Se invocan de Modo Especial (usualmente con Polimerización u otros efectos) usando los materiales indicados, los cuales se destierran.</li>
            <li><b className="text-paper">Monstruos de Sincronía:</b> van en el Deck Extra. Requieren 1 o más Cantantes (Tuners) más no-Cantantes cuya suma de Niveles sea igual al Nivel del Sincronía.</li>
            <li><b className="text-paper">Monstruos Xyz:</b> van en el Deck Extra. No tienen Nivel, sino Rango, por lo que son inmunes a efectos que dependan del número de estrellas. Sus tributos son monstruos del mismo número de estrellas, los cuales se colocan debajo del monstruo Xyz como materiales para activar sus efectos. Las materias pueden acumularse si se usa el monstruo Xyz como tributo para invocar otro; pero si el Xyz va al Cementerio, todas sus materias van al Cementerio.</li>
            <li><b className="text-paper">Monstruos Péndulo:</b> ocupan los extremos de las Zonas de Magias y Trampas como Escalas Péndulo. Permiten una Invocación por Péndulo por turno de monstruos con Nivel estrictamente entre ambas Escalas (desde la mano y desde el Deck Extra boca arriba) a las Zonas de Monstruos Extra. Todos los monstruos Péndulo destruidos van al Extra Deck boca arriba en lugar del Cementerio.</li>
            <li><b className="text-paper">Monstruos de Enlace (Link):</b> van en el Deck Extra. No tienen DEF ni Nivel, sino Clasificación de Enlace (Link Rating) y flechas. Se invocan usando materiales iguales al Link Rating (un Link puede contar como 1 o como su propio Link Rating). Deben invocarse a una Zona de Monstruos Extra libre o a una zona a la que apunte una flecha de enlace.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <Rotulo className="text-gold">Modo 2 vs 2</Rotulo>
          <ul className="list-disc space-y-1 pl-5">
            <li>Cuando dos jugadores se enfrentan a otros dos, se suman sus puntos de vida: cada equipo tiene <b className="text-paper">16000 LP</b>.</li>
            <li>Pierde el equipo al que se le acaben los LP o el que se quede sin cartas para robar/invocar según la situación de juego.</li>
            <li>No puedes invocar ni atacar con los monstruos de tu compañero, pero tu compañero puede activar sus efectos en tu turno si la carta lo permite.</li>
            <li>Solo puedes usar como tributo a los monstruos de tu compañero (y él los tuyos) cuando corresponda.</li>
            <li>Ambos jugadores pueden atacar a los jugadores enemigos en sus turnos.</li>
            <li>El orden de turnos es: 1A, 1B, 2A, 2B (siendo A y B los equipos).</li>
          </ul>
        </section>
      </div>
    </Modal>
  );
}
