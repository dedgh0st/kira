import { useRef, useState, useEffect, type PointerEvent } from "react";
import { GripVertical, Braces } from "lucide-react";
import { standard, tokens, typefaces } from "@/lib/page-design";
import type { Report } from "@/lib/model";
import { Button } from "./ui/button";

export function VariableField({
  name,
  value,
  update,
  max,
  rows,
  placeholder,
  reviewKey,
  compact = false,
}: {
  name: string;
  value: string;
  update: (v: string) => void;
  max: number;
  rows?: number;
  placeholder?: string;
  reviewKey?: string;
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null),
    area = useRef<HTMLTextAreaElement>(null);
  const [error, notice] = useState("");
  function insert(key: string) {
    const field = input.current ?? area.current;
    if (!field || !key) return;
    const start = field.selectionStart ?? value.length,
      end = field.selectionEnd ?? value.length;
    const token = "{{" + key + "}}";
    const next = value.slice(0, start) + token + value.slice(end);
    if (next.length > max) {
      notice("Not enough space to insert this variable.");
      return;
    }
    notice("");
    update(next);
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(start + token.length, start + token.length);
    });
  }
  const props = {
    "data-review": reviewKey,
    "aria-label": name,
    maxLength: max,
    value,
    placeholder,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      notice("");
      update(e.target.value);
    },
  };
  return (
    <div className="variable-field">
      <div className="row spread">
        <strong>{compact ? "Starter text" : name}</strong>
        <label className="row">
          <Braces />
          Insert variable
          <select
            aria-label={"Insert variable in " + name}
            value=""
            onChange={(e) => insert(e.target.value)}
          >
            <option value="">Insert variable</option>
            {tokens.map((key) => (
              <option key={key} value={key}>
                {"{{" + key + "}}"}
              </option>
            ))}
          </select>
        </label>
      </div>
      {rows ? <textarea ref={area} rows={rows} {...props} /> : <input ref={input} {...props} />}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}

export function PageControls({ d, patch }: { d: Report; patch: (v: Partial<Report>) => void }) {
  const margins = d.margins ?? standard;
  return (
    <div className="panel stack">
      <h2>Typography & margins</h2>
      <div className="duo">
        <label>
          Typeface
          <select
            value={d.font ?? "Default"}
            onChange={(e) => patch({ font: e.target.value as Report["font"] })}
          >
            {typefaces.map((font) => (
              <option key={font}>{font}</option>
            ))}
          </select>
        </label>
        <label>
          Body size
          <select
            value={d.bodySize ?? 10}
            onChange={(e) => patch({ bodySize: Number(e.target.value) })}
          >
            {[9, 10, 11, 12, 13, 14].map((size) => (
              <option key={size} value={size}>
                {size} pt
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row spread">
        <strong>A4 margins · mm</strong>
        <Button variant="ghost" size="sm" onClick={() => patch({ margins: undefined })}>
          Reset margins
        </Button>
      </div>
      <div className="margin-grid">
        {(["top", "right", "bottom", "left"] as const).map((side) => (
          <label key={side}>
            {side}
            <select
              aria-label={side + " margin"}
              value={margins[side]}
              onChange={(e) => patch({ margins: { ...margins, [side]: Number(e.target.value) } })}
            >
              {Array.from({ length: 20 }, (_, i) => (
                <option key={i + 16}>{i + 16}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <small>
        PDF embeds the selected font. Install the same typeface in Word for matching text metrics.
      </small>
    </div>
  );
}

function at(x: number, y: number) {
  const index = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-section-index]")
    ?.dataset.sectionIndex;
  return index === undefined ? undefined : Number(index);
}
export function SectionGrip({
  index,
  title,
  drop,
  hover,
}: {
  index: number;
  title: string;
  drop: (to: number) => void;
  hover: (index?: number) => void;
}) {
  const point = useRef<{ x: number; y: number } | undefined>(undefined);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function end() {
    cancelAnimationFrame(frame.current);
    point.current = undefined;
    hover();
  }
  function start(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const scroller = e.currentTarget.closest(".template-edit");
    point.current = { x: e.clientX, y: e.clientY };
    function step() {
      const pt = point.current;
      if (!pt) return;
      const rect = scroller?.getBoundingClientRect();
      const dy =
        pt.y < (rect?.top ?? 0) + 50
          ? -10
          : pt.y > (rect?.bottom ?? window.innerHeight) - 50
            ? 10
            : 0;
      if (dy) (scroller ?? window).scrollBy(0, dy);
      hover(at(pt.x, pt.y));
      frame.current = requestAnimationFrame(step);
    }
    step();
  }
  return (
    <button
      type="button"
      aria-label={"Drag " + title}
      title={"Drag " + title}
      className="section-grip"
      onPointerDown={start}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          point.current = { x: e.clientX, y: e.clientY };
      }}
      onLostPointerCapture={end}
      onPointerCancel={end}
      onPointerUp={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const to = at(e.clientX, e.clientY);
        end();
        if (to !== undefined && to !== index) drop(to);
      }}
    >
      <GripVertical />
    </button>
  );
}
