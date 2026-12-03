const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
const TOKEN_KEY = 'lumendx_token';

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiRequestError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/**
 * Small fetch wrapper with auth header, JSON handling, blob downloads
 * and automatic retry for cold-starting free-tier servers.
 */
export async function request(path, { method = 'GET', body, formData, responseType = 'json', retries = 2 } = {}) {
  const headers = {};
  const token = tokenStorage.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: formData || (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch (networkError) {
    if (retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      return request(path, { method, body, formData, responseType, retries: retries - 1 });
    }
    throw new ApiRequestError('Unable to reach the LumenDx server. It may be waking up — please try again in a few seconds.', 0);
  }

  if ((response.status === 502 || response.status === 503) && retries > 0 && method === 'GET') {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    return request(path, { method, body, formData, responseType, retries: retries - 1 });
  }

  if (!response.ok) {
    let payload = {};
    try {
      payload = await response.json();
    } catch {
      /* non-JSON error */
    }
    if (response.status === 401 && token) window.dispatchEvent(new Event('lumendx:unauthorized'));
    throw new ApiRequestError(payload.message || `Request failed (${response.status})`, response.status, payload.details);
  }

  if (responseType === 'blob') return response.blob();
  return response.status === 204 ? null : response.json();
}
