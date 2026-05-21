const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');

// ── Token helpers ──────────────────────────────────────────────────────────────
export function getAccessToken() { return localStorage.getItem('accessToken'); }
export function getRefreshToken() { return localStorage.getItem('refreshToken'); }
export function setTokens(access: string, refresh: string) {
  localStorage.setItem('accessToken', access);
  localStorage.setItem('refreshToken', refresh);
}
export function clearTokens() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
}

// ── Refresh mutex ──────────────────────────────────────────────────────────────
// Tránh N call song song cùng gọi /auth/refresh khi access token hết hạn.
// Chỉ 1 promise refresh active tại một thời điểm; mọi call khác await chung.
let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) return refreshPromise;

  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new Error('No refresh token');

  refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  })
    .then(async (res) => {
      if (!res.ok) {
        clearTokens();
        throw new Error('Session expired');
      }
      const json = await res.json();
      setTokens(json.data.accessToken, json.data.refreshToken);
      return json.data.accessToken as string;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

// ── Fetch wrapper with auto-auth ───────────────────────────────────────────────
async function fetchAPI(path: string, options: RequestInit = {}): Promise<any> {
  const token = getAccessToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(options.headers as Record<string, string> || {}) };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  // Don't set Content-Type for FormData
  if (options.body instanceof FormData) delete headers['Content-Type'];

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  // Auto refresh on 401
  if (res.status === 401 && getRefreshToken()) {
    const newAccessToken = await refreshAccessToken();
    headers['Authorization'] = `Bearer ${newAccessToken}`;
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  }

  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'API Error');
  return data.data;
}

// ── Auth API ───────────────────────────────────────────────────────────────────
export const authAPI = {
  async login(email: string, password: string) {
    const data = await fetchAPI('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    setTokens(data.accessToken, data.refreshToken);
    return data.user;
  },
  async register(body: { name: string; email: string; password: string; university?: string; major?: string; projectTitle?: string; presentationMode?: string; presentationTopic?: string; englishLevel?: string }) {
    const data = await fetchAPI('/auth/register', { method: 'POST', body: JSON.stringify(body) });
    setTokens(data.accessToken, data.refreshToken);
    return data.user;
  },
  async logout() {
    const refreshToken = getRefreshToken();
    try {
      await fetchAPI('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch { /* ignore */ }
    clearTokens();
  },
};

// ── User API ───────────────────────────────────────────────────────────────────
export const userAPI = {
  getProfile: () => fetchAPI('/users/me'),
  updateProfile: (body: Record<string, any>) => fetchAPI('/users/me', { method: 'PUT', body: JSON.stringify(body) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    fetchAPI('/users/me/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) }),
};

// ── Document API ───────────────────────────────────────────────────────────────
export const documentAPI = {
  list: () => fetchAPI('/documents'),
  upload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return fetchAPI('/documents/upload', { method: 'POST', body: form });
  },
  get: (id: string) => fetchAPI(`/documents/${id}`),
  delete: (id: string) => fetchAPI(`/documents/${id}`, { method: 'DELETE' }),
  analyze: (id: string) => fetchAPI(`/documents/${id}/analyze`, { method: 'POST' }),
  getAnalysis: (id: string) => fetchAPI(`/documents/${id}/analysis`),
};

// ── Analysis API ───────────────────────────────────────────────────────────────
export const analysisAPI = {
  getLatest: (documentId?: string) => fetchAPI(`/analysis/latest${documentId ? `?documentId=${encodeURIComponent(documentId)}` : ''}`),
  getById: (id: string) => fetchAPI(`/analysis/${id}`),
};

// ── Q&A API ────────────────────────────────────────────────────────────────────
export const qaAPI = {
  generate: (count: number, difficulty: string, documentId?: string) =>
    fetchAPI('/qa/generate', { method: 'POST', body: JSON.stringify({ count, difficulty, documentId }) }),
  submitAnswer: (sessionId: string, questionIndex: number, answer: string) =>
    fetchAPI(`/qa/sessions/${sessionId}/submit`, { method: 'POST', body: JSON.stringify({ questionIndex, answer }) }),
  getSessions: () => fetchAPI('/qa/sessions'),
  getSession: (id: string) => fetchAPI(`/qa/sessions/${id}`),
};

// ── English API ────────────────────────────────────────────────────────────────
export const englishAPI = {
  getSpecializations: () => fetchAPI('/english/specializations'),
  getVocabulary: (level?: string, category?: string, specialization?: string) => {
    const params = new URLSearchParams();
    if (level) params.set('level', level);
    if (category) params.set('category', category);
    if (specialization) params.set('specialization', specialization);
    const qs = params.toString();
    return fetchAPI(`/english/vocabulary${qs ? '?' + qs : ''}`);
  },
  getPhrases: (specialization?: string) => {
    const params = new URLSearchParams();
    if (specialization) params.set('specialization', specialization);
    const qs = params.toString();
    return fetchAPI(`/english/phrases${qs ? '?' + qs : ''}`);
  },
  getProgress: (specialization?: string) => {
    const params = new URLSearchParams();
    if (specialization) params.set('specialization', specialization);
    const qs = params.toString();
    return fetchAPI(`/english/progress${qs ? '?' + qs : ''}`);
  },
  learnWord: (word: string, specialization?: string, learned = true) =>
    fetchAPI('/english/progress', {
      method: 'POST',
      body: JSON.stringify({ word, specialization, learned }),
    }),
  createVocabulary: (body: Record<string, any>) =>
    fetchAPI('/english/vocabulary', { method: 'POST', body: JSON.stringify(body) }),
  updateVocabulary: (id: string, body: Record<string, any>) =>
    fetchAPI(`/english/vocabulary/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteVocabulary: (id: string) => fetchAPI(`/english/vocabulary/${id}`, { method: 'DELETE' }),
};

// ── Dashboard API ──────────────────────────────────────────────────────────────
export const dashboardAPI = {
  getStats: () => fetchAPI('/dashboard/stats'),
  getScoreHistory: () => fetchAPI('/dashboard/score-history'),
  getSkills: () => fetchAPI('/dashboard/skills'),
  getActivities: () => fetchAPI('/dashboard/activities'),
};

// ── Admin API ──────────────────────────────────────────────────────────────────
export const adminAPI = {
  getStats: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    fetchAPI(`/admin/stats?period=${period}`).then((r) => r.data),

  getUsers: (params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: 'all' | 'active' | 'locked';
    sort?: 'newest' | 'oldest';
  } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.search) q.set('search', params.search);
    if (params.status) q.set('status', params.status);
    if (params.sort) q.set('sort', params.sort);
    return fetchAPI(`/admin/users?${q}`).then((r) => r.data);
  },

  getUserById: (id: string) =>
    fetchAPI(`/admin/users/${id}`).then((r) => r.data),

  lockUser: (id: string, locked: boolean) =>
    fetchAPI(`/admin/users/${id}/lock`, {
      method: 'PATCH',
      body: JSON.stringify({ locked }),
    }).then((r) => r.data),

  getDocumentStats: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    fetchAPI(`/admin/documents?period=${period}`).then((r) => r.data),

  getSystemHealth: () =>
    fetchAPI('/admin/system').then((r) => r.data),
};
