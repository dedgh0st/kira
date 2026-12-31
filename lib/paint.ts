export type Point = { x: number; y: number };
export type Tool =
  "Highlight" | "Pen" | "Arrow" | "Number" | "Rectangle" | "Pixelate" | "Redact" | "Select" | "Pan";
export type Shape = { tool: Tool; color: string; size: number; points: Point[] };
export function bounds(s: Shape) {
  const xs = s.points.map((p) => p.x),
    ys = s.points.map((p) => p.y);
  const pad = s.tool === "Number" ? s.size * 3 + 10 : 0;
  const x = Math.floor(Math.min(...xs) - pad),
    y = Math.floor(Math.min(...ys) - pad);
  return {
    x,
    y,
    w: Math.max(1, Math.ceil(Math.max(...xs) + pad) - x),
    h: Math.max(1, Math.ceil(Math.max(...ys) + pad) - y),
  };
}
export function paint(canvas: HTMLCanvasElement, img: ImageBitmap, items: Shape[]) {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw Error("Canvas unavailable");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  // Mask first so overlapping filters never sample original sensitive pixels.
  const mask = () => {
    for (const s of items)
      if (s.tool === "Redact") {
        const { x, y, w, h } = bounds(s);
        ctx.fillStyle = s.color;
        ctx.fillRect(x, y, w, h);
      }
  };
  mask();
  let count = 0;
  for (const s of items) {
    const { x, y, w, h } = bounds(s);
    const a = s.points[0],
      b = s.points[s.points.length - 1];
    ctx.save();
    ctx.fillStyle = ctx.strokeStyle = s.color;
    ctx.lineWidth = s.size;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    switch (s.tool) {
      case "Highlight":
        ctx.globalAlpha = 0.38;
        ctx.fillRect(x, y, w, h);
        break;
      case "Rectangle":
        ctx.strokeRect(x, y, w, h);
        break;
      case "Pen":
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        for (const p of s.points) ctx.lineTo(p.x, p.y);
        ctx.stroke();
        break;
      case "Number": {
        const r = 10 + s.size * 3;
        ctx.beginPath();
        ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "white";
        ctx.strokeStyle = "#222";
        ctx.lineWidth = 2;
        ctx.font = "bold " + r + "px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const value = String(++count);
        ctx.strokeText(value, a.x, a.y);
        ctx.fillText(value, a.x, a.y);
        break;
      }
      case "Arrow": {
        const angle = Math.atan2(b.y - a.y, b.x - a.x),
          len = 10 + 3 * s.size;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        for (const offset of [-0.52, 0.52]) {
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x - len * Math.cos(angle + offset), b.y - len * Math.sin(angle + offset));
        }
        ctx.stroke();
        break;
      }
      case "Pixelate": {
        const reduced = document.createElement("canvas");
        reduced.width = Math.max(1, Math.floor(w / (s.size * 4 + 4)));
        reduced.height = Math.max(1, Math.floor(h / (s.size * 4 + 4)));
        const small = reduced.getContext("2d");
        if (!small) throw Error("Unable to render pixelation");
        small.imageSmoothingQuality = "high";
        small.drawImage(canvas, x, y, w, h, 0, 0, reduced.width, reduced.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(reduced, x, y, w, h);
        break;
      }
    }
    ctx.restore();
  }
  mask();
}
export async function decode(file: Blob) {
  if (file.size > 24 * 1024 * 1024 || !["image/png", "image/jpeg"].includes(file.type))
    throw Error("Choose a PNG or JPEG up to 24 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((ok, fail) => {
      image.onload = () => ok();
      image.onerror = () => fail(Error("Unreadable image"));
      image.src = url;
    });
    if (image.naturalWidth * image.naturalHeight > 16000000)
      throw Error("Image exceeds 16 megapixels.");
    return await createImageBitmap(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}
