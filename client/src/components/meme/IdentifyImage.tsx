import type { NSFWJS } from 'nsfwjs/core';
import { PredictionType } from './UploadMeme';

let model: Promise<NSFWJS> | undefined;

/** Downloads the model once, or again if that failed. `nsfwjs` itself would bundle every model. */
export const loadModel = () => {
  model ??= import('nsfwjs/core')
    .then(({ load }) => load('/models/inception_v3/model.json', { size: 299 }))
    .catch((error) => {
      model = undefined;
      throw error;
    });
  return model;
};

export const identifyImage = async (file: File): Promise<PredictionType> => {
  const image = new Image();
  image.src = URL.createObjectURL(file);

  try {
    const [nsfw] = await Promise.all([loadModel(), image.decode()]);
    const predictions = await nsfw.classify(image);
    return predictions[0];
  } finally {
    URL.revokeObjectURL(image.src);
  }
};
