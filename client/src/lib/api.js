const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

function buildUrl(path) {
  return `${API_BASE_URL}${path}`;
}

async function parseResponse(res) {
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const error = new Error(data?.error || `Request failed with status ${res.status}`);
    error.status = res.status;
    error.data = data;
    throw error;
  }

  return data;
}

/**
 * Creates a request helper bound to either a Clerk JWT token getter or Demo Mode header.
 */
export function createApiClient({ getToken, isDemoSession }) {
  async function buildHeaders(extraHeaders = {}, isFormData = false) {
    const headers = { ...extraHeaders };

    if (!isFormData && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    if (getToken) {
      let token = await getToken();
      if (!token) {
        // Retry once bypassing client token cache right after session hydration.
        token = await getToken({ skipCache: true });
      }
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    if (isDemoSession && !headers.Authorization) {
      headers['X-Demo-Session'] = 'true';
    }

    return headers;
  }

  return {
    async getHealth() {
      const res = await fetch(buildUrl('/api/health'));
      return parseResponse(res);
    },

    async getMe() {
      const res = await fetch(buildUrl('/api/me'), {
        credentials: 'include',
        headers: await buildHeaders(),
      });
      return parseResponse(res);
    },

    async uploadReferenceImage(file) {
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch(buildUrl('/api/uploads/image'), {
        method: 'POST',
        credentials: 'include',
        headers: await buildHeaders({}, true),
        body: formData,
      });
      return parseResponse(res);
    },

    async createGeneration(payload) {
      const res = await fetch(buildUrl('/api/generations'), {
        method: 'POST',
        credentials: 'include',
        headers: await buildHeaders(),
        body: JSON.stringify(payload),
      });
      return parseResponse(res);
    },

    async getGeneration(jobId) {
      const res = await fetch(buildUrl(`/api/generations/${jobId}`), {
        credentials: 'include',
        headers: await buildHeaders(),
      });
      return parseResponse(res);
    },

    async listGenerations({ type, status, limit = 50, offset = 0 } = {}) {
      const params = new URLSearchParams();
      if (type && type !== 'all') params.set('type', type);
      if (status && status !== 'all') params.set('status', status);
      params.set('limit', String(limit));
      params.set('offset', String(offset));

      const res = await fetch(buildUrl(`/api/generations?${params.toString()}`), {
        credentials: 'include',
        headers: await buildHeaders(),
      });
      return parseResponse(res);
    },

    async deleteGeneration(jobId) {
      const res = await fetch(buildUrl(`/api/generations/${jobId}`), {
        method: 'DELETE',
        credentials: 'include',
        headers: await buildHeaders(),
      });
      return parseResponse(res);
    },
  };
}
