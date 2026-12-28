/** Check the container before trusting the file type. A matching signature still needs decoding. */
export function rasterMime(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12) {
    return null;
  }
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    return 'image/png';
  }
  if (view.getUint16(0) === 0xffd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250) {
    return 'image/webp';
  }
  return null;
}

/** Read the intrinsic size before asking for the decoded pixels. */
export async function decodeRaster(url: string, maxPixels: number) {
  const image = new Image();
  image.decoding = 'async';
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Invalid image'));
    image.src = url;
  });
  const pixels = image.naturalWidth * image.naturalHeight;
  if (!pixels || pixels > maxPixels) {
    throw new RangeError('Image pixel limit');
  }
  await image.decode();
  return image;
}
