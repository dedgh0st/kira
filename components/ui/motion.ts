"use client";
import { animate } from "framer-motion";
import { useLayoutEffect, useRef } from "react";

function reduced() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Animate the existing node. Remounting a panel loses selection and undo history.
export function useReveal<T extends HTMLElement>(identity: string, action = false) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || reduced()) return;
    const control = animate(
      element,
      { opacity: [action ? 0.5 : 0.86, 1] },
      { duration: action ? 0.16 : 0.2, ease: "easeOut" },
    );
    return () => control.cancel();
  }, [identity, action]);
  return ref;
}

// Feedback follows the keyed node after a move, without transforming drag targets.
export function useMoveFeedback() {
  const moved = useRef<{ row: HTMLElement; focus: HTMLElement | null } | null>(null);
  useLayoutEffect(() => {
    const item = moved.current;
    if (!item) return;
    moved.current = null;
    const { row, focus } = item;
    if (document.activeElement === document.body && focus?.isConnected)
      focus.focus({ preventScroll: true });
    if (row && !reduced())
      animate(
        row,
        { boxShadow: ["inset 3px 0 0 #15ac90", "inset 3px 0 0 transparent"] },
        { duration: 0.46, ease: "easeOut" },
      );
  });
  return (selector: string) => {
    const row = document.querySelector<HTMLElement>(selector);
    if (row)
      moved.current = {
        row,
        focus: row.contains(document.activeElement)
          ? (document.activeElement as HTMLElement)
          : null,
      };
  };
}
