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

  test('rejects data that is not an image', async () => {
    await assert.rejects(renderProfilePicture(Buffer.from('not an image')), /Unsupported/);
  });
});
