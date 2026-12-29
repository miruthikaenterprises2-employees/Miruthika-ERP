/**
 * Compresses images in the browser before upload so SQLite stays compact and fast.
 * Returns a File (or Blob with name) ready for FormData.
 */
export async function compressImageFile(file, maxDimension = 1200, quality = 0.85, keepPng = false) {
  if (!file) return file;
  if (file.type === 'image/svg+xml' || file.size < 120 * 1024) {
    // Small images need no processing
    return file;
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!keepPng) {
      // Fill white background for JPEG conversion (avoids black transparent areas)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);

    URL.revokeObjectURL(objectUrl);

    const mime = keepPng ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
    if (!blob) return file;
    if (blob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.${keepPng ? 'png' : 'jpg'}`, { type: mime });
  } catch (_) {
    return file;
  }
}
