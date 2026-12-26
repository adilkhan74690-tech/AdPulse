import { GoogleGenAI } from '@google/genai';
import * as Sentry from '@sentry/node';
import { env } from '../config/env.js';

let cachedClient = null;

function getGeminiClient() {
  if (!env.geminiApiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server/.env.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return cachedClient;
}

// Local CC0 sample MP4 served directly from /client/public/samples/mock-ugc.mp4
// when MOCK_AI_GENERATION=true so previews load instantaneously with zero CORS/403 issues.
const MOCK_VIDEO_SAMPLES = {
  '9:16': '/samples/mock-ugc.mp4',
  '16:9': '/samples/mock-ugc.mp4',
  '1:1': '/samples/mock-ugc.mp4',
};

const MOCK_IMAGE_SAMPLES = {
  '9:16': 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=900&h=1600&q=85',
  '16:9': 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1600&h=900&q=85',
  '1:1': 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=1080&h=1080&q=85',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetches an optional reference product image URL and converts it into a base64 payload
 * for Gemini multimodal image-to-video / image-to-image conditioning.
 */
async function loadReferenceImagePart(referenceImageUrl) {
  if (!referenceImageUrl) return null;

  // Support inline data URIs (used in demo mode when Cloudinary is absent)
  if (referenceImageUrl.startsWith('data:')) {
    const match = referenceImageUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return null;
    return {
      type: 'image',
      mime_type: match[1],
      data: match[2],
    };
  }

  const response = await fetch(referenceImageUrl, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch reference product image (HTTP ${response.status}).`);
  }

  const mimeType = response.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
  const arrayBuffer = await response.arrayBuffer();
  const base64Data = Buffer.from(arrayBuffer).toString('base64');

  return {
    type: 'image',
    mime_type: mimeType,
    data: base64Data,
  };
}

/**
 * Extracts binary media payload from `@google/genai` v2+/v3 Interactions API responses.
 *
 * Schema changes (May 2026+, mandatory in SDK >= 2.0.0):
 * - Flat `interaction.outputs` was removed and replaced by `interaction.steps`
 *   containing `ModelOutputStep` entries with `content[]` blocks.
 * - SDK also provides direct convenience properties `output_video` / `output_image`.
 */
function extractMediaPayload(interaction, type) {
  const directKey = type === 'video' ? 'output_video' : 'output_image';
  const defaultMime = type === 'video' ? 'video/mp4' : 'image/jpeg';
  const direct = interaction?.[directKey];

  const toPayload = (item) => {
    if (!item) return null;
    if (item.data) {
      return {
        buffer: Buffer.isBuffer(item.data) ? item.data : Buffer.from(item.data, 'base64'),
        mimeType: item.mime_type || defaultMime,
      };
    }
    if (item.uri) {
      return { externalUri: item.uri, mimeType: item.mime_type || defaultMime };
    }
    return null;
  };

  // 1. Prefer SDK convenience property (`output_video` / `output_image`).
  const fromDirect = toPayload(direct);
  if (fromDirect) return fromDirect;

  // 2. Scan `interaction.steps` (v2+/v3 Interactions schema replacing `outputs`).
  if (Array.isArray(interaction?.steps)) {
    for (let i = interaction.steps.length - 1; i >= 0; i -= 1) {
      const step = interaction.steps[i];
      if (!step) continue;

      if (step.error?.message) {
        throw new Error(`Gemini generation step error: ${step.error.message}`);
      }

      if (Array.isArray(step.content)) {
        const matchingContent = step.content.find(
          (item) => item?.type === type || item?.mime_type?.startsWith(`${type}/`)
        );
        const fromStep = toPayload(matchingContent);
        if (fromStep) return fromStep;
      }
    }
  }

  return null;
}

/**
 * Builds a UGC-optimized ad prompt for Gemini models.
 */
function buildUgcPrompt({ userPrompt, type, aspectRatio, durationSeconds, hasReferenceImage }) {
  const refNote = hasReferenceImage
    ? 'Feature the attached reference product prominently and maintain exact packaging, colors, and branding consistency.'
    : '';

  if (type === 'video') {
    return [
      `Create an authentic, high-converting User-Generated Content (UGC) video advertisement (${aspectRatio}, ${durationSeconds}s) with natural synchronized native audio (voiceover, ambient room tone, and subtle product SFX).`,
      'Filmed in a crisp smartphone-native creator style with natural lighting, smooth handheld framing, and a strong scroll-stopping hook in the first 2 seconds.',
      refNote,
      `Creative Brief: ${userPrompt.trim()}`,
    ]
      .filter(Boolean)
      .join(' ');
  }

  return [
    `Create a photorealistic, high-converting UGC social media product ad image (${aspectRatio}).`,
    'Shot on a modern smartphone camera with authentic natural lighting, organic textures, clean editorial composition, and zero artificial clutter or distorted text.',
    refNote,
    `Creative Brief: ${userPrompt.trim()}`,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Generates either a UGC video (via `gemini-omni-1.2-flash`, 3–15s with native audio)
 * or a UGC product image via the official `@google/genai` Interactions API.
 *
 * When `MOCK_AI_GENERATION=true`, simulates a 4-second async delay and returns a
 * sample public media URL so portfolio visitors can test the full pipeline end-to-end.
 * Tip for testing refund rollback in demo mode: include `[simulate-fail]` in the prompt.
 */
export async function generateAdMedia({
  type,
  prompt,
  referenceImageUrl = null,
  aspectRatio = '9:16',
  durationSeconds = 6,
  jobId,
}) {
  // ── Demo / Portfolio Reviewer Mode ────────────────────────────────────────
  if (env.mockAiGeneration) {
    Sentry.addBreadcrumb({
      category: 'gemini',
      message: 'MOCK_AI_GENERATION enabled — simulating async generation',
      level: 'info',
      data: { jobId, type, aspectRatio, delayMs: env.mockGenerationDelayMs },
    });

    await sleep(env.mockGenerationDelayMs);

    if (prompt.toLowerCase().includes('[simulate-fail]')) {
      throw new Error('Simulated AI provider error (triggered by [simulate-fail]) to verify automatic credit refund.');
    }

    const mockUrl =
      type === 'video'
        ? MOCK_VIDEO_SAMPLES[aspectRatio] || MOCK_VIDEO_SAMPLES['9:16']
        : MOCK_IMAGE_SAMPLES[aspectRatio] || MOCK_IMAGE_SAMPLES['9:16'];

    return {
      mode: 'mock',
      directUrl: mockUrl,
      model: type === 'video' ? env.geminiVideoModel : env.geminiImageModel,
    };
  }

  // ── Live Google Gemini API (`@google/genai`) ──────────────────────────────
  const ai = getGeminiClient();
  const model = type === 'video' ? env.geminiVideoModel : env.geminiImageModel;
  const clampedDuration = Math.min(15, Math.max(3, Number(durationSeconds) || 6));

  Sentry.addBreadcrumb({
    category: 'gemini',
    message: `Starting Gemini ${type} generation`,
    level: 'info',
    data: { jobId, model, aspectRatio, durationSeconds: type === 'video' ? clampedDuration : undefined },
  });

  const referencePart = await loadReferenceImagePart(referenceImageUrl);
  const fullPrompt = buildUgcPrompt({
    userPrompt: prompt,
    type,
    aspectRatio,
    durationSeconds: clampedDuration,
    hasReferenceImage: Boolean(referencePart),
  });

  // Pass typed Content_2 blocks when conditioning on a reference product image; otherwise plain text.
  const input = referencePart
    ? [{ type: 'text', text: fullPrompt }, referencePart]
    : fullPrompt;

  // `@google/genai` v2+/v3 Interactions schema uses top-level `response_format`
  // (replacing deprecated `generation_config.image_config` / legacy `video_config` fields).
  const requestPayload = {
    model,
    input,
    response_format:
      type === 'video'
        ? {
            type: 'video',
            aspect_ratio: aspectRatio === '1:1' ? '9:16' : aspectRatio,
            duration: `${clampedDuration}s`,
            resolution: '720p',
            delivery: 'inline',
          }
        : {
            type: 'image',
            aspect_ratio: aspectRatio,
            image_size: '1K',
            mime_type: 'image/jpeg',
            delivery: 'inline',
          },
  };

  const interaction = await ai.interactions.create(requestPayload);
  const extracted = extractMediaPayload(interaction, type);

  if (!extracted) {
    throw new Error(
      `Gemini model "${model}" completed without returning ${type} media output.`
    );
  }

  // If the SDK returned a remote URI instead of inline bytes, download it so we can
  // store our own permanent copy in Cloudinary/object storage.
  if (extracted.externalUri && !extracted.buffer) {
    const fileRes = await fetch(extracted.externalUri, {
      headers: { 'x-goog-api-key': env.geminiApiKey },
      signal: AbortSignal.timeout(60_000),
    });
    if (!fileRes.ok) {
      throw new Error(`Failed to download generated ${type} from Gemini URI (HTTP ${fileRes.status}).`);
    }
    const arrayBuffer = await fileRes.arrayBuffer();
    return {
      mode: 'live',
      buffer: Buffer.from(arrayBuffer),
      mimeType: fileRes.headers.get('content-type')?.split(';')[0] || (type === 'video' ? 'video/mp4' : 'image/jpeg'),
      model,
      interactionId: interaction?.id || interaction?.interactionId || null,
    };
  }

  return {
    mode: 'live',
    buffer: extracted.buffer,
    mimeType: extracted.mimeType,
    model,
    interactionId: interaction?.id || interaction?.interactionId || null,
  };
}
