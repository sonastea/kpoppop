import { Logger } from '@nestjs/common';
import { messageOf } from 'src/errors';

const logger = new Logger('PrivateDetector');

/** How likely it's explicit, or undefined when the detector can't tell. */
const identifyImageNsfw = async (file: Express.Multer.File): Promise<number | undefined> => {
  // docker-compose.yml sets this, there it's in another container
  const host = process.env.PRIVATE_DETECTOR_URL ?? 'http://localhost:8501';

  try {
    const response = await fetch(`${host}/v1/models/private_detector:predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instances: [{ b64: file.buffer.toString('base64') }] }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`Status ${response.status}`);
    const [[probability]] = (await response.json()).predictions;
    if (typeof probability !== 'number' || probability < 0 || probability > 1)
      throw new Error('There is no prediction');
    return probability;
  } catch (error) {
    logger.error(`Unable to check an image: ${messageOf(error)}`);
  }
};

export default identifyImageNsfw;
