export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const diffSeconds = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
  if (diffSeconds < 5) return 'just now';
  if (diffSeconds < 60) return `${diffSeconds}s ago`;
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(isoString).toLocaleDateString();
}

export function getAspectRatioClass(ratio) {
  switch (ratio) {
    case '9:16':
      return 'aspect-[9/16]';
    case '16:9':
      return 'aspect-video';
    case '1:1':
    default:
      return 'aspect-square';
  }
}

const FALLBACK_VIDEO_POSTERS = {
  '9:16': 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=720&h=1280&q=80',
  '16:9': 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1280&h=720&q=80',
  '1:1': 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=900&h=900&q=80',
};

export function getVideoPosterUrl(generation) {
  if (generation?.reference_image_url) return generation.reference_image_url;
  return FALLBACK_VIDEO_POSTERS[generation?.aspect_ratio] || FALLBACK_VIDEO_POSTERS['9:16'];
}

export function getDownloadFilename(generation) {
  const ext = generation.type === 'video' ? 'mp4' : 'png';
  const shortId = String(generation.id || 'asset').slice(0, 8);
  return `adpulse-${generation.type}-${shortId}.${ext}`;
}
