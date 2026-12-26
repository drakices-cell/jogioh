import { useRef, useCallback } from "react";

type Opts = {
  onLongPress: (e: { clientX: number; clientY: number }) => void;
  onClick?: () => void;
  ms?: number;
  movePx?: number;
};

/**
 * Long-press that works on touch (iOS/Android) and mouse right-click.
 * - Touch: hold ~480ms => onLongPress. Tap => onClick.
 * - Mouse: right-click => onLongPress (via contextmenu). Left click => onClick.
 * - Suppresses native iOS image callout via onContextMenu preventDefault + CSS on element.
 */
export function useLongPress({ onLongPress, onClick, ms = 480, movePx = 10 }: Opts) {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const skipClick = useRef(false);

  const clear = useCallback(() => {
    if (timer.current != null) { window.clearTimeout(timer.current); timer.current = null; }
  }, []);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    fired.current = false;
    skipClick.current = false;
    start.current = { x: e.clientX, y: e.clientY };
    clear();
    timer.current = window.setTimeout(() => {
      timer.current = null;
      if (!start.current) return;
      fired.current = true;
      skipClick.current = true;
      // vibrate lightly on supported devices (not iOS Safari, but harmless)
      try { navigator.vibrate?.(12); } catch {}
      onLongPress({ clientX: start.current.x, clientY: start.current.y });
    }, ms);
  }, [onLongPress, ms, clear]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!start.current || timer.current == null) return;
    const dx = e.clientX - start.current.x;
    const dy = e.clientY - start.current.y;
    if (Math.abs(dx) > movePx || Math.abs(dy) > movePx) {
      clear();
      // don't null start so pointerup knows it was a move (no click)
      start.current = null;
    }
  }, [clear, movePx]);

  const onPointerUp = useCallback((_e: React.PointerEvent) => {
    const hadTimer = timer.current != null;
    clear();
    if (fired.current) {
      start.current = null;
      // keep skipClick true briefly to swallow compat click
      window.setTimeout(() => { skipClick.current = false; fired.current = false; }, 350);
      return;
    }
    if (hadTimer && start.current && onClick) {
      onClick();
    }
    start.current = null;
  }, [clear, onClick]);

  const onPointerCancel = useCallback(() => { clear(); start.current = null; }, [clear]);
  const onPointerLeave = useCallback((e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && (e.buttons & 1) === 0) { clear(); start.current = null; }
  }, [clear]);

  const onContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (skipClick.current || fired.current) return;
    // Desktop right-click (or iOS contextmenu event) => open menu
    skipClick.current = true;
    window.setTimeout(() => { skipClick.current = false; }, 350);
    onLongPress({ clientX: e.clientX, clientY: e.clientY });
  }, [onLongPress]);

  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if (skipClick.current) { e.preventDefault(); e.stopPropagation(); }
  }, []);

  const onDragStart = useCallback((e: React.DragEvent) => {
    // If a long-press was fired, don't start native drag.
    if (skipClick.current || fired.current) { e.preventDefault(); return; }
    clear();
  }, [clear]);

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onPointerLeave, onContextMenu, onClickCapture, onDragStart };
}
