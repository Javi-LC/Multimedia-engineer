/** Account for object-fit: contain letterboxing before interpreting a click as an image sample. */
export function containedImagePoint(
  x: number,
  y: number,
  boxWidth: number,
  boxHeight: number,
  imageWidth: number,
  imageHeight: number,
): { x: number; y: number } | undefined {
  if (
    ![x, y, boxWidth, boxHeight, imageWidth, imageHeight].every(Number.isFinite) ||
    boxWidth <= 0 ||
    boxHeight <= 0 ||
    imageWidth < 1 ||
    imageHeight < 1
  )
    return;
  const scale = Math.min(boxWidth / imageWidth, boxHeight / imageHeight);
  const left = (boxWidth - imageWidth * scale) / 2;
  const top = (boxHeight - imageHeight * scale) / 2;
  if (x < left || y < top || x >= left + imageWidth * scale || y >= top + imageHeight * scale) return;
  return {
    x: Math.min(imageWidth - 1, Math.floor((x - left) / scale)),
    y: Math.min(imageHeight - 1, Math.floor((y - top) / scale)),
  };
}

/** Must match main's centre-sampled nearest-neighbour preview, including asymmetric dimensions. */
export function sampleToNative(sample: number, nativeLength: number, previewLength: number): number {
  if (
    ![sample, nativeLength, previewLength].every(Number.isSafeInteger) ||
    nativeLength < 1 ||
    previewLength < 1 ||
    sample < 0 ||
    sample >= previewLength
  )
    throw new Error('Coordenada de muestra inválida.');
  return Math.min(nativeLength - 1, Math.floor(((sample + 0.5) * nativeLength) / previewLength));
}
