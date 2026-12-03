import { request } from './httpClient';

const query = (params = {}) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null));
  const text = search.toString();
  return text ? `?${text}` : '';
};

export const authApi = {
  register: (data) => request('/auth/register', { method: 'POST', body: data }),
  verifyEmail: (email, otp) => request('/auth/verify-email', { method: 'POST', body: { email, otp } }),
  resendOtp: (email, purpose) => request('/auth/resend-otp', { method: 'POST', body: { email, purpose } }),
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password } }),
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (data) => request('/auth/reset-password', { method: 'POST', body: data }),
  me: () => request('/auth/me'),
  updateProfile: (data) => request('/auth/me', { method: 'PUT', body: data }),
  changePassword: (data) => request('/auth/me/password', { method: 'PUT', body: data }),
};

export const patientApi = {
  list: (params) => request(`/patients${query(params)}`),
  get: (id) => request(`/patients/${id}`),
  create: (data) => request('/patients', { method: 'POST', body: data }),
  update: (id, data) => request(`/patients/${id}`, { method: 'PUT', body: data }),
  timeline: (id) => request(`/patients/${id}/timeline`),
};

export const imageApi = {
  list: (params) => request(`/images${query(params)}`),
  get: (id) => request(`/images/${id}`),
  upload: (formData) => request('/images', { method: 'POST', formData }),
  remove: (id) => request(`/images/${id}`, { method: 'DELETE' }),
  file: (id, download = false) => request(`/images/${id}/file${download ? '?download=1' : ''}`, { responseType: 'blob' }),
};

export const analysisApi = {
  analyse: (imageId, options = {}) => request(`/analyses/image/${imageId}`, { method: 'POST', body: options, retries: 0 }),
  get: (id) => request(`/analyses/${id}`),
  heatmap: (id) => request(`/analyses/${id}/heatmap`, { responseType: 'blob' }),
  report: (id) => request(`/analyses/${id}/report?download=1`, { responseType: 'blob' }),
};

export const dashboardApi = {
  summary: () => request('/dashboard'),
};

export const modelApi = {
  list: () => request('/models'),
};

export const chatApi = {
  send: (message, history, analysisId) => request('/chat', { method: 'POST', body: { message, history, analysisId }, retries: 0 }),
};
