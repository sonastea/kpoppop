const identifyImageNsfw = async (file: Express.Multer.File) => {
  const jpegBytes = file.buffer.toString('base64');
  // docker-compose.yml sets this, there it's in another container
  const host = process.env.PRIVATE_DETECTOR_URL ?? 'http://localhost:8501';
  const ENDPOINT = `${host}/v1/models/private_detector:predict`;
  const predictRequest = { instances: [{ b64: jpegBytes }] };

  return await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(predictRequest),
  })
    .then(async (response) => {
      return await response.json();
    })
    .then((data) => {
      return data.predictions[0][0];
    })
    .catch((error) => console.error('Error making prediction request:', error));
};

export default identifyImageNsfw;
