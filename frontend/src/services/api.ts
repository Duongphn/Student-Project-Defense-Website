const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');
// Backend origin for static assets (avatars): API_BASE without the trailing /api.
// In production API_BASE is '/api', so MEDIA_BASE becomes '' and avatar URLs
// resolve as same-origin relative paths (e.g. '/uploads/avatars/..'). Intended.
export const MEDIA_BASE = API_BASE.replace(/\/api\/?$/, '');

// ── Public visit beacon ─────────────────────────────────────────────────────────
// Fire-and-forget analytics ping. Never sends auth, never throws into the UI.
// visitorId is a stable anonymous id persisted in localStorage so unique-visitor
// counts survive across sessions.
export function trackVisit(payload: { path?: string; referrer?: string; userId?: string }): void {
  try {
    const VALID_VISITOR_ID = /^[A-Za-z0-9_-]{8,64}$/;
    let visitorId = localStorage.getItem('tc_visitor_id');
    if (!visitorId || !VALID_VISITOR_ID.test(visitorId)) {
      const raw = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      visitorId = raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
      localStorage.setItem('tc_visitor_id', visitorId);
    }
    const body = JSON.stringify({ visitorId, ...payload });
    const url = `${API_BASE}/visits`;
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }));
    } else {
      void fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    /* analytics must never break the app */
  }
}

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
// Circuit-breaker for the refresh flow. Once /auth/refresh returns 401 we KNOW
// there is no valid session (no/expired refresh cookie). Without this flag every
// protected request on a logged-out page independently fires /auth/refresh, which
// quickly trips the backend auth rate limiter (429 storm seen in prod). While set,
// refreshAccessToken() short-circuits without hitting the network. It is reset the
// moment a real session appears (setAccessToken on login/register/google/refresh).
// NOT latched on 429/5xx/network errors — those are transient and must stay retryable.
let _sessionKnownAbsent = false;

export function getAccessToken(): string | null { return _accessToken; }
export function setAccessToken(token: string): void {
  _accessToken = token;
  _accessTokenExp = decodeJwtExp(token);
  _sessionKnownAbsent = false; // a valid token means a session exists — re-arm refresh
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
  // Logged-out and already proven so by a prior 401 — don't spam /auth/refresh.
  if (_sessionKnownAbsent) return Promise.reject(new Error('No session'));

  refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',           // sends the httpOnly cookie
    headers: { 'Content-Type': 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) {
        clearAccessToken();
        // 401 = no/invalid refresh cookie → latch the breaker so subsequent
        // protected requests stop retrying refresh. 429/5xx are transient and
        // must stay retryable, so only latch on 401.
        if (res.status === 401) _sessionKnownAbsent = true;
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

// Bridge hết phiên: khi một endpoint cần đăng nhập vẫn 401 sau khi đã thử refresh,
// AuthContext đăng ký listener này để xoá user + điều hướng về trang đăng nhập.
let sessionExpiredListener: (() => void) | null = null;
export function setSessionExpiredListener(fn: (() => void) | null) {
  sessionExpiredListener = fn;
}

// ── Timeouts ─────────────────────────────────────────────────────────────────
const DEFAULT_TIMEOUT_MS = 60_000;   // CRUD/read thông thường
const AI_TIMEOUT_MS = 200_000;       // tác vụ AI sinh/chấm (khớp backend 180s + buffer)
const UPLOAD_TIMEOUT_MS = 600_000;   // upload file lớn (video tới 500MB)

// ── Error helpers ────────────────────────────────────────────────────────────
export type ApiError = Error & {
  status?: number;
  fieldErrors?: Record<string, string[]>;
  isTimeout?: boolean;
  isNetwork?: boolean;
};

function makeError(message: string, status?: number, extra?: Partial<ApiError>): ApiError {
  const err = new Error(message) as ApiError;
  if (status !== undefined) err.status = status;
  if (extra) Object.assign(err, extra);
  return err;
}
const makeTimeoutError = () =>
  makeError('Kết nối quá chậm hoặc đã hết thời gian chờ. Vui lòng thử lại.', 408, { isTimeout: true });
const makeNetworkError = () =>
  makeError('Không thể kết nối tới máy chủ. Kiểm tra kết nối mạng rồi thử lại.', 0, { isNetwork: true });

// Map mã trạng thái HTTP phổ biến → thông báo tiếng Việt thân thiện (dùng khi
// backend không trả message JSON, ví dụ 413/502/504 từ proxy).
function friendlyStatusMessage(status: number): string {
  switch (status) {
    case 401: return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    case 403: return 'Bạn không có quyền thực hiện thao tác này.';
    case 408: return 'Hết thời gian chờ. Vui lòng thử lại.';
    case 413: return 'File quá lớn so với giới hạn cho phép.';
    case 429: return 'Bạn thao tác quá nhanh, vui lòng thử lại sau giây lát.';
    case 500: return 'Máy chủ gặp lỗi. Vui lòng thử lại sau.';
    case 502:
    case 503:
    case 504: return 'Máy chủ đang bận hoặc phản hồi chậm, vui lòng thử lại.';
    default: return `Đã có lỗi xảy ra (mã ${status}).`;
  }
}

// ── Fetch wrapper with auto-auth ───────────────────────────────────────────────
async function fetchAPI(path: string, options: RequestInit = {}, cfg: { timeoutMs?: number } = {}): Promise<any> {
  const timeoutMs = cfg.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const isAuthPath = path.startsWith('/auth/');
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

  // Abort the request if it exceeds the timeout so the UI never hangs forever.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include', signal: controller.signal });
    } catch (e) {
      throw controller.signal.aborted ? makeTimeoutError() : makeNetworkError();
    }

    // Auto-refresh on 401 — the httpOnly cookie carries the refresh token
    if (res.status === 401) {
      try {
        const newToken = await refreshAccessToken();
        headers['Authorization'] = `Bearer ${newToken}`;
        res = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include', signal: controller.signal });
      } catch (e) {
        if (controller.signal.aborted) throw makeTimeoutError();
        // refresh failed — fall through; the 401 is handled below
      }
    }

    // Session truly expired: a protected endpoint still 401s after a refresh
    // attempt. Notify AuthContext (clears user + routes to login) instead of
    // leaving the user on a page where every action silently fails.
    if (res.status === 401 && !isAuthPath) {
      sessionExpiredListener?.();
      throw makeError(friendlyStatusMessage(401), 401);
    }

    let data: any;
    try {
      data = await res.json();
    } catch {
      // Non-JSON body (e.g. 502/413 from a proxy). Surface a friendly message
      // instead of letting SyntaxError bubble with no status information.
      throw makeError(friendlyStatusMessage(res.status), res.status);
    }
    if (!res.ok) {
      const err = makeError(data?.message || friendlyStatusMessage(res.status), res.status);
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
  } finally {
    clearTimeout(timer);
  }
}

// ── Upload with progress ───────────────────────────────────────────────────────
// `fetch` can't report upload progress, so large-file uploads go through XHR which
// exposes `upload.onprogress`. Mirrors the fetchAPI contract (returns data.data,
// throws ApiError, notifies credits/session-expired listeners).
async function uploadWithProgress(path: string, formData: FormData, onProgress?: (percent: number) => void): Promise<any> {
  let token = getAccessToken();
  if (token && isTokenNearExpiry()) {
    try { token = await refreshAccessToken(); } catch { token = null; }
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}${path}`);
    xhr.withCredentials = true;
    xhr.timeout = UPLOAD_TIMEOUT_MS;
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
      };
    }
    xhr.onload = () => {
      let data: any = null;
      try { data = JSON.parse(xhr.responseText); } catch { /* non-JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) {
        if (data?.data && typeof data.data.creditsRemaining === 'number') creditsListener?.(data.data.creditsRemaining);
        resolve(data?.data);
      } else if (xhr.status === 401) {
        sessionExpiredListener?.();
        reject(makeError(friendlyStatusMessage(401), 401));
      } else {
        const err = makeError(data?.message || friendlyStatusMessage(xhr.status), xhr.status);
        if (data?.errors && typeof data.errors === 'object') err.fieldErrors = data.errors;
        reject(err);
      }
    };
    xhr.onerror = () => reject(makeNetworkError());
    xhr.ontimeout = () => reject(makeTimeoutError());
    xhr.send(formData);
  });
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
  upload: (file: File, opts?: { sessionId?: string; replacesDocumentId?: string; onProgress?: (percent: number) => void }) => {
    const form = new FormData();
    form.append('file', file);
    if (opts?.sessionId) form.append('sessionId', opts.sessionId);
    if (opts?.replacesDocumentId) form.append('replacesDocumentId', opts.replacesDocumentId);
    return uploadWithProgress('/documents/upload', form, opts?.onProgress);
  },
  get: (id: string) => fetchAPI(`/documents/${id}`),
  delete: (id: string) => fetchAPI(`/documents/${id}`, { method: 'DELETE' }),
  analyze: (id: string, subject?: { majorId?: string; subjectId?: string }, feedbackLanguage?: 'vi' | 'en') =>
    fetchAPI(`/documents/${id}/analyze`, {
      method: 'POST',
      body: JSON.stringify({ ...(subject || {}), ...(feedbackLanguage ? { feedbackLanguage } : {}) }),
    }, { timeoutMs: AI_TIMEOUT_MS }),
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
    }, { timeoutMs: AI_TIMEOUT_MS }),
  submitAnswer: (sessionId: string, questionIndex: number, answer: string) =>
    fetchAPI(`/qa/sessions/${sessionId}/submit`, { method: 'POST', body: JSON.stringify({ questionIndex, answer }) }, { timeoutMs: AI_TIMEOUT_MS }),
  getSessions: (sessionId?: string) =>
    fetchAPI(`/qa/sessions${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`),
  getSession: (id: string) => fetchAPI(`/qa/sessions/${id}`),
  getDocumentScore: (documentId: string) => fetchAPI(`/qa/document/${encodeURIComponent(documentId)}/score`),
};

// ── Mock Defense API ───────────────────────────────────────────────────────────

// Tải audio TTS (binary). KHÔNG dùng fetchAPI vì nó parse JSON. Trả Blob, hoặc
// null khi server tắt TTS (204) / lỗi / mạng → caller tự fallback Web Speech.
async function fetchTTSAudio(path: string): Promise<Blob | null> {
  let token = getAccessToken();
  if (token && isTokenNearExpiry()) {
    try { token = await refreshAccessToken(); } catch { token = null; }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    let res = await fetch(`${API_BASE}${path}`, { headers, credentials: 'include', signal: controller.signal });
    if (res.status === 401) {
      try {
        const newToken = await refreshAccessToken();
        res = await fetch(`${API_BASE}${path}`, {
          headers: { Authorization: `Bearer ${newToken}` },
          credentials: 'include',
          signal: controller.signal,
        });
      } catch {
        return null;
      }
    }
    if (res.status === 204 || !res.ok) return null;
    const blob = await res.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null; // mạng/timeout → fallback
  } finally {
    clearTimeout(timer);
  }
}

export interface SpokenSessionSummary {
  _id: string;
  createdAt: string;
  averageScore: number;
  answeredCount?: number;
  totalQuestions: number;
  conversationComplete?: boolean;
  documentId?: { _id: string; name: string; type?: string } | null;
  subjectLabel?: string;
  topic?: string;
  language?: 'vi' | 'en';
  timePerQuestion?: number;
  maxTurns?: number;
}

export const defenseAPI = {
  start: (body: { documentId: string; sessionId?: string; language: 'vi' | 'en'; timePerQuestion: 60 | 90 | 120; majorId?: string; subjectId?: string; maxTurns?: 4 | 6 | 8 }) =>
    fetchAPI('/qa/defense/start', { method: 'POST', body: JSON.stringify(body) }, { timeoutMs: AI_TIMEOUT_MS }),
  // Lịch sử phiên nói (mock_defense mặc định; english_speaking cho luyện nói).
  list: (kind?: 'mock_defense' | 'english_speaking'): Promise<SpokenSessionSummary[]> =>
    fetchAPI(`/qa/defense${kind === 'english_speaking' ? '?kind=english_speaking' : ''}`),
  submitAudio: (id: string, questionIndex: number, audio: Blob) => {
    const form = new FormData();
    form.append('questionIndex', String(questionIndex));
    // fetchAPI tự bỏ Content-Type cho FormData để browser set boundary.
    form.append('audio', audio, 'answer.webm');
    return fetchAPI(`/qa/defense/${id}/answer`, { method: 'POST', body: form }, { timeoutMs: AI_TIMEOUT_MS });
  },
  getReport: (id: string) => fetchAPI(`/qa/defense/${id}/report`),
  next: (id: string, opts?: { skip?: boolean; end?: boolean }): Promise<{ done: boolean; question?: { question: string; difficulty: string; category: string; asker?: string; isFollowUp?: boolean; parentIndex?: number }; questionIndex?: number; totalAsked: number }> =>
    fetchAPI(`/qa/defense/${id}/next`, { method: 'POST', body: JSON.stringify({ skip: !!opts?.skip, end: !!opts?.end }) }, { timeoutMs: AI_TIMEOUT_MS }),
  fetchTTS: (id: string, questionIndex: number): Promise<Blob | null> =>
    fetchTTSAudio(`/qa/defense/${id}/tts/${questionIndex}`),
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
    fetchAPI(`/english/documents/${documentId}/generate${force ? '?force=true' : ''}`, { method: 'POST' }, { timeoutMs: AI_TIMEOUT_MS }),
  // Luyện nói theo chủ đề — trả về QASession (english_speaking); các bước sau
  // (answer/next/report/tts) dùng defenseAPI với id phiên này.
  startSpeaking: (body: { specializationId: string; topicTitle: string; timePerQuestion?: 60 | 90 | 120 }) =>
    fetchAPI('/english/speaking/start', { method: 'POST', body: JSON.stringify(body) }, { timeoutMs: AI_TIMEOUT_MS }),
};

// ── Dashboard API ──────────────────────────────────────────────────────────────
export type ProgressSource = 'analysis' | 'qa' | 'defense' | 'speaking';
export interface ProgressPoint {
  date: string;
  source: ProgressSource;
  score: number;
  title: string;
  refId: string;
  documentId?: string;
}
export interface HistoryResponse { items: ProgressPoint[]; total: number }
export interface DeepInsight {
  overview: string;
  actions: { title: string; detail: string }[];
  roadmap: string;
  createdAt: string;
}
export interface InsightsResponse {
  free: {
    weakSpots: { label: string; occurrences: number; avgScore: number }[];
    recurringSuggestions: string[];
    recommendations: { text: string; targetPage: 'qa' | 'defense' | 'english' | 'analysis' | 'upload' }[];
    sampleSize: number;
  };
  deep: DeepInsight | null;
}

export const dashboardAPI = {
  getStats: () => fetchAPI('/dashboard/stats'),
  getSkills: () => fetchAPI('/dashboard/skills'),
  getActivities: () => fetchAPI('/dashboard/activities'),
  getProgress: (range: '30d' | '90d' | 'all' = 'all'): Promise<ProgressPoint[]> =>
    fetchAPI(`/dashboard/progress?range=${range}`),
  getHistory: (params: { offset?: number; limit?: number; source?: ProgressSource } = {}): Promise<HistoryResponse> => {
    const q = new URLSearchParams();
    if (params.offset) q.set('offset', String(params.offset));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.source) q.set('source', params.source);
    const qs = q.toString();
    return fetchAPI(`/dashboard/history${qs ? `?${qs}` : ''}`);
  },
  getInsights: (): Promise<InsightsResponse> =>
    fetchAPI('/dashboard/insights'),
  // AI chạy lâu hơn request thường → nới timeout riêng cho call này.
  generateDeepInsight: (): Promise<DeepInsight> =>
    fetchAPI('/dashboard/insights/deep', { method: 'POST' }, { timeoutMs: 180_000 }),
};

// ── Admin API ──────────────────────────────────────────────────────────────────
export const adminAPI = {
  getStats: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    fetchAPI(`/admin/stats?period=${period}`),
  getVisits: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    fetchAPI(`/admin/visits?period=${period}`),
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
  grantCredits: (id: string, amount: number, note?: string) =>
    fetchAPI(`/admin/users/${id}/credits`, { method: 'POST', body: JSON.stringify({ amount, note }) }),
  getCreditHistory: (id: string) => fetchAPI(`/admin/users/${id}/credits/history`),
  getDocumentStats: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    fetchAPI(`/admin/documents?period=${period}`),
  getTransactions: (params: {
    page?: number; limit?: number;
    status?: 'all' | 'pending' | 'paid' | 'cancelled' | 'expired';
    sort?: 'newest' | 'oldest';
  } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.sort) q.set('sort', params.sort);
    return fetchAPI(`/admin/transactions?${q}`);
  },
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
