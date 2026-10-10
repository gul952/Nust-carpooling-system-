"use client";

/** Downscale large phone photos so OCR is fast and memory-safe. */
async function prepareImage(file: File, maxWidth = 1800): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not read image"))),
      "image/png",
    ),
  );
}

/**
 * Runs Tesseract OCR entirely in the browser. The image is never uploaded.
 * The OCR engine and English language data are fetched once from a public CDN.
 */
export async function recognizeIdImage(
  file: File,
  onProgress: (fraction: number) => void,
): Promise<string> {
  const image = await prepareImage(file);
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    logger: (m) => {
      if (m.status === "recognizing text") onProgress(m.progress);
    },
  });
  try {
    const { data } = await worker.recognize(image);
    return data.text;
  } finally {
    await worker.terminate();
  }
}
