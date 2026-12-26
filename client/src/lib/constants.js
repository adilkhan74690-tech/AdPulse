export const CREDIT_COSTS = {
  video: 5,
  image: 1,
};

export const ASPECT_RATIOS = [
  { value: '9:16', label: '9:16', description: 'TikTok / Reels' },
  { value: '16:9', label: '16:9', description: 'YouTube / Web' },
  { value: '1:1', label: '1:1', description: 'Feed / Carousel' },
];

export const VIDEO_DURATIONS = [3, 6, 10, 15];

export const SAMPLE_PROMPTS = {
  video: [
    'Young creator unboxes a frosted-glass vitamin C serum in a sunlit bathroom, shares an honest 2-second hook about glowing skin, applies a drop on cheek, upbeat authentic voiceover.',
    'Energetic morning kitchen reel showing iced matcha powder whisked into oat milk in a clear glass tumbler, crisp ice clinking ASMR audio, warm natural light, handheld creator angle.',
    'Runner ties matte-black trail running shoes on a forest path at sunrise, quick dynamic close-ups of cushion sole, confident conversational narration about zero break-in time.',
  ],
  image: [
    'Minimalist sunlit bathroom counter lifestyle photo of a frosted amber skincare dropper bottle beside fresh citrus slices and linen towel, crisp smartphone UGC aesthetic.',
    'Overhead cafe table flat-lay of sleek matte-white wireless earbuds case next to an iced latte and notebook, natural morning window shadows, authentic creator photography.',
    'Studio-quality UGC lifestyle shot of a pastel ceramic protein shaker on a sunlit kitchen marble island with fresh berries, crisp natural depth of field.',
  ],
};

export const DEMO_SESSION_STORAGE_KEY = 'adpulse_demo_session';
