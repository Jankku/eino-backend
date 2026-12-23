import { createCanvas, Image } from '@napi-rs/canvas';
import { profilePictureLimits } from './profilepicture.ts';

const SIZE = 300;

// Checks the content because the client chooses the MIME type. SVG must stay out: its filters can
// keep the image worker busy for minutes.
const isSupportedImage = (file: Buffer): boolean => {
  const text = (start: number, end: number) => file.toString('latin1', start, end);
  return (
    text(0, 3) === '\xFF\xD8\xFF' || // JPEG
    text(0, 4) === '\x89PNG' ||
    text(0, 4) === 'GIF8' ||
    (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') ||
    (file[0] === 0 && text(4, 8) === 'ftyp') // AVIF
  );
};

// Crops the picture to a square from its centre, like CSS object-fit: cover.
export const renderProfilePicture = async (input: Uint8Array): Promise<Uint8Array> => {
  const file = Buffer.from(input);
  if (!isSupportedImage(file)) throw new Error('Unsupported image format');

  const image = new Image();
  // Reads only the header, so the pixel limit applies before any pixels are decoded.
  image.src = file;
  if (image.width === 0 || image.height === 0) {
    throw new Error('Unsupported image format');
  }
  if (image.width * image.height > profilePictureLimits.inputPixels) {
    throw new Error('Input image exceeds pixel limit');
  }
  // Rejects files without pixel data and applies the EXIF rotation to the size.
  await image.decode();

  const scale = Math.max(SIZE / image.width, SIZE / image.height);
  const sourceWidth = SIZE / scale;
  const sourceHeight = SIZE / scale;
  const canvas = createCanvas(SIZE, SIZE);
  canvas
    .getContext('2d')
    .drawImage(
      image,
      (image.width - sourceWidth) / 2,
      (image.height - sourceHeight) / 2,
      sourceWidth,
      sourceHeight,
      0,
      0,
      SIZE,
      SIZE,
    );
  return canvas.encode('avif', { quality: 50 });
};
