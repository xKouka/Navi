/**
 * Reduce una foto a un cuadrado de 480 px en JPEG para guardarla junto al producto.
 * Pesa unos 30-60 KB, así caben todas en el navegador. Con Supabase pasará a Storage.
 */
export async function prepararFoto(file: File, lado = 480): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Ese archivo no es una imagen.");
  const bmp = await createImageBitmap(file);
  const corte = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = lado;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, (bmp.width - corte) / 2, (bmp.height - corte) / 2, corte, corte, 0, 0, lado, lado);
  bmp.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

/**
 * Achica la captura de un pago sin recortarla (son largas): el lado mayor queda en 1400 px, en JPEG.
 * Pesa unos 100-200 KB y se sigue leyendo la referencia y el monto.
 */
export async function prepararCaptura(file: Blob, lado = 1400): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Ese archivo no es una imagen.");
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((ok, mal) => canvas.toBlob((b) => (b ? ok(b) : mal(new Error("No pude leer la imagen."))), "image/jpeg", 0.75));
}
