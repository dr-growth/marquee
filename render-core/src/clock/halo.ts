// The soft light behind the board, drawn per device pixel with dithering. A CSS radial-gradient
// is rounded to 8-bit levels before anything can dither it, and on a dark 5120 px screen each
// level is a visible ring. Here every pixel's alpha is computed exactly and rounded with a
// random offset, so neighbouring pixels mix the two nearest levels instead of stepping.

// Alpha of white over the background at a distance, as a fraction of the board's edge.
const STOPS: [number, number][] = [
  [0, 0.035],
  [0.4, 0.018],
  [0.75, 0.006],
  [1.1, 0],
];

function alphaAt(t: number): number {
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, a1] = STOPS[i]!;
    if (t <= t1) {
      const [t0, a0] = STOPS[i - 1]!;
      return a0 + ((t - t0) / (t1 - t0)) * (a1 - a0);
    }
  }
  return 0;
}

export function drawHalo(canvas: HTMLCanvasElement, w: number, h: number, cx: number, cy: number, reach: number): void {
  const dpr = window.devicePixelRatio || 1;
  const W = Math.max(1, Math.round(w * dpr));
  const H = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const image = ctx.createImageData(W, H);
  const px = image.data;
  const scale = 1 / (reach * dpr);
  const pcx = cx * dpr;
  const pcy = cy * dpr;
  const maxT = STOPS[STOPS.length - 1]![0];
  for (let y = 0; y < H; y++) {
    const dy = (y + 0.5 - pcy) * scale;
    for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - pcx) * scale;
      const t = Math.sqrt(dx * dx + dy * dy);
      if (t >= maxT) continue;
      const i = (y * W + x) * 4;
      px[i] = 255;
      px[i + 1] = 255;
      px[i + 2] = 255;
      px[i + 3] = Math.floor(alphaAt(t) * 255 + Math.random());
    }
  }
  ctx.putImageData(image, 0, 0);
}
