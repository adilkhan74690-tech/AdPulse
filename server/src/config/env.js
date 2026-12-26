import 'dotenv/config';

const parseBool = (value, defaultValue = false) => {
  if (value === undefined || value === null || value === '') return defaultValue;
  return ['true', '1', 'yes', 'on'].includes(String(value).trim().toLowerCase());
};

const parseIntWithDefault = (value, defaultValue) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : defaultValue;
};

export const CREDIT_COSTS = Object.freeze({
  video: 5,
  image: 1,
});

export const SIGNUP_BONUS_CREDITS = 10;
export const DEMO_USER_ID = 'demo_portfolio_reviewer';
export const DEMO_USER_EMAIL = 'demo@adpulse.ai';

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: parseIntWithDefault(process.env.PORT, 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',

  databaseUrl: process.env.DATABASE_URL?.trim() || '',

  clerkPublishableKey: process.env.CLERK_PUBLISHABLE_KEY?.trim() || '',
  clerkSecretKey: process.env.CLERK_SECRET_KEY?.trim() || '',
  clerkWebhookSigningSecret: process.env.CLERK_WEBHOOK_SIGNING_SECRET?.trim() || '',
  // Allow modest NTP drift in local dev (Clerk session tokens live 60s).
  // Override via CLERK_CLOCK_SKEW_MS in any environment.
  clerkClockSkewMs: parseIntWithDefault(
    process.env.CLERK_CLOCK_SKEW_MS,
    process.env.NODE_ENV === 'production' ? 10_000 : 120_000
  ),

  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiVideoModel: process.env.GEMINI_VIDEO_MODEL?.trim() || 'gemini-omni-1.2-flash',
  geminiImageModel: process.env.GEMINI_IMAGE_MODEL?.trim() || 'gemini-3.1-flash-image',

  // Image provider switch: "huggingface" | "gemini"
  imageProvider: (process.env.IMAGE_PROVIDER || 'gemini').trim().toLowerCase(),
  hfApiKey: process.env.HF_API_KEY?.trim() || '',
  hfImageModel: process.env.HF_IMAGE_MODEL?.trim() || 'black-forest-labs/FLUX.1-schnell',
  hfProvider: (process.env.HF_PROVIDER || 'auto').trim().toLowerCase(),

  mockAiGeneration: parseBool(process.env.MOCK_AI_GENERATION, false),
  mockGenerationDelayMs: parseIntWithDefault(process.env.MOCK_GENERATION_DELAY_MS, 4000),

  storageProvider: (process.env.STORAGE_PROVIDER || 'cloudinary').trim().toLowerCase(),
  cloudinary: Object.freeze({
    cloudName: process.env.CLOUDINARY_CLOUD_NAME?.trim() || '',
    apiKey: process.env.CLOUDINARY_API_KEY?.trim() || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET?.trim() || '',
    folder: process.env.CLOUDINARY_FOLDER?.trim() || 'adpulse-generations',
  }),

  s3: Object.freeze({
    endpoint: process.env.S3_ENDPOINT?.trim() || '',
    bucket: process.env.S3_BUCKET?.trim() || '',
    publicBaseUrl: process.env.S3_PUBLIC_BASE_URL?.trim() || '',
    accessKeyId: process.env.S3_ACCESS_KEY_ID?.trim() || '',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY?.trim() || '',
    region: process.env.S3_REGION?.trim() || 'auto',
  }),

  sentryDsn: process.env.SENTRY_DSN?.trim() || '',
});

function isRealClerkKey(value, prefix) {
  if (!value || !value.startsWith(prefix)) return false;
  if (/x{6,}/i.test(value) || value.includes('your_')) return false;
  return value.length >= prefix.length + 12;
}

export function isClerkConfigured() {
  return (
    isRealClerkKey(env.clerkPublishableKey, 'pk_') &&
    isRealClerkKey(env.clerkSecretKey, 'sk_')
  );
}

export function isCloudinaryConfigured() {
  return Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret);
}

export function getAllowedOrigins() {
  return env.clientOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}
