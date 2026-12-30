// Re-encode locally to strip metadata. Never send unfinished covers to /uploads.
export async function privateCover(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 ** 2) {
    throw new Error('בחרי תמונת JPG, PNG או WebP בגודל של עד 10 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.7, 0.5]) {
      const image = canvas.toDataURL('image/jpeg', quality);
      if (image.length <= 350000) return image;
    }
    throw new Error('התמונה גדולה מדי. בחרי תמונה קטנה יותר.');
  } finally {
    bitmap.close();
  }
}
