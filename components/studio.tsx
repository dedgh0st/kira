"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowUpRight,
  Highlighter,
  PenLine,
  Square,
  Hash,
  Grid3x3,
  Square as SquareFill,
  MousePointer2,
  Hand,
  Undo2,
  Redo2,
  Trash2,
  ZoomIn,
  ZoomOut,
  Scan,
  ShieldCheck,
} from "lucide-react";
import { Button } from "./ui/button";
import { paint, bounds, type Shape, type Point, type Tool } from "@/lib/paint";

const tools = {
  Select: MousePointer2,
  Pan: Hand,
  Highlight: Highlighter,
  Pen: PenLine,
  Arrow: ArrowUpRight,
  Number: Hash,
  Rectangle: Square,
  Pixelate: Grid3x3,
  Redact: SquareFill,
};
type Gesture = {
  at: Point;
  base: Shape[];
  index: number;
  action: "draw" | "pan" | "move" | "resize";
};
export default function Studio({
  img,
  close,
  apply,
}: {
  img: ImageBitmap;
  close: () => void;
  apply: (png: Blob, pixelated: boolean) => Promise<void>;
}) {
  const surface = useRef<HTMLCanvasElement>(null),
    area = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [tool, setTool] = useState<Tool>("Rectangle"),
    [color, setColor] = useState("#ef4444"),
    [size, setSize] = useState(4);
  const [zoom, setZoom] = useState(1),
    [objects, setObjects] = useState<Shape[]>([]),
    [selected, select] = useState(-1);
  const [past, history] = useState<Shape[][]>([]),
    [future, forward] = useState<Shape[][]>([]);
  const [busy, working] = useState(false),
    [error, notice] = useState("");
  const [preview, view] = useState(false);
  const fit = () => {
    const e = area.current;
    if (!e) return;
    setZoom(Math.min(1, (e.clientWidth - 40) / img.width, (e.clientHeight - 40) / img.height));
  };
  useEffect(() => {
    dialog.current?.showModal();
    fit();
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  useEffect(() => {
    if (!surface.current) return;
    try {
      paint(surface.current, img, objects);
    } catch {
      notice("Unable to render this image. Cancel and try a smaller file.");
    }
  }, [objects, img]);
  function remember(base: Shape[]) {
    history((prev) => [...prev.slice(-49), base]);
    forward([]);
  }
  function undo(redo = false) {
    const source = redo ? future : past;
    const last = source.at(-1);
    if (!last || busy || gesture.current) return;
    if (redo) {
      history([...past, objects]);
      forward(source.slice(0, -1));
    } else {
      forward([...future, objects]);
      history(source.slice(0, -1));
    }
    setObjects(last);
    select(-1);
    view(false);
  }
  function remove() {
    if (selected < 0 || busy) return;
    remember(objects);
    setObjects(objects.filter((_, i) => i !== selected));
    select(-1);
  }
  function point(e: PointerEvent) {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(img.width, ((e.clientX - r.left) * img.width) / r.width)),
      y: Math.max(0, Math.min(img.height, ((e.clientY - r.top) * img.height) / r.height)),
    };
  }
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (busy || !e.isPrimary || gesture.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = point(e);
    if (tool === "Pan" || preview) {
      gesture.current = {
        at: { x: e.clientX, y: e.clientY },
        base: objects,
        index: -1,
        action: "pan",
      };
      return;
    }
    if (tool === "Select") {
      const index = objects.findLastIndex((s) => {
        const { x, y, w, h } = bounds(s),
          p = 8 / zoom;
        return at.x >= x - p && at.x <= x + w + p && at.y >= y - p && at.y <= y + h + p;
      });
      select(index);
      if (index < 0) return;
      const s = objects[index],
        { x, y, w, h } = bounds(s);
      const resize = s.tool !== "Number" && Math.hypot(x + w - at.x, y + h - at.y) < 16 / zoom;
      gesture.current = { at, index, base: objects, action: resize ? "resize" : "move" };
      setColor(s.color);
      setSize(s.size);
      return;
    }
    select(-1);
    gesture.current = { at, base: objects, index: objects.length, action: "draw" };
    setObjects([...objects, { tool, color, size, points: [at, at] }]);
  }
  function drag(e: PointerEvent) {
    const g = gesture.current;
    if (!g || !e.isPrimary) return;
    if (g.action === "pan") {
      area.current?.scrollBy(g.at.x - e.clientX, g.at.y - e.clientY);
      g.at = { x: e.clientX, y: e.clientY };
      return;
    }
    const pt = point(e);
    if (g.action === "draw") {
      setObjects((old) =>
        old.map((s, i) =>
          i !== g.index || s.tool === "Number"
            ? s
            : { ...s, points: s.tool === "Pen" ? [...s.points, pt] : [g.at, pt] },
        ),
      );
      return;
    }
    const { x, y, w, h } = bounds(g.base[g.index]);
    const dx = Math.max(-x, Math.min(img.width - x - w, pt.x - g.at.x)),
      dy = Math.max(-y, Math.min(img.height - y - h, pt.y - g.at.y));
    setObjects(
      g.base.map((s, i) =>
        i === g.index
          ? {
              ...s,
              points: s.points.map((p) =>
                g.action === "move"
                  ? { x: p.x + dx, y: p.y + dy }
                  : {
                      x: x + ((p.x - x) * Math.max(1, pt.x - x)) / w,
                      y: y + ((p.y - y) * Math.max(1, pt.y - y)) / h,
                    },
              ),
            }
          : s,
      ),
    );
  }
  function end(e: PointerEvent) {
    const g = gesture.current;
    if (!g || !e.isPrimary) return;
    if (e.type === "pointercancel") setObjects(g.base);
    else if (g.action !== "pan") {
      drag(e);
      remember(g.base);
    }
    gesture.current = null;
  }
  function change(value: Partial<Shape>) {
    if (selected >= 0) {
      remember(objects);
      setObjects(objects.map((s, i) => (i === selected ? { ...s, ...value } : s)));
    }
  }
  async function submit() {
    working(true);
    notice("");
    try {
      const canvas = surface.current;
      if (!canvas) throw Error("Editor unavailable");
      paint(canvas, img, objects);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(Error("Cannot render PNG"))), "image/png"),
      );
      await apply(
        blob,
        objects.some((s) => s.tool === "Pixelate"),
      );
    } catch (e) {
      notice(e instanceof Error ? e.message : "Save failed");
      working(false);
    }
  }
  const box = objects[selected] && bounds(objects[selected]);
  const pixel = objects.some((s) => s.tool === "Pixelate") || tool === "Pixelate";
  return (
    <dialog
      ref={dialog}
      className="studio"
      aria-label="Evidence editor"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
          e.preventDefault();
          undo(e.shiftKey);
        }
        if (!preview && (e.key === "Delete" || e.key === "Backspace")) remove();
      }}
    >
      <div className="row spread">
        <h2>Evidence editor</h2>
        <span className="tiny">
          {img.width} × {img.height} · Local preview
        </span>
      </div>
      <div className="tools">
        {(Object.keys(tools) as Tool[]).map((name) => {
          const Icon = tools[name];
          return (
            <button
              type="button"
              key={name}
              aria-pressed={tool === name && !preview}
              disabled={busy}
              onClick={() => {
                view(false);
                select(-1);
                setTool(name);
                setColor(
                  name === "Redact" ? "#000000" : name === "Highlight" ? "#ffcf00" : "#ef4444",
                );
              }}
            >
              <Icon fill={name === "Redact" ? "currentColor" : "none"} />
              {name}
            </button>
          );
        })}
      </div>
      <div className="row wrap controls">
        <input
          aria-label="Tool color"
          type="color"
          value={color}
          onChange={(e) => {
            setColor(e.target.value);
            change({ color: e.target.value });
          }}
          disabled={busy || preview}
        />
        <span>{tool === "Pixelate" ? "Block size" : "Size"}</span>
        <input
          type="range"
          aria-label="Size"
          min="1"
          max="12"
          value={size}
          disabled={busy || preview}
          onChange={(e) => {
            setSize(+e.target.value);
            change({ size: +e.target.value });
          }}
        />
        <Button variant="ghost" disabled={busy || !past.length} title="Undo" onClick={() => undo()}>
          <Undo2 />
        </Button>
        <Button
          variant="ghost"
          disabled={busy || !future.length}
          title="Redo"
          onClick={() => undo(true)}
        >
          <Redo2 />
        </Button>
        <Button
          variant="ghost"
          title="Delete selection"
          onClick={remove}
          disabled={busy || selected === -1}
        >
          <Trash2 />
        </Button>
        <span className="grow" />
        <Button
          variant="ghost"
          title="Zoom out"
          onClick={() => setZoom(Math.max(0.01, zoom / 1.25))}
        >
          <ZoomOut />
        </Button>
        <Button variant="ghost" title="Actual size" onClick={() => setZoom(1)}>
          {Math.round(zoom * 100)}%
        </Button>
        <Button variant="ghost" title="Zoom in" onClick={() => setZoom(Math.min(10, zoom * 1.25))}>
          <ZoomIn />
        </Button>
        <Button variant="ghost" title="Fit" onClick={fit}>
          <Scan />
        </Button>
      </div>
      <div className="art" ref={area}>
        <div
          style={{
            width: Math.round(img.width * zoom),
            height: Math.round(img.height * zoom),
            position: "relative",
            margin: "auto",
            flex: "none",
          }}
        >
          <canvas
            aria-label="Edit screenshot"
            ref={surface}
            width={img.width}
            height={img.height}
            style={{
              width: "100%",
              height: "100%",
              cursor: preview || tool === "Pan" ? "grab" : tool === "Select" ? "move" : "crosshair",
              touchAction: "none",
            }}
            onPointerDown={start}
            onPointerMove={drag}
            onPointerUp={end}
            onPointerCancel={end}
          />
          {box && (
            <span
              className="selection"
              style={{
                left: box.x * zoom,
                top: box.y * zoom,
                width: box.w * zoom,
                height: box.h * zoom,
              }}
            />
          )}
        </div>
      </div>
      <div className="row spread wrap">
        <div className="note">
          {error ||
            (pixel
              ? "Pixelation can leave text readable. Use Redact for secrets."
              : "Only the flattened PNG will be saved. Applied edits cannot be undone.")}
        </div>
        <div className="row">
          <Button variant="outline" disabled={busy} onClick={close}>
            Cancel
          </Button>
          {preview ? (
            <>
              <Button variant="outline" disabled={busy} onClick={() => view(false)}>
                Edit
              </Button>
              <Button disabled={busy} onClick={submit}>
                {busy ? "Saving…" : error ? "Retry" : "Apply"}
              </Button>
            </>
          ) : (
            <Button
              onClick={() => {
                select(-1);
                view(true);
              }}
            >
              <ShieldCheck />
              Preview
            </Button>
          )}
        </div>
      </div>
    </dialog>
  );
}
