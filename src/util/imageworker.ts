import { MessagePort, workerData } from 'node:worker_threads';
import { renderShareImage, type ShareImageInput } from './shareimage.ts';
import { renderProfilePicture } from './profilepictureimage.ts';

export type ImageJob =
  | { type: 'share'; input: ShareImageInput }
  | { type: 'profilePicture'; image: Uint8Array };

export type ImageResult = { image: Uint8Array } | { error: unknown };

const data: unknown = workerData;
if (!data || typeof data !== 'object' || !('port' in data) || !(data.port instanceof MessagePort)) {
  throw new Error('Image worker requires a message port');
}
const { port } = data;
port.on('message', async (job: ImageJob) => {
  let result: ImageResult;
  try {
    const image =
      job.type === 'share'
        ? await renderShareImage(job.input)
        : await renderProfilePicture(job.image);
    result = { image };
  } catch (error) {
    result = { error };
  }
  port.postMessage(result);
});
