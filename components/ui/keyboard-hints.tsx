"use client";
import { useEffect, useRef } from "react";

// Mouse users have the native title. Show the same shortcut hint on keyboard focus.
export function KeyboardHints() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tip = ref.current;
    if (!tip?.showPopover) return;
    function hide() {
      if (tip?.matches(":popover-open")) tip.hidePopover();
    }
    function focus(event: FocusEvent) {
      hide();
      const button = event.target;
      if (
        !tip ||
        !(button instanceof HTMLButtonElement) ||
        !button.title ||
        !button.matches(":focus-visible") ||
        button.textContent.trim()
      )
        return;
      tip.textContent = button.title;
      tip.showPopover();
      const r = button.getBoundingClientRect();
      const left = r.left + (r.width - tip.offsetWidth) / 2;
      tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, left)) + "px";
      tip.style.top =
        (r.bottom + tip.offsetHeight + 10 < innerHeight
          ? r.bottom + 6
          : r.top - tip.offsetHeight - 6) + "px";
    }
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") hide();
    }
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", hide);
    document.addEventListener("keydown", key);
    document.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("keydown", key);
      document.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, []);
  return <div aria-hidden="true" popover="manual" ref={ref} className="keyboard-hint" />;
}
