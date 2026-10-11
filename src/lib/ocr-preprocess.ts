/**
 * Image preparation for OCR of ID cards.
 *
 * Cards mix dark text on light backgrounds, coloured text (red names) and light text on coloured
 * banners (white "SEECS" on red). A plain grayscale conversion turns red text into mid-grey with
 * poor contrast, and OCR then misses it. Taking the per-pixel MINIMUM of R, G and B makes any
 * saturated colour (red, blue, green) dark while white stays white, so coloured text and white
 * text on a coloured banner both become high-contrast. A percentile contrast stretch then
 * normalises dim or washed-out photos.
 *
 * Works on RGBA bytes (canvas ImageData layout) so it is easy to test without a browser.
 */
export function preprocessForOcr(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): Uint8ClampedArray {
  const n = width * height;
  const gray = new Uint8Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const v = Math.min(r, g, b);
    gray[i] = v;
    hist[v]++;
  }

  // 1st and 99th percentile of the grey values.
  const percentile = (p: number) => {
    const target = n * p;
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= target) return v;
    }
    return 255;
  };
  const low = percentile(0.01);
  const high = percentile(0.99);
  const span = Math.max(1, high - low);

  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const v = Math.max(0, Math.min(255, Math.round(((gray[i] - low) * 255) / span)));
    out[i * 4] = v;
    out[i * 4 + 1] = v;
    out[i * 4 + 2] = v;
    out[i * 4 + 3] = 255;
  }
  return out;
}
