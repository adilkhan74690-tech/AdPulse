import { InferenceClient } from '@huggingface/inference';
import * as Sentry from '@sentry/node';
import { env } from '../config/env.js';

// FLUX-friendly dimensions (multiples of 64) for each supported aspect ratio.
const ASPECT_DIMENSIONS = Object.freeze({
  '9:16': { width: 768, height: 1344 },
  '16:9': { width: 1344, height: 768 },
  '1:1': { width: 1024, height: 1024 },
});

let cachedClient = null;
let cachedApiKey = null;

function getHfClient() {
  if (!env.hfApiKey) {
    throw new Error('HF_API_KEY is not configured in server/.env.');
  }
  if (!cachedClient || cachedApiKey !== env.hfApiKey) {
    cachedClient = new InferenceClient(env.hfApiKey);
    cachedApiKey = env.hfApiKey;
  }
  return cachedClient;
}

function buildImagePrompt(userPrompt) {
  return [
    'Photorealistic, high-converting UGC social media product ad photograph.',
    'Shot on a modern smartphone camera with natural window lighting, organic textures, clean editorial composition, no distorted text or watermarks.',
    userPrompt.trim(),
  ].join(' ');
}

function formatHfError(err, model) {
  const status = err?.httpResponse?.status ?? err?.statusCode ?? err?.status ?? null;
  const rawMessage = err?.httpResponse?.body?.error || err?.message || 'Unknown Hugging Face error.';

  if (status === 503 || /loading|cold.?start/i.test(rawMessage)) {
    const est = err?.httpResponse?.body?.estimated_time;
    const waitHint = est ? ` (~${Math.ceil(est)}s)` : '';
    return new Error(
      `Hugging Face model "${model}" is currently loading${waitHint}. Please retry in a moment.`
    );
  }

  if (status === 429 || /rate.?limit|too many requests/i.test(rawMessage)) {
    return new Error(
      'Hugging Face rate limit reached. Please wait a moment and try again.'
    );
  }

  if (status === 401 || status === 403 || /unauthorized|forbidden|permission/i.test(rawMessage)) {
    return new Error(
      'Hugging Face authentication failed. Verify HF_API_KEY and "Make calls to Inference Providers" permission in server/.env.'
    );
  }

  if (status === 402 || /credit|quota|billing|exceeded/i.test(rawMessage)) {
    return new Error(
      'Hugging Face monthly inference credits are exhausted. Check your Hugging Face billing quota.'
    );
  }

  return new Error(`Hugging Face image generation failed: ${rawMessage}`);
}

/**
 * Generates an image via the official `@huggingface/inference` SDK using
 * Hugging Face's unified Inference Providers router (`provider: "auto"`).
 *
 * This automatically routes models like `black-forest-labs/FLUX.1-schnell`
 * to a live provider (e.g. `fal-ai`, `wavespeed`, `replicate`) while legacy
 * `hf-inference` / `api-inference.huggingface.co` endpoints are deprecated.
 *
 * Returns a raw binary Buffer + mimeType so the background worker uploads it
 * directly to Cloudinary using the existing storage pipeline.
 */
export async function generateHuggingFaceImage({
  prompt,
  aspectRatio = '9:16',
  jobId,
}) {
  const client = getHfClient();
  const model = env.hfImageModel;
  const provider = env.hfProvider || 'auto';
  const { width, height } = ASPECT_DIMENSIONS[aspectRatio] || ASPECT_DIMENSIONS['9:16'];

  Sentry.addBreadcrumb({
    category: 'huggingface',
    message: 'Starting Hugging Face image generation',
    level: 'info',
    data: { jobId, model, provider, aspectRatio, width, height },
  });

  let output;
  try {
    output = await client.textToImage(
      {
        provider,
        model,
        inputs: buildImagePrompt(prompt),
        parameters: {
          width,
          height,
        },
      },
      { outputType: 'blob' }
    );
  } catch (err) {
    throw formatHfError(err, model);
  }

  let buffer;
  let mimeType = 'image/jpeg';

  if (output && typeof output.arrayBuffer === 'function') {
    mimeType = output.type || mimeType;
    buffer = Buffer.from(await output.arrayBuffer());
  } else if (typeof output === 'string' && output.startsWith('http')) {
    const fileRes = await fetch(output, { signal: AbortSignal.timeout(30_000) });
    if (!fileRes.ok) {
      throw new Error(`Failed to download generated Hugging Face image (HTTP ${fileRes.status}).`);
    }
    mimeType = fileRes.headers.get('content-type')?.split(';')[0] || mimeType;
    buffer = Buffer.from(await fileRes.arrayBuffer());
  } else if (typeof output === 'string' && output.startsWith('data:')) {
    const match = output.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) throw new Error('Hugging Face returned an invalid data URI.');
    mimeType = match[1];
    buffer = Buffer.from(match[2], 'base64');
  } else {
    throw new Error('Hugging Face returned an unexpected image response format.');
  }

  if (!buffer || buffer.length === 0) {
    throw new Error('Hugging Face returned an empty image payload.');
  }

  Sentry.addBreadcrumb({
    category: 'huggingface',
    message: 'Hugging Face image generated successfully',
    level: 'info',
    data: { jobId, model, provider, mimeType, byteSize: buffer.length },
  });

  return {
    mode: 'live',
    provider: 'huggingface',
    buffer,
    mimeType,
    model,
  };
}
