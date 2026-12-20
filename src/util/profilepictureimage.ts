import { createCanvas, Image } from '@napi-rs/canvas';
import { profilePictureLimits } from './profilepicture.ts';

const SIZE = 300;

// Crops the picture to a square from its centre, like CSS object-fit: cover.
export const renderProfilePicture = async (input: Uint8Array): Promise<Uint8Array> => {
  const image = new Image();
  // Reads only the header, so the pixel limit applies before any pixels are decoded.
  image.src = Buffer.from(input);
  if (image.width === 0 || image.height === 0) {
    throw new Error('Unsupported image format');
  }
  if (image.width * image.height > profilePictureLimits.inputPixels) {
    throw new Error('Input image exceeds pixel limit');
  }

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
