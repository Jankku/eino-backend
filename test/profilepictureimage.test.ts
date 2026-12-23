import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { crc32 } from 'node:zlib';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { renderProfilePicture } from '../src/util/profilepictureimage.ts';

// A PNG signature and IHDR chunk only: the header claims the size, with no pixel data.
const pngHeader = (width: number, height: number) => {
  const ihdr = Buffer.alloc(17);
  ihdr.write('IHDR', 0, 'ascii');
  ihdr.writeUInt32BE(width, 4);
  ihdr.writeUInt32BE(height, 8);
  ihdr.set([8, 6, 0, 0, 0], 12);
  const chunk = Buffer.alloc(25);
  chunk.writeUInt32BE(13, 0);
  ihdr.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(ihdr), 21);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk]);
};

// An EXIF segment with orientation 6: rotate 90 degrees clockwise to display.
const exifRotated = Buffer.from(
  'ffe100224578696600004d4d002a00000008000101120003000000010006000000000000',
  'hex',
);

describe('renderProfilePicture', () => {
  test('crops to a 300x300 AVIF from the centre', async () => {
    const canvas = createCanvas(900, 300);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 900, 300);
    ctx.fillStyle = '#0000ff';
    ctx.fillRect(300, 0, 300, 300);

    const output = await renderProfilePicture(await canvas.encode('png'));
    assert.equal(Buffer.from(output.subarray(4, 12)).toString('ascii'), 'ftypavif');
    const image = await loadImage(Buffer.from(output));
    assert.equal(image.width, 300);
    assert.equal(image.height, 300);

    const check = createCanvas(300, 300).getContext('2d');
    check.drawImage(image, 0, 0);
    const [red, , blue] = check.getImageData(150, 150, 1, 1).data;
    assert.ok(blue > 200 && red < 50);
  });

  test('rejects images over the pixel limit before decoding them', async () => {
    await assert.rejects(renderProfilePicture(pngHeader(10_000, 10_000)), /pixel limit/);
  });

  test('crops EXIF-rotated photos by their displayed size', async () => {
    const canvas = createCanvas(1200, 800);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 1200, 800);
    ctx.fillStyle = '#0000ff';
    ctx.fillRect(200, 0, 800, 800);
    const jpeg = await canvas.encode('jpeg');
    const rotated = Buffer.concat([jpeg.subarray(0, 2), exifRotated, jpeg.subarray(2)]);
    const decoded = await loadImage(rotated);
    assert.deepEqual([decoded.width, decoded.height], [800, 1200]);

    const check = createCanvas(300, 300).getContext('2d');
    check.drawImage(await loadImage(Buffer.from(await renderProfilePicture(rotated))), 0, 0);
    for (const [x, y] of [
      [10, 10],
      [290, 10],
      [10, 290],
      [290, 290],
    ] as const) {
      const [red, , blue, alpha] = check.getImageData(x, y, 1, 1).data;
      assert.ok(blue > 200 && red < 50 && alpha === 255);
    }
  });

  test('accepts JPEG, WebP, AVIF and GIF', async () => {
    const canvas = createCanvas(20, 20);
    const files = [
      await canvas.encode('jpeg'),
      await canvas.encode('webp'),
      await canvas.encode('avif'),
      Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'),
    ];
    for (const file of files) await renderProfilePicture(file);
  });

  test('rejects SVG and TIFF', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';
    for (const file of [svg, `<!--ftypavif-->${svg}`, 'II*\0', 'MM\0*']) {
      await assert.rejects(renderProfilePicture(Buffer.from(file)), /Unsupported/);
    }
  });

  test('rejects images without pixel data', async () => {
    await assert.rejects(renderProfilePicture(pngHeader(100, 100)));
  });

  test('rejects data that is not an image', async () => {
    await assert.rejects(renderProfilePicture(Buffer.from('not an image')), /Unsupported/);
  });
});
