import {
  ArrowUpRight,
  Highlighter,
  PenLine,
  Square,
  Hash,
  Grid3x3,
  MousePointer2,
  Hand,
  Circle,
  Minus,
  ScanSearch,
  Type,
  Droplets,
  Crop,
  Scan,
  Trash2,
  Check,
  Pipette,
} from "lucide-react";
import type { Tool, Style } from "@/lib/paint";
import { Button } from "./ui/button";

export const tools = {
  Select: [MousePointer2, "V", "Drag an object to move it. Resize with the corner handle."],
  Pan: [Hand, "H", "Drag the image to pan when zoomed in."],
  Crop: [Crop, "C", "Drag to keep part of the image. Undo restores the previous frame."],
  Rectangle: [Square, "R", "Drag to outline an area."],
  Ellipse: [Circle, "E", "Drag to circle an area."],
  Arrow: [ArrowUpRight, "A", "Drag towards the detail you want to point out."],
  Line: [Minus, "L", "Drag to draw a straight line."],
  Pen: [PenLine, "P", "Draw a freehand stroke."],
  Highlight: [Highlighter, "I", "Drag across text or an area."],
  Text: [Type, "T", "Click to place a label. Edit the text here."],
  Number: [Hash, "N", "Click to add the next step number."],
  Spotlight: [Scan, "S", "Drag to keep an area bright and dim the rest."],
  Magnify: [ScanSearch, "M", "Drag to enlarge a detail inside a lens."],
  Pixelate: [Grid3x3, "X", "Drag over an area to pixelate it."],
  Blur: [Droplets, "B", "Drag over an area to blur it."],
  Redact: [Square, "D", "Drag to cover sensitive details with a fully opaque color."],
} as const;
export const names = Object.keys(tools) as Tool[];

const palette = {
  Red: "#ef4444",
  Orange: "#ff8a21",
  Yellow: "#ffcf00",
  Teal: "#00997c",
  Blue: "#1971ea",
  Purple: "#8854da",
  Black: "#000000",
  White: "#ffffff",
};
const sizes: Partial<Record<Tool, [string, number, number]>> = {
  Number: ["Radius", 8, 128],
  Text: ["Font size", 8, 128],
  Pixelate: ["Block size", 2, 80],
  Blur: ["Blur radius", 1, 40],
  Magnify: ["Magnification", 2, 6],
  Line: ["Stroke", 1, 24],
  Arrow: ["Stroke", 1, 24],
  Rectangle: ["Stroke", 1, 24],
  Ellipse: ["Stroke", 1, 24],
  Pen: ["Stroke", 1, 24],
};
export function Inspector({
  active,
  style,
  change,
  remove,
  selected,
}: {
  active: Tool;
  style: Style;
  change: (v: Partial<Style>) => void;
  remove: () => void;
  selected: boolean;
}) {
  const [Icon, key, hint] = tools[active];
  const size = sizes[active];
  const hasColor = !["Pan", "Select", "Crop", "Blur", "Pixelate", "Spotlight"].includes(active);
  function slider(k: "size" | "opacity", label: string, min: number, max: number) {
    return (
      <label className="slider">
        <span className="row spread">
          {label}
          <span className="value">
            {style[k]}
            {k === "opacity" ? "%" : active === "Magnify" ? "×" : " px"}
          </span>
        </span>
        <input
          aria-label={label}
          type="range"
          min={min}
          max={max}
          value={style[k]}
          onChange={(e) => change({ [k]: +e.target.value })}
        />
      </label>
    );
  }
  return (
    <>
      <div className="studio-hint">
        <div className="row">
          <Icon />
          <strong>{active}</strong>
          <kbd>{key}</kbd>
        </div>
        <p>{selected ? "Drag to move or resize with the corner handle." : hint}</p>
      </div>
      {active === "Text" && (
        <label>
          Label text
          <input
            maxLength={120}
            value={style.text}
            onChange={(e) => change({ text: e.target.value })}
          />
        </label>
      )}
      {hasColor && (
        <div className="colors">
          <span className="row spread">
            Color<output>{style.color.toUpperCase()}</output>
          </span>
          <div>
            {Object.entries(palette).map(([name, c]) => (
              <button
                key={c}
                type="button"
                aria-pressed={style.color === c}
                aria-label={name + " " + c}
                title={c}
                style={{
                  background: c,
                  color: ["White", "Yellow", "Orange", "Red", "Teal"].includes(name)
                    ? "black"
                    : "white",
                }}
                onClick={() => change({ color: c })}
              >
                {style.color === c && <Check />}
              </button>
            ))}
            <label title="Custom color">
              <Pipette />
              <input
                aria-label="Tool color"
                type="color"
                value={style.color}
                onChange={(e) => change({ color: e.target.value })}
              />
            </label>
          </div>
        </div>
      )}
      {size && slider("size", ...size)}
      {(active === "Spotlight" || (hasColor && !["Redact", "Magnify"].includes(active))) &&
        slider("opacity", active === "Spotlight" ? "Dim background" : "Opacity", 1, 100)}
      {selected && (
        <Button variant="destructive" title="Delete selection" onClick={remove}>
          <Trash2 />
          Delete
        </Button>
      )}
    </>
  );
}
