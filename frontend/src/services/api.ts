const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');
// Backend origin for static assets (avatars): API_BASE without the trailing /api.
// In production API_BASE is '/api', so MEDIA_BASE becomes '' and avatar URLs
// resolve as same-origin relative paths (e.g. '/uploads/avatars/..'). Intended.
export const MEDIA_BASE = API_BASE.replace(/\/api\/?$/, '');

// ── In-memory token store ──────────────────────────────────────────────────────
// accessToken lives ONLY in module memory — never localStorage.
// It's intentionally lost on page reload; AuthContext calls attemptSilentRefresh()
// on mount to restore the session via the httpOnly refreshToken cookie.
let _accessToken: string | null = null;
// Expiry (epoch seconds) of _accessToken, decoded from its JWT `exp` claim.
// 0 = unknown. Used to refresh proactively *before* a request 401s, which
// avoids the visible "request → 401 → refresh → identical retry" duplicate.
let _accessTokenExp = 0;
// Refresh this many seconds before the token actually expires (covers clock
// skew + in-flight latency).
const TOKEN_REFRESH_SKEW_S = 30;

export function getAccessToken(): string | null { return _accessToken; }
export function setAccessToken(token: string): void {
  _accessToken = token;
  _accessTokenExp = decodeJwtExp(token);
}
export function clearAccessToken(): void { _accessToken = null; _accessTokenExp = 0; }

function decodeJwtExp(token: string): number {
  try {
    const payload = token.split('.')[1];
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof json.exp === 'number' ? json.exp : 0;
  } catch {
    return 0;
  }
}

function isTokenNearExpiry(): boolean {
  if (!_accessTokenExp) return false; // unknown expiry → let the 401 path handle it
  return Date.now() >= (_accessTokenExp - TOKEN_REFRESH_SKEW_S) * 1000;
}

// ── Refresh mutex ──────────────────────────────────────────────────────────────
// Prevents multiple parallel calls from each triggering /auth/refresh.
let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',           // sends the httpOnly cookie
    headers: { 'Content-Type': 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) {
        clearAccessToken();
        throw new Error('Session expired');
      }
      const json = await res.json();
      setAccessToken(json.data.accessToken);
      return json.data.accessToken as string;
    })
    .finally(() => { refreshPromise = null; });

  return refreshPromise;
}

// Bridge cập nhật số dư credit: backend trả `creditsRemaining` trong `data` của
// các tác vụ AI có tính phí. AuthContext đăng ký listener để cập nhật user.credits.
let creditsListener: ((credits: number) => void) | null = null;
export function setCreditsListener(fn: ((credits: number) => void) | null) {
  creditsListener = fn;
}

// ── Fetch wrapper with auto-auth ───────────────────────────────────────────────
async function fetchAPI(path: string, options: RequestInit = {}): Promise<any> {
  let token = getAccessToken();
  // Proactively refresh an about-to-expire token so the request doesn't 401 and
  // get re-sent (which shows up as two identical requests in the Network tab).
  // The 401-retry below stays as a fallback for tokens revoked early (e.g. a
  // logout on another device bumping tokenVersion).
  if (token && isTokenNearExpiry()) {
    try {
      token = await refreshAccessToken();
    } catch {
      token = null; // refresh failed — fall through; request will 401 and surface the error
    }
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (options.body instanceof FormData) delete headers['Content-Type'];

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include' });

  // Auto-refresh on 401 — the httpOnly cookie carries the refresh token
  if (res.status === 401) {
    try {
      const newToken = await refreshAccessToken();
      headers['Authorization'] = `Bearer ${newToken}`;
      res = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include' });
    } catch {
      // refresh failed — fall through to throw below
    }
  }

  let data: any;
  try {
    data = await res.json();
  } catch {
    // Non-JSON body (e.g. 502 from a proxy). Construct a clean error instead of
    // letting SyntaxError surface with no status information.
    const err = new Error(`Server error (${res.status})`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  if (!res.ok) {
    const err = new Error(data?.message || 'API Error') as Error & {
      status?: number;
      fieldErrors?: Record<string, string[]>;
    };
    err.status = res.status;
    // Zod validation responses carry per-field messages in `errors`
    // (see backend validate.middleware) — expose them so forms can map
    // each message back to its input instead of showing the generic text.
    if (data?.errors && typeof data.errors === 'object') err.fieldErrors = data.errors;
    throw err;
  }
  if (data?.data && typeof data.data.creditsRemaining === 'number') {
    creditsListener?.(data.data.creditsRemaining);
  }
  return data.data;
}

// ── Auth API ───────────────────────────────────────────────────────────────────
export const authAPI = {
  async login(email: string, password: string) {
    const data = await fetchAPI('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    setAccessToken(data.accessToken);
    return data.user;
  },

  async register(body: {
    name: string; email: string; password: string;
    university?: string; major?: string; projectTitle?: string;
    presentationMode?: string; presentationTopic?: string; englishLevel?: string;
  }) {
    const data = await fetchAPI('/auth/register', { method: 'POST', body: JSON.stringify(body) });
    setAccessToken(data.accessToken);
    return data.user;
  },

  async loginWithGoogle(idToken: string) {
    const data = await fetchAPI('/auth/google', { method: 'POST', body: JSON.stringify({ idToken }) });
    setAccessToken(data.accessToken);
    return data.user;
  },

  forgotPassword: (email: string) =>
    fetchAPI('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),

  resetPassword: (email: string, code: string, newPassword: string) =>
    fetchAPI('/auth/reset-password', { method: 'POST', body: JSON.stringify({ email, code, newPassword }) }),

  async logout() {
    try {
      await fetchAPI('/auth/logout', { method: 'POST' });
    } catch { /* ignore — clear local state regardless */ }
    clearAccessToken();
  },

  /** Call on app startup to silently restore a session from the httpOnly cookie. */
  async attemptSilentRefresh(): Promise<string | null> {
    try {
      return await refreshAccessToken();
    } catch {
      return null;
    }
  },
};

// ── User API ───────────────────────────────────────────────────────────────────
export const userAPI = {
  getProfile: () => fetchAPI('/users/me'),
  updateProfile: (body: Record<string, any>) => fetchAPI('/users/me', { method: 'PUT', body: JSON.stringify(body) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    fetchAPI('/users/me/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) }),
  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    // fetchAPI deletes Content-Type for FormData so the browser sets the boundary.
    return fetchAPI('/users/me/avatar', { method: 'PUT', body: form });
  },
};

// ── Feedback API ─────────────────────────────────────────────────────────────
export const feedbackAPI = {
  submit: (type: 'suggestion' | 'bug' | 'other', content: string) =>
    fetchAPI('/feedback', { method: 'POST', body: JSON.stringify({ type, content }) }),
};

// ── Payment API ──────────────────────────────────────────────────────────────
export type PaymentOrderStatus = 'pending' | 'paid' | 'cancelled' | 'expired';

export interface PaymentOrderInfo {
  orderCode: number;
  packageId: string;
  amount: number;
  credits: number;
  status: PaymentOrderStatus;
  paidAt: string | null;
  createdAt: string;
  expiredAt: string;
}

export interface CheckoutResult extends PaymentOrderInfo {
  checkoutUrl: string;
  qrCode: string; // chuỗi EMV VietQR — render bằng <QRCode value={...}/>
}

export const paymentAPI = {
  checkout: (packageId: string): Promise<CheckoutResult> =>
    fetchAPI('/payments/checkout', { method: 'POST', body: JSON.stringify({ packageId }) }),
  getOrder: (orderCode: number): Promise<PaymentOrderInfo> =>
    fetchAPI(`/payments/orders/${orderCode}`),
  syncOrder: (orderCode: number): Promise<PaymentOrderInfo> =>
    fetchAPI(`/payments/orders/${orderCode}/sync`, { method: 'POST' }),
  listOrders: (): Promise<PaymentOrderInfo[]> => fetchAPI('/payments/orders'),
};

// ── Subjects API ─────────────────────────────────────────────────────────────
export type SubjectOption = { id: string; label: string };
export type MajorOption = { id: string; label: string; subjects: SubjectOption[] };

export const subjectsAPI = {
  getAll: (): Promise<MajorOption[]> => fetchAPI('/subjects'),
};

// ── Document API ───────────────────────────────────────────────────────────────
export const documentAPI = {
  list: () => fetchAPI('/documents'),
  upload: (file: File, opts?: { sessionId?: string; replacesDocumentId?: string }) => {
    const form = new FormData();
    form.append('file', file);
    if (opts?.sessionId) form.append('sessionId', opts.sessionId);
    if (opts?.replacesDocumentId) form.append('replacesDocumentId', opts.replacesDocumentId);
    return fetchAPI('/documents/upload', { method: 'POST', body: form });
  },
  get: (id: string) => fetchAPI(`/documents/${id}`),
  delete: (id: string) => fetchAPI(`/documents/${id}`, { method: 'DELETE' }),
  analyze: (id: string, subject?: { majorId?: string; subjectId?: string }, feedbackLanguage?: 'vi' | 'en') =>
    fetchAPI(`/documents/${id}/analyze`, {
      method: 'POST',
      body: JSON.stringify({ ...(subject || {}), ...(feedbackLanguage ? { feedbackLanguage } : {}) }),
    }),
  getAnalysis: (id: string) => fetchAPI(`/documents/${id}/analysis`),
};

// ── Practice Session API ─────────────────────────────────────────────────────
export const sessionAPI = {
  create: (type: string, title: string) =>
    fetchAPI('/sessions', { method: 'POST', body: JSON.stringify({ type, title }) }),
  list: () => fetchAPI('/sessions'),
  get: (id: string) => fetchAPI(`/sessions/${encodeURIComponent(id)}`),
  delete: (id: string) => fetchAPI(`/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

// ── Analysis API ───────────────────────────────────────────────────────────────
export const analysisAPI = {
  getLatest: (documentId?: string) => fetchAPI(`/analysis/latest${documentId ? `?documentId=${encodeURIComponent(documentId)}` : ''}`),
  getOverall: () => fetchAPI('/analysis/overall'),
  getById: (id: string) => fetchAPI(`/analysis/${id}`),
};

// ── Q&A API ────────────────────────────────────────────────────────────────────
export const qaAPI = {
  generate: (
    count: number,
    difficulty: string,
    documentId?: string,
    subject?: { majorId?: string; subjectId?: string },
    sessionId?: string,
    language?: 'vi' | 'en',
  ) =>
    fetchAPI('/qa/generate', {
      method: 'POST',
      body: JSON.stringify({
        count,
        difficulty,
        documentId,
        ...(subject || {}),
        ...(sessionId ? { sessionId } : {}),
        ...(language ? { language } : {}),
      }),
    }),
  submitAnswer: (sessionId: string, questionIndex: number, answer: string) =>
    fetchAPI(`/qa/sessions/${sessionId}/submit`, { method: 'POST', body: JSON.stringify({ questionIndex, answer }) }),
  getSessions: (sessionId?: string) =>
    fetchAPI(`/qa/sessions${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`),
  getSession: (id: string) => fetchAPI(`/qa/sessions/${id}`),
  getDocumentScore: (documentId: string) => fetchAPI(`/qa/document/${encodeURIComponent(documentId)}/score`),
};

// ── Mock Defense API ───────────────────────────────────────────────────────────
export const defenseAPI = {
  start: (body: { documentId: string; sessionId?: string; language: 'vi' | 'en'; timePerQuestion: 60 | 90 | 120; majorId?: string; subjectId?: string }) =>
    fetchAPI('/qa/defense/start', { method: 'POST', body: JSON.stringify(body) }),
  submitAudio: (id: string, questionIndex: number, audio: Blob) => {
    const form = new FormData();
    form.append('questionIndex', String(questionIndex));
    // fetchAPI tự bỏ Content-Type cho FormData để browser set boundary.
    form.append('audio', audio, 'answer.webm');
    return fetchAPI(`/qa/defense/${id}/answer`, { method: 'POST', body: form });
  },
  getReport: (id: string) => fetchAPI(`/qa/defense/${id}/report`),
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
    fetchAPI('/english/progress', { method: 'POST', body: JSON.stringify({ word, specialization, learned }) }),
  createVocabulary: (body: Record<string, any>) =>
    fetchAPI('/english/vocabulary', { method: 'POST', body: JSON.stringify(body) }),
  updateVocabulary: (id: string, body: Record<string, any>) =>
    fetchAPI(`/english/vocabulary/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteVocabulary: (id: string) => fetchAPI(`/english/vocabulary/${id}`, { method: 'DELETE' }),
  getDocumentSet: (documentId: string) => fetchAPI(`/english/documents/${documentId}`),
  generateDocumentSet: (documentId: string, force = false) =>
    fetchAPI(`/english/documents/${documentId}/generate${force ? '?force=true' : ''}`, { method: 'POST' }),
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
    fetchAPI(`/admin/stats?period=${period}`),
  getUsers: (params: {
    page?: number; limit?: number; search?: string;
    status?: 'all' | 'active' | 'locked'; sort?: 'newest' | 'oldest';
  } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.search) q.set('search', params.search);
    if (params.status) q.set('status', params.status);
    if (params.sort) q.set('sort', params.sort);
    return fetchAPI(`/admin/users?${q}`);
  },
  getUserById: (id: string) => fetchAPI(`/admin/users/${id}`),
  lockUser: (id: string, locked: boolean) =>
    fetchAPI(`/admin/users/${id}/lock`, { method: 'PATCH', body: JSON.stringify({ locked }) }),
  getDocumentStats: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    fetchAPI(`/admin/documents?period=${period}`),
  getSystemHealth: () => fetchAPI('/admin/system'),
  getFeedback: (params: {
    page?: number; limit?: number;
    status?: 'all' | 'new' | 'resolved'; type?: 'all' | 'suggestion' | 'bug' | 'other';
    sort?: 'newest' | 'oldest';
  } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.type && params.type !== 'all') q.set('type', params.type);
    if (params.sort) q.set('sort', params.sort);
    return fetchAPI(`/admin/feedback?${q}`);
  },
  updateFeedbackStatus: (id: string, status: 'new' | 'resolved') =>
    fetchAPI(`/admin/feedback/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
};
