"use client";
import { useMoveFeedback } from "./ui/motion";
import { useState, useEffect, useRef } from "react";
import {
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  GripVertical,
  Scan,
  Trash2,
  X,
} from "lucide-react";
import type { Evidence } from "@/lib/model";
import { imageURL, message } from "@/lib/client";
import { decode } from "@/lib/paint";
import { Field, Modal } from "./ui/common";
import { Button } from "./ui/button";
import Studio from "./studio";

export type Queue = {
  files: Blob[];
  index: number;
  old?: Evidence;
  logo?: boolean;
  finding?: string;
};

export function Session({
  queue,
  close,
  advance,
  apply,
}: {
  queue: Queue;
  close: () => void;
  advance: () => void;
  apply: (blob: Blob, pixelated: boolean) => Promise<void>;
}) {
  const [img, setImage] = useState<ImageBitmap>();
  const [error, setError] = useState("");
  const { files, index } = queue;
  const total = index + files.length;
  const position = total > 1 ? index + 1 + " / " + total : undefined;
  const skip = files.length > 1 ? advance : undefined;
  useEffect(() => {
    let cancelled = false;
    let bitmap: ImageBitmap | undefined;
    decode(files[0])
      .then((image) => {
        if (cancelled) image.close();
        else {
          bitmap = image;
          setImage(image);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(message(e));
      });
    return () => {
      cancelled = true;
      bitmap?.close();
    };
  }, [files]);
  return img ? (
    <Studio img={img} close={close} apply={apply} position={position} skip={skip} />
  ) : (
    <Modal title={"Evidence Studio " + (position ?? "")} close={close}>
      <p role="status">{error || "Opening image locally…"}</p>
      <div className="row mt-4">
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        {skip && <Button onClick={skip}>Skip</Button>}
      </div>
    </Modal>
  );
}

function saveImage(item: Evidence, label: string) {
  return (
    <Button variant="outline" asChild>
      <a href={imageURL(item.id)} download={label.replace(" ", "-") + ".png"}>
        <Download />
        Download PNG
      </a>
    </Button>
  );
}

function Viewer({
  pictures,
  index,
  figure,
  close,
}: {
  pictures: Evidence[];
  index: number;
  figure: (i: number) => string;
  close: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [i, show] = useState(index);
  const p = pictures[i],
    label = figure(i);
  useEffect(() => {
    const el = modal.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={modal}
      className="figure-viewer"
      aria-label="Evidence viewer"
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" && i > 0) show(i - 1);
        if (e.key === "ArrowRight" && i + 1 < pictures.length) show(i + 1);
      }}
    >
      <div className="row spread">
        <strong>{label}</strong>
        {saveImage(p, label)}
        <Button variant="ghost" size="icon" title="Close" onClick={close}>
          <X />
        </Button>
      </div>
      <img src={imageURL(p.id)} alt={p.caption || label} />
      <div className="row spread">
        <Button
          variant="ghost"
          size="icon"
          title="Previous image"
          disabled={!i}
          onClick={() => show(i - 1)}
        >
          <ChevronLeft />
        </Button>
        <span>{p.caption || label}</span>
        <Button
          variant="ghost"
          size="icon"
          title="Next image"
          disabled={i === pictures.length - 1}
          onClick={() => show(i + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </dialog>
  );
}

export function Figures({
  pictures,
  number,
  update,
  edit,
}: {
  pictures: Evidence[];
  number: number;
  update: (pictures: Evidence[]) => void;
  edit: (p: Evidence) => void;
}) {
  const [viewer, view] = useState<number>();
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const [source, drag] = useState<number>();
  const [target, over] = useState<number>();
  const figure = (i: number) => "Figure " + number + "." + (i + 1);
  const rememberMove = useMoveFeedback();
  function move(from: number, to: number) {
    rememberMove(`.figure-card[data-index="${from}"]`);
    const next = pictures.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    update(next);
  }
  function destination(x: number, y: number) {
    const value = document.elementFromPoint(x, y)?.closest<HTMLElement>(".figure-card")
      ?.dataset.index;
    return value === undefined ? undefined : Number(value);
  }
  useEffect(() => {
    if (source === undefined) return;
    let frame: number;
    function scroll() {
      const pt = pointer.current;
      if (!pt) return;
      const dy = pt.y < 52 ? -12 : pt.y > window.innerHeight - 52 ? 12 : 0;
      if (dy) window.scrollBy(0, dy);
      over(destination(pt.x, pt.y));
      frame = requestAnimationFrame(scroll);
    }
    scroll();
    return () => cancelAnimationFrame(frame);
  }, [source]);
  function end() {
    pointer.current = null;
    drag(undefined);
    over(undefined);
  }
  function patch(i: number, fields: Partial<Evidence>) {
    update(pictures.map((p, j) => (i === j ? { ...p, ...fields } : p)));
  }
  return (
    <>
      {pictures.map((p, i) => (
        <fieldset
          key={p.id}
          aria-label={figure(i) + " evidence"}
          className="stack figure-card"
          data-target={target === i && source !== i}
          data-index={i}
          data-dragging={source === i}
        >
          <button
            type="button"
            className="figure-open"
            data-review={"view-" + p.id}
            aria-label={"View " + figure(i)}
            onClick={() => view(i)}
          >
            <img
              className="evidence"
              draggable={false}
              src={imageURL(p.id)}
              alt={p.caption || "Evidence"}
            />
            <span>
              <Expand />
            </span>
          </button>
          <div className="row wrap">
            <Button
              variant="ghost"
              size="icon"
              title="Drag to reorder"
              className="figure-grip"
              disabled={pictures.length === 1}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                pointer.current = { x: e.clientX, y: e.clientY };
                drag(i);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  pointer.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerUp={(e) => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                const to = destination(e.clientX, e.clientY);
                if (to !== undefined && to !== i) move(i, to);
                end();
              }}
              onLostPointerCapture={end}
              onPointerCancel={end}
              onKeyDown={(e) => {
                const to = i + (e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0);
                if (to !== i && pictures[to]) {
                  e.preventDefault();
                  move(i, to);
                }
              }}
            >
              <GripVertical />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Earlier"
              disabled={!i}
              onClick={() => move(i, i - 1)}
            >
              <ArrowUp />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Later"
              disabled={i === pictures.length - 1}
              onClick={() => move(i, i + 1)}
            >
              <ArrowDown />
            </Button>
            <Button variant="outline" onClick={() => edit(p)}>
              <Scan />
              Edit image
            </Button>
            {saveImage(p, figure(i))}
            <Button
              variant="ghost"
              onClick={() => {
                if (confirm("Remove this image from the draft?"))
                  update(pictures.filter((x) => x.id !== p.id));
              }}
            >
              <Trash2 />
              Remove
            </Button>
          </div>
          <Field
            reviewKey={"caption-" + p.id}
            name={figure(i)}
            value={p.caption}
            update={(caption) => patch(i, { caption })}
            placeholder="Describe what this image shows"
          />
          <label className="row">
            <input
              type="checkbox"
              data-review={"privacy-" + p.id}
              checked={p.reviewed}
              onChange={(e) => patch(i, { reviewed: e.target.checked })}
            />
            I checked this image for sensitive information
          </label>
        </fieldset>
      ))}
      {viewer !== undefined && (
        <Viewer pictures={pictures} index={viewer} figure={figure} close={() => view(undefined)} />
      )}
    </>
  );
}
