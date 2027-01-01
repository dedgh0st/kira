"use client";
import { useEffect, useRef, useState, useLayoutEffect, type PointerEvent } from "react";
import {
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Scan,
  ShieldCheck,
  LockKeyhole,
  ScanLine,
  Eye,
} from "lucide-react";
import { Button } from "./ui/button";
import {
  paint,
  bounds,
  frame,
  defaults,
  transform,
  type Shape,
  type Style,
  type Point,
  type Tool,
} from "@/lib/paint";
import { Inspector, tools, names } from "./studio-tools";

type Gesture = {
  at: Point;
  base: Shape[];
  index: number;
  action: "draw" | "pan" | "move" | "resize" | "crop";
};

export default function Studio({
  img,
  close,
  apply,
  position,
  skip,
}: {
  img: ImageBitmap;
  close: () => void;
  apply: (png: Blob, pixelated: boolean) => Promise<void>;
  position?: string;
  skip?: () => void;
}) {
  const surface = useRef<HTMLCanvasElement>(null),
    area = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [tool, setTool] = useState<Tool>("Rectangle"),
    [styles, setStyles] = useState<Partial<Record<Tool, Style>>>({});
  const [scale, setScale] = useState<number | null>(null),
    [fit, setFit] = useState(1);
  const zoom = scale ?? fit;
  const [objects, setObjects] = useState<Shape[]>([]),
    [selected, select] = useState(-1);
  const [cropping, mark] = useState<Shape>();
  const [past, history] = useState<Shape[][]>([]),
    [future, forward] = useState<Shape[][]>([]);
  const [busy, working] = useState(false),
    [error, notice] = useState(""),
    [preview, view] = useState(false);
  const crop = frame(img, objects);
  const active = objects[selected]?.tool ?? tool,
    style = objects[selected] ?? styles[tool] ?? defaults(tool);
  const box = cropping ? bounds(cropping) : objects[selected] && bounds(objects[selected]);
  const lossy = objects.some((s) => s.tool === "Pixelate" || s.tool === "Blur");
  const count = objects.filter((s) => s.tool !== "Crop").length;
  useLayoutEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      modal?.close();
    };
  }, []);
  useLayoutEffect(() => {
    const e = area.current;
    if (!e) return;
    const resize = () =>
      setFit(
        Math.max(0.001, Math.min(1, (e.clientWidth - 40) / crop.w, (e.clientHeight - 40) / crop.h)),
      );
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(e);
    return () => observer.disconnect();
  }, [crop.w, crop.h]);
  useEffect(() => {
    if (!surface.current) return;
    try {
      paint(surface.current, img, objects);
      notice("");
    } catch (e) {
      notice(e instanceof Error ? e.message : "Unable to render this image.");
    }
  }, [objects, img]);

  function remember(base: Shape[]) {
    history((prev) => [...prev.slice(-49), base]);
    forward([]);
  }
  function commit(next: Shape[]) {
    remember(objects);
    setObjects(next);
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
    if (selected < 0 || busy || gesture.current) return;
    commit(objects.filter((_, i) => i !== selected));
    select(-1);
  }
  function choose(name: Tool) {
    if (gesture.current || busy) return;
    view(false);
    select(-1);
    setTool(name);
  }
  function point(e: PointerEvent) {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: crop.x + Math.max(0, Math.min(crop.w, ((e.clientX - r.left) * crop.w) / r.width)),
      y: crop.y + Math.max(0, Math.min(crop.h, ((e.clientY - r.top) * crop.h) / r.height)),
    };
  }
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (busy || !e.isPrimary || gesture.current || e.button !== 0) return;
    e.currentTarget.focus({ preventScroll: true });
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
        if (s.tool === "Crop") return false;
        const { x, y, w, h } = bounds(s),
          p = 6 / zoom;
        return at.x >= x - p && at.x <= x + w + p && at.y >= y - p && at.y <= y + h + p;
      });
      select(index);
      if (index < 0) return;
      const { x, y, w, h } = bounds(objects[index]);
      const resize = Math.hypot(x + w - at.x, y + h - at.y) < 10 / zoom;
      gesture.current = { at, index, base: objects, action: resize ? "resize" : "move" };
      return;
    }
    select(-1);
    const shape = { ...style, tool, points: [at, at] };
    if (tool === "Number" || tool === "Text") {
      commit([...objects, shape]);
      if (tool === "Text") {
        setTool("Select");
        select(objects.length);
      }
      return;
    }
    gesture.current = {
      at,
      base: objects,
      index: objects.length,
      action: tool === "Crop" ? "crop" : "draw",
    };
    if (tool === "Crop") mark(shape);
    else setObjects([...objects, shape]);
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
    if (g.action === "crop") {
      mark({ ...style, tool: "Crop", points: [g.at, pt] });
      return;
    }
    if (g.action === "draw") {
      setObjects((old) =>
        old.map((s, i) =>
          i !== g.index ? s : { ...s, points: s.tool === "Pen" ? [...s.points, pt] : [g.at, pt] },
        ),
      );
      return;
    }
    setObjects(
      g.base.map((s, i) =>
        i === g.index ? transform(s, g.at, pt, g.action === "resize", crop) : s,
      ),
    );
  }
  function end(e: PointerEvent) {
    const g = gesture.current;
    if (!g || !e.isPrimary) return;
    const pt = point(e);
    if (
      e.type === "pointercancel" ||
      (Math.hypot(pt.x - g.at.x, pt.y - g.at.y) < 0.5 && tool !== "Pen")
    )
      setObjects(g.base);
    else if (g.action === "crop") {
      const shape = { ...style, tool: "Crop" as const, points: [g.at, pt] };
      const { w, h } = bounds(shape);
      if (w > 1 && h > 1) {
        commit([...objects, shape]);
        setScale(null);
        setTool("Select");
      }
    } else if (g.action !== "pan") {
      drag(e);
      remember(g.base);
    }
    mark(undefined);
    gesture.current = null;
  }
  function change(value: Partial<Style>) {
    if (gesture.current) return;
    if (active === "Spotlight" && value.opacity !== undefined) {
      setStyles({ ...styles, Spotlight: { ...defaults("Spotlight"), opacity: value.opacity } });
      if (objects.some((s) => s.tool === "Spotlight"))
        commit(objects.map((s) => (s.tool === "Spotlight" ? { ...s, ...value } : s)));
    } else if (selected >= 0)
      commit(objects.map((s, i) => (i === selected ? { ...s, ...value } : s)));
    else setStyles({ ...styles, [tool]: { ...style, ...value } });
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
      await apply(blob, lossy);
    } catch (e) {
      notice(e instanceof Error ? e.message : "Save failed");
      working(false);
    }
  }
  const zoomBy = (factor: number) =>
    setScale(Math.min(10, Math.max(Math.min(0.05, fit), zoom * factor)));
  return (
    <dialog
      ref={dialog}
      className="studio"
      aria-label="Evidence Studio"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onKeyDown={(e) => {
        if (busy || gesture.current || e.altKey) return;
        if (e.target instanceof HTMLInputElement && e.target.type === "text") return;
        const key = e.key.toUpperCase();
        if (e.metaKey || e.ctrlKey) {
          if (key === "Z" || key === "Y") {
            e.preventDefault();
            undo(key === "Y" || e.shiftKey);
          }
          return;
        }
        if (key === "+" || key === "=") zoomBy(1.25);
        else if (key === "-") zoomBy(0.8);
        else if (key === "0") setScale(null);
        else if (!preview) {
          if (key === "DELETE" || key === "BACKSPACE") {
            e.preventDefault();
            remove();
          }
          const next = names.find((n) => tools[n][1] === key);
          if (next) choose(next);
        }
      }}
    >
      <div className="studio-top">
        <h2 className="row">
          <ScanLine />
          Evidence Studio {position && <small>{position}</small>}
        </h2>
        <div className="row studio-controls">
          <Button
            size="icon"
            variant="ghost"
            disabled={busy || !past.length}
            title="Undo"
            onClick={() => undo()}
          >
            <Undo2 />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={busy || !future.length}
            title="Redo"
            onClick={() => undo(true)}
          >
            <Redo2 />
          </Button>
          <i />
          <Button size="icon" variant="ghost" title="Zoom out" onClick={() => zoomBy(0.8)}>
            <ZoomOut />
          </Button>
          <Button variant="ghost" title="Actual size" onClick={() => setScale(1)}>
            {Math.round(zoom * 100)}%
          </Button>
          <Button size="icon" variant="ghost" title="Zoom in" onClick={() => zoomBy(1.25)}>
            <ZoomIn />
          </Button>
          <Button size="icon" variant="ghost" title="Fit" onClick={() => setScale(null)}>
            <Scan />
          </Button>
        </div>
        <div className="row studio-actions">
          <Button variant="ghost" disabled={busy} onClick={close}>
            Cancel
          </Button>
          {skip && (
            <Button variant="outline" disabled={busy} onClick={skip}>
              Skip
            </Button>
          )}
          {preview ? (
            <>
              <Button variant="outline" disabled={busy} onClick={() => view(false)}>
                Edit
              </Button>
              <Button disabled={busy} onClick={submit}>
                <ShieldCheck />
                {busy ? "Saving…" : error ? "Retry" : "Apply"}
              </Button>
            </>
          ) : (
            <Button
              disabled={!!error}
              onClick={() => {
                select(-1);
                view(true);
              }}
            >
              <Eye />
              Preview
            </Button>
          )}
        </div>
      </div>
      <fieldset className="studio-tools" aria-label="Tools">
        {names.map((name) => {
          const [Icon, key] = tools[name];
          return (
            <button
              type="button"
              key={name}
              title={name + " (" + key + ")"}
              aria-label={name}
              aria-keyshortcuts={key}
              disabled={busy}
              aria-pressed={tool === name && !preview}
              onClick={() => choose(name)}
            >
              <Icon fill={name === "Redact" ? "currentColor" : "none"} />
              <span>{name}</span>
              <kbd>{key}</kbd>
            </button>
          );
        })}
      </fieldset>
      <div className="art" ref={area}>
        <div
          className="art-frame"
          style={{ width: Math.max(1, crop.w * zoom), height: Math.max(1, crop.h * zoom) }}
        >
          <canvas
            aria-label="Edit screenshot"
            ref={surface}
            tabIndex={0}
            style={{
              cursor: preview || tool === "Pan" ? "grab" : tool === "Select" ? "move" : "crosshair",
            }}
            onPointerDown={start}
            onPointerMove={drag}
            onPointerUp={end}
            onPointerCancel={end}
          />
          {box && (
            <span
              className={cropping ? "selection cropping" : "selection"}
              style={{
                left: (box.x - crop.x) * zoom,
                top: (box.y - crop.y) * zoom,
                width: box.w * zoom,
                height: box.h * zoom,
              }}
            />
          )}
        </div>
      </div>
      <div className="studio-inspector">
        {preview ? (
          <div className="studio-hint">
            <div className="row">
              <ShieldCheck />
              <strong>Final preview</strong>
            </div>
            <p>
              Check for sensitive details. Apply saves a flattened PNG. You cannot undo applied
              edits.
            </p>
          </div>
        ) : (
          <Inspector
            active={active}
            style={style}
            change={change}
            remove={remove}
            selected={selected >= 0}
          />
        )}
        {(lossy || active === "Pixelate" || active === "Blur") && (
          <p className="studio-warning">
            Pixelation and blur can leave text readable. Use Redact for secrets.
          </p>
        )}
        {error && (
          <p className="studio-warning" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="studio-status row spread">
        <span className="row">
          <LockKeyhole />
          Local editing<span>Only the flattened PNG is uploaded on Apply</span>
        </span>
        <span>
          {crop.w} × {crop.h} px · {count} {count === 1 ? "object" : "objects"}
        </span>
      </div>
    </dialog>
  );
}
