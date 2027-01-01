export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number };
export type Tool =
  | "Highlight"
  | "Pen"
  | "Arrow"
  | "Line"
  | "Number"
  | "Rectangle"
  | "Ellipse"
  | "Pixelate"
  | "Redact"
  | "Blur"
  | "Select"
  | "Pan"
  | "Crop"
  | "Text"
  | "Spotlight"
  | "Magnify";
export type Style = { color: string; size: number; opacity: number; text: string };
export type Shape = Style & { tool: Tool; points: Point[] };

export function defaults(tool: Tool): Style {
  const sizes: Partial<Record<Tool, number>> = {
    Text: 28,
    Number: 20,
    Pixelate: 20,
    Blur: 10,
    Magnify: 2,
  };
  return {
    color: tool === "Redact" ? "#000000" : tool === "Highlight" ? "#ffcf00" : "#ef4444",
    size: sizes[tool] ?? 4,
    opacity: tool === "Highlight" ? 38 : tool === "Spotlight" ? 55 : 100,
    text: "Label",
  };
}

export function bounds(s: Shape): Box {
  let { x, y } = s.points[0],
    right = x,
    bottom = y;
  for (const p of s.points) {
    x = Math.min(x, p.x);
    y = Math.min(y, p.y);
    right = Math.max(right, p.x);
    bottom = Math.max(bottom, p.y);
  }
  if (s.tool === "Number") {
    x -= s.size;
    y -= s.size;
    right += s.size;
    bottom += s.size;
  } else if (s.tool === "Text") {
    right += s.size * Math.max(1, Array.from(s.text).length * 0.65);
    bottom += s.size * 1.2;
  }
  x = Math.floor(x);
  y = Math.floor(y);
  return { x, y, w: Math.max(1, Math.ceil(right) - x), h: Math.max(1, Math.ceil(bottom) - y) };
}

export function frame(img: { width: number; height: number }, items: Shape[]) {
  const crop = items.findLast((s) => s.tool === "Crop");
  return crop ? bounds(crop) : { x: 0, y: 0, w: img.width, h: img.height };
}

export function transform(s: Shape, at: Point, pt: Point, resize: boolean, area: Box): Shape {
  const { x, y, w, h } = bounds(s);
  if (!resize) {
    const dx = Math.max(area.x - x, Math.min(area.x + area.w - x - w, pt.x - at.x));
    const dy = Math.max(area.y - y, Math.min(area.y + area.h - y - h, pt.y - at.y));
    return { ...s, points: s.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
  }
  const sx = Math.max(1, pt.x - x) / w,
    sy = Math.max(1, pt.y - y) / h;
  if (s.tool === "Text" || s.tool === "Number") {
    const size = Math.max(8, Math.min(128, Math.round(s.size * Math.max(sx, sy))));
    return { ...s, size, points: s.tool === "Number" ? [{ x: x + size, y: y + size }] : s.points };
  }
  return { ...s, points: s.points.map((p) => ({ x: x + (p.x - x) * sx, y: y + (p.y - y) * sy })) };
}

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw Error("Canvas unavailable");
  return ctx;
}

// WebKit lacks canvas filters. Blur RGB in place, one masked scanline at a time.
export function boxBlur({ data, width, height }: ImageData, radius: number) {
  const line = new Uint8Array(Math.max(width, height));
  function pass(lines: number, length: number, offset: number, stride: number) {
    for (let row = 0; row < lines; row++) {
      for (let channel = 0; channel < 3; channel++) {
        const start = row * offset + channel;
        for (let i = 0; i < length; i++) line[i] = data[start + i * stride];
        let total = 0,
          left = 0,
          right = 0;
        for (let i = 0; i < length; i++) {
          while (right < length && right <= i + radius) total += line[right++];
          if (left < i - radius) total -= line[left++];
          data[start + i * stride] = total / (right - left);
        }
      }
    }
  }
  pass(height, width, width * 4, 4);
  pass(width, height, 4, width * 4);
}

// Effects only read the already cropped, masked canvas, never the source bitmap.
function filter(ctx: CanvasRenderingContext2D, s: Shape, crop: Box) {
  const b = bounds(s);
  const x = Math.max(crop.x, b.x),
    y = Math.max(crop.y, b.y);
  const w = Math.min(crop.x + crop.w, b.x + b.w) - x,
    h = Math.min(crop.y + crop.h, b.y + b.h) - y;
  if (w <= 0 || h <= 0) return;
  const size = s.size;
  if (s.tool === "Magnify") {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      ctx.canvas,
      x - crop.x + (w - w / size) / 2,
      y - crop.y + (h - h / size) / 2,
      w / size,
      h / size,
      x,
      y,
      w,
      h,
    );
    ctx.lineWidth = 6;
    ctx.stroke();
    return;
  }
  const sample = document.createElement("canvas");
  const block = s.tool === "Pixelate" ? size : 1;
  sample.width = Math.max(1, Math.floor(w / block));
  sample.height = Math.max(1, Math.floor(h / block));
  const small = context(sample);
  small.imageSmoothingQuality = "high";
  small.drawImage(ctx.canvas, x - crop.x, y - crop.y, w, h, 0, 0, sample.width, sample.height);
  if (s.tool === "Blur") {
    if (typeof ctx.filter !== "string") {
      const pixels = small.getImageData(0, 0, sample.width, sample.height);
      boxBlur(pixels, size);
      small.putImageData(pixels, 0, 0);
      ctx.drawImage(sample, x, y, w, h);
      return;
    }
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = "#fff";
    ctx.fillRect(x, y, w, h);
    ctx.filter = "blur(" + size + "px)";
  } else ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sample, x, y, w, h);
}

export function paint(canvas: HTMLCanvasElement, img: ImageBitmap, items: Shape[]) {
  const crop = frame(img, items);
  if (canvas.width !== crop.w) canvas.width = crop.w;
  if (canvas.height !== crop.h) canvas.height = crop.h;
  const ctx = context(canvas);
  ctx.resetTransform();
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, crop.w, crop.h);
  ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
  ctx.translate(-crop.x, -crop.y);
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
  const spots = items.filter((s) => s.tool === "Spotlight");
  if (spots.length) {
    ctx.save();
    // Intersect the exteriors so overlapping spotlights stay bright.
    for (const s of spots) {
      const { x, y, w, h } = bounds(s);
      ctx.beginPath();
      ctx.rect(crop.x, crop.y, crop.w, crop.h);
      ctx.rect(x, y, w, h);
      ctx.clip("evenodd");
    }
    ctx.fillStyle = "#06151c";
    ctx.globalAlpha = spots[spots.length - 1].opacity / 100;
    ctx.fillRect(crop.x, crop.y, crop.w, crop.h);
    ctx.restore();
  }
  for (const s of items) {
    const { x, y, w, h } = bounds(s);
    const a = s.points[0],
      b = s.points[s.points.length - 1];
    ctx.save();
    try {
      ctx.fillStyle = ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.globalAlpha = s.opacity / 100;
      switch (s.tool) {
        case "Highlight":
          ctx.fillRect(x, y, w, h);
          break;
        case "Rectangle":
          ctx.strokeRect(x, y, w, h);
          break;
        case "Ellipse":
          ctx.beginPath();
          ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
          ctx.stroke();
          break;
        case "Text":
          ctx.font = "bold " + s.size + "px sans-serif";
          ctx.textBaseline = "top";
          ctx.fillText(s.text, x, y, w);
          break;
        case "Number": {
          const r = s.size;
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
          ctx.strokeText(value, a.x, a.y, r * 1.65);
          ctx.fillText(value, a.x, a.y, r * 1.65);
          break;
        }
        case "Pen":
        case "Line":
        case "Arrow": {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          for (const p of s.points) ctx.lineTo(p.x, p.y);
          if (s.tool === "Arrow") {
            const angle = Math.atan2(b.y - a.y, b.x - a.x),
              len = 10 + 3 * s.size;
            for (const offset of [-0.52, 0.52]) {
              ctx.moveTo(b.x, b.y);
              ctx.lineTo(
                b.x - len * Math.cos(angle + offset),
                b.y - len * Math.sin(angle + offset),
              );
            }
          }
          ctx.stroke();
          break;
        }
        case "Pixelate":
        case "Blur":
        case "Magnify":
          filter(ctx, s, crop);
          break;
      }
    } finally {
      ctx.restore();
    }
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
