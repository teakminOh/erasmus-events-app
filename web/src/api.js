const baseUrl = (import.meta.env.VITE_API_URL || 'http://localhost:8080').replace(/\/$/, '');

export async function request(path, { token, method = 'GET', data, signal } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (data) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${baseUrl}/api/v1${path}`, {
    method, headers, signal, body: data ? JSON.stringify(data) : undefined
  });
  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    const error = new Error(details.message || `Request failed (HTTP ${response.status}).`);
    error.status = response.status;
    error.code = details.code;
    throw error;
  }
  // 204 No Content (for example a moderator's decision) has no body to read.
  return response.status === 204 ? null : response.json();
}
