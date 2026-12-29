const SIZE = 320;
export const MAX_BYTES = 100 * 1024;

/**
 * Crops a picture to a centred square and re-encodes it as a small JPEG in the browser. The original never leaves
 * the device, and neither does what a camera hides in it, such as the place where it was taken.
 */
export async function toProfilePhoto(file) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff'; // JPEG has no transparency
  context.fillRect(0, 0, SIZE, SIZE);
  context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  image.close();
  for (const quality of [0.85, 0.6]) {
    const blob = await new Promise(resolve => { canvas.toBlob(resolve, 'image/jpeg', quality); });
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error('This picture can’t be used.');
}
