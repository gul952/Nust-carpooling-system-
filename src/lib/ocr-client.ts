"use client";

import { extractionScore, parseIdText, type IdExtraction } from "@/lib/id-ocr";
import { preprocessForOcr } from "@/lib/ocr-preprocess";

const MAX_WIDTH = 1800;

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not read image"))),
      "image/png",
    ),
  );
}

/** Downscaled original, plus a high-contrast version for coloured text and banners. */
async function prepareImages(file: File): Promise<{ raw: Blob; enhanced: Blob }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas not supported");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const raw = await toBlob(canvas);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const enhanced = new ImageData(
    preprocessForOcr(
      pixels.data,
      canvas.width,
      canvas.height,
    ) as Uint8ClampedArray<ArrayBuffer>,
    canvas.width,
    canvas.height,
  );
  ctx.putImageData(enhanced, 0, 0);
  return { raw, enhanced: await toBlob(canvas) };
}

/**
 * Reads a NUST ID photo entirely in the browser (nothing is uploaded). Pass 1 uses the
 * contrast-enhanced image, which handles red names and white-on-red banners; if it finds fewer
 * than three of the four fields, pass 2 tries the plain image and the better result wins.
 * The OCR engine and English language data are fetched once from a public CDN.
 */
export async function scanIdCard(
  file: File,
  onProgress: (fraction: number) => void,
): Promise<IdExtraction> {
  const { raw, enhanced } = await prepareImages(file);
  const { createWorker } = await import("tesseract.js");
  let pass = 0;
  let passes = 1;
  const worker = await createWorker("eng", 1, {
    logger: (m) => {
      if (m.status === "recognizing text") onProgress((pass + m.progress) / passes);
    },
  });
  try {
    const first = parseIdText((await worker.recognize(enhanced)).data.text);
    if (extractionScore(first) >= 3) return first;
    pass = 1;
    passes = 2;
    const second = parseIdText((await worker.recognize(raw)).data.text);
    return extractionScore(second) > extractionScore(first) ? second : first;
  } finally {
    await worker.terminate();
  }
}
