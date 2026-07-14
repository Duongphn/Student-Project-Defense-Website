import { useEffect, useRef, useState } from 'react';
import { CheckCircle, AlertCircle, FileText, Eye, Loader2, Upload, History, RotateCw, Plus } from 'lucide-react';
import { Reveal, useCountUp } from '@/app/lib/motion';
import { PageType } from '@/app/App';
import { sessionAPI, documentAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { SKILLS, SKILL_ORDER, verdictBand, SESSION_TYPES, getModeTheme, type PresentationMode } from '@/app/components/thesiscore/tokens';
import { ScoreRing, Chip, PrimaryButton, TCIcon } from '@/app/components/thesiscore/primitives';
import { EmptyState } from '@/app/components/EmptyState';
import { ErrorState } from '@/app/components/ErrorState';
import { Skeleton } from '@/app/components/Skeleton';
import { notify } from '@/app/lib/notify';
import { validateUploadFile, formatElapsed } from '@/app/lib/uploadValidation';
import { withTransientRetry, isDeadResourceError } from '@/app/lib/loadRetry';

function CountUp({ value, decimals, suffix }: { value: number; decimals?: number; suffix?: string }) {
  const ref = useCountUp(value, { decimals, suffix });
  return <span ref={ref}>0</span>;
}

interface SessionDetailPageProps {
  onNavigate: (page: PageType) => void;
}

interface SessionFile {
  documentId: string;
  name: string;
  type: string;
  status: 'uploaded' | 'analyzing' | 'done' | 'error';
  score: number | null;
  present: number;
  analyzedAt: string | null;
  uploadedAt: string;
  versions: Array<{ documentId: string; name: string; present: number; score: number | null; analyzedAt: string | null }>;
}

interface CombinedFeedback {
  point: string;
  evidence?: string;
}

interface CombinedSection {
  score: number | null;
  skipped?: boolean;
  criteria?: Array<{ name: string; score: number; level?: string; note?: string }>;
  strengths?: Array<CombinedFeedback | string>;
  improvements?: Array<CombinedFeedback | string>;
  suggestions?: Array<CombinedFeedback | string>;
  overallComment?: string;
}

interface CombinedReport {
  present: number;
  report: CombinedSection | null;
  content: CombinedSection | null;
  performance: CombinedSection | null;
  sources: {
    report?: { documentId: string; name: string };
    content?: { documentId: string; name: string };
    performance?: { documentId: string; name: string };
  };
}

const pollStatus = async (
  id: string,
  isCancelled?: () => boolean,
  intervalMs = 2000,
  maxAttempts = 150,
): Promise<'done' | 'error'> => {
  for (let i = 0; i < maxAttempts; i++) {
    if (isCancelled?.()) throw new Error('cancelled');
    try {
      const doc: any = await documentAPI.get(id);
      if (doc?.status === 'done') return 'done';
      if (doc?.status === 'error') return 'error';
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, intervalMs));
    if (isCancelled?.()) throw new Error('cancelled');
  }
  throw new Error('Phân tích quá thời gian chờ. Thử lại sau.');
};

// Session-centric evaluation: the buổi luyện tập aggregates multiple files into an
// overall verdict. Each file can be re-uploaded (edited) to re-score, keeping history.
export function SessionDetailPage({ onNavigate }: SessionDetailPageProps) {
  const { refreshUser } = useAuth();
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null); // documentId currently uploading/analyzing
  // Pha của thao tác đang chạy — tách "đang tải lên" (có % XHR) khỏi "đang phân tích"
  // (chạy nền, chỉ có đồng hồ) để người dùng biết chuyện gì đang diễn ra với file lớn.
  const [busyPhase, setBusyPhase] = useState<'uploading' | 'analyzing' | null>(null);
  const [busyName, setBusyName] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [analysisElapsed, setAnalysisElapsed] = useState(0);
  const [error, setError] = useState('');
  const [historyOpen, setHistoryOpen] = useState<Record<string, boolean>>({});
  const addInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetRef = useRef<string | null>(null);
  // Ids đang được poll resume (tránh poll trùng nhau).
  const pollingRef = useRef<Set<string>>(new Set());
  // Cancel in-flight polling loops once the user leaves the page.
  const mountedRef = useRef(true);

  const sessionId = typeof localStorage !== 'undefined' ? localStorage.getItem('currentSessionId') : null;

  // File đang phân tích ở backend (mở lại session khi job chưa xong) → poll cho tới
  // khi hội tụ thay vì kẹt "Đang phân tích…" cho tới khi refresh tay.
  const watchAnalyzing = async (docId: string) => {
    if (pollingRef.current.has(docId)) return;
    pollingRef.current.add(docId);
    try {
      const final = await pollStatus(docId, () => !mountedRef.current);
      if (!mountedRef.current) return;
      await load();
      if (final === 'done') await refreshUser();
    } catch {
      if (!mountedRef.current) return;
      await load();
    } finally {
      pollingRef.current.delete(docId);
    }
  };

  const load = async () => {
    if (!sessionId) { setLoading(false); return; }
    try {
      // Retry backoff cho lỗi tạm thời (cold start/redeploy/DB chậm) trước khi bỏ cuộc.
      const data = await withTransientRetry(
        () => sessionAPI.get(sessionId),
        { isCancelled: () => !mountedRef.current },
      );
      if (!mountedRef.current) return;
      setSession(data);
      setError('');
      (data.files || []).forEach((f: SessionFile) => {
        if (f.status === 'analyzing') watchAnalyzing(f.documentId);
      });
    } catch (e: any) {
      if (!mountedRef.current) return;
      // Buổi không còn tồn tại → dọn `currentSessionId` cũ và đưa về dashboard thay vì
      // kẹt màn lỗi mỗi lần mở lại đúng buổi đó (self-heal cho localStorage stale).
      if (isDeadResourceError(e)) {
        if (typeof localStorage !== 'undefined') localStorage.removeItem('currentSessionId');
        notify.info('Buổi luyện tập không còn tồn tại. Đã đưa bạn về bảng điều khiển.');
        onNavigate('dashboard');
        return;
      }
      setError(e?.message || 'Không tải được buổi luyện tập');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    return () => { mountedRef.current = false; };
    /* eslint-disable-next-line */
  }, []);

  // Đồng hồ trôi cho lần phân tích đang chạy (cảm nhận tiến trình rõ hơn spinner vô định).
  useEffect(() => {
    if (busyPhase !== 'analyzing') { setAnalysisElapsed(0); return; }
    setAnalysisElapsed(0);
    const t = setInterval(() => setAnalysisElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busyPhase]);

  const analyzeDoc = async (docId: string) => {
    setBusy(docId);
    setBusyPhase('analyzing');
    setBusyName(session?.files?.find((f: SessionFile) => f.documentId === docId)?.name || '');
    try {
      await documentAPI.analyze(docId, {});
      const final = await pollStatus(docId, () => !mountedRef.current);
      if (final === 'error') throw new Error('Phân tích thất bại');
      await load();
      await refreshUser(); // phân tích chạy nền nên 202 không có creditsRemaining → đồng bộ số dư khi xong
      notify.success('Phân tích hoàn tất');
    } catch (e: any) {
      if (!mountedRef.current) return; // navigated away mid-analysis — skip toast/setState
      setError(e?.message || 'Phân tích thất bại');
      notify.error(e, 'Phân tích thất bại');
    } finally {
      setBusy(null);
      setBusyPhase(null);
    }
  };

  // Upload a brand-new file into the session (a new slot), then analyze it.
  const onAddFile = async (file: File) => {
    if (!sessionId) return;
    const invalid = validateUploadFile(file);
    if (invalid) { notify.error(null, invalid); return; }
    setBusy('__add__');
    setBusyPhase('uploading');
    setBusyName(file.name);
    setUploadProgress(0);
    try {
      const up = await documentAPI.upload(file, { sessionId, onProgress: (p) => setUploadProgress(p) });
      setBusy(up._id);
      setBusyPhase('analyzing');
      await load(); // hiện file mới trong danh sách ngay khi tải lên xong, không đợi phân tích
      await documentAPI.analyze(up._id, {});
      const final = await pollStatus(up._id, () => !mountedRef.current);
      if (final === 'error') throw new Error('Phân tích thất bại');
      await load();
      await refreshUser();
      notify.success('Đã thêm và phân tích tài liệu');
    } catch (e: any) {
      if (!mountedRef.current) return; // navigated away — skip toast/setState
      setError(e?.message || 'Tải lên / phân tích thất bại');
      notify.error(e, 'Tải lên / phân tích thất bại');
    } finally {
      setBusy(null);
      setBusyPhase(null);
    }
  };

  // Re-upload an EDITED version of an existing file → new version, re-scored, old kept as history.
  const onReplaceFile = async (file: File, targetDocId: string) => {
    if (!sessionId) return;
    const invalid = validateUploadFile(file);
    if (invalid) { notify.error(null, invalid); return; }
    setBusy(targetDocId);
    setBusyPhase('uploading');
    setBusyName(file.name);
    setUploadProgress(0);
    try {
      const up = await documentAPI.upload(file, { sessionId, replacesDocumentId: targetDocId, onProgress: (p) => setUploadProgress(p) });
      setBusy(up._id);
      setBusyPhase('analyzing');
      await load(); // hiện bản mới trong danh sách ngay khi tải lên xong, không đợi phân tích
      await documentAPI.analyze(up._id, {});
      const final = await pollStatus(up._id, () => !mountedRef.current);
      if (final === 'error') throw new Error('Phân tích thất bại');
      await load();
      await refreshUser();
      notify.success('Đã thay thế và phân tích tài liệu');
    } catch (e: any) {
      if (!mountedRef.current) return; // navigated away — skip toast/setState
      setError(e?.message || 'Tải lại / phân tích thất bại');
      notify.error(e, 'Tải lại / phân tích thất bại');
    } finally {
      setBusy(null);
      setBusyPhase(null);
    }
  };

  if (loading) {
    return (
      <div style={{ maxWidth: 1040, margin: '0 auto', padding: '32px 24px 80px' }}>
        <Skeleton height={18} borderRadius={6} style={{ width: 140, marginBottom: 24 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 24 }}>
          <Skeleton height={48} borderRadius={14} style={{ width: 48, flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <Skeleton height={22} borderRadius={6} style={{ width: '35%', marginBottom: 8 }} />
            <Skeleton height={13} borderRadius={6} style={{ width: '20%' }} />
          </div>
        </div>
        <Skeleton height={150} borderRadius={20} style={{ marginBottom: 26 }} />
        <Skeleton height={18} borderRadius={6} style={{ width: 160, marginBottom: 14 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Skeleton height={90} borderRadius={16} />
          <Skeleton height={90} borderRadius={16} />
        </div>
      </div>
    );
  }

  // Có sessionId nhưng tải thất bại (mạng lỗi, session không tồn tại/không thuộc user...)
  // → lỗi fetch thật sự, cho phép thử lại thay vì chỉ có lối thoát "tạo buổi mới".
  if (sessionId && !session && error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }

  // Chưa có session nào được chọn (vào thẳng trang mà không qua dashboard/create).
  if (!sessionId || !session) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <EmptyState
          icon={<FileText className="w-7 h-7" />}
          title="Chưa chọn buổi luyện tập"
          description="Hãy tạo một buổi luyện tập mới hoặc chọn từ dashboard."
          actionLabel="Tạo buổi luyện tập"
          onAction={() => onNavigate('create')}
          gradient="from-blue-500 to-purple-600"
        />
      </div>
    );
  }

  const mode = (session.type || 'thesis_defense') as PresentationMode;
  const theme = getModeTheme(mode);
  const type = SESSION_TYPES[mode] || SESSION_TYPES.thesis_defense;
  const files: SessionFile[] = session.files || [];
  const firstAnalyzed = files.find((f) => f.present > 0);

  const goPractice = () => {
    if (firstAnalyzed) localStorage.setItem('qaPreselectDocumentId', firstAnalyzed.documentId);
    onNavigate('qa');
  };

  // Bảo vệ thử (trả lời bằng giọng) — cùng buổi, chọn sẵn đúng tài liệu như Luyện phản biện.
  const goDefense = () => {
    if (firstAnalyzed) localStorage.setItem('defensePreselectDocumentId', firstAnalyzed.documentId);
    onNavigate('defense');
  };

  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', padding: '32px 24px 80px' }}>
      <input ref={addInputRef} type="file" hidden accept=".pdf,.ppt,.pptx,.mp4,.avi,.mov,.txt,.doc,.docx"
        onChange={(e) => { if (e.target.files?.[0]) onAddFile(e.target.files[0]); if (addInputRef.current) addInputRef.current.value = ''; }} />
      <input ref={replaceInputRef} type="file" hidden accept=".pdf,.ppt,.pptx,.mp4,.avi,.mov,.txt,.doc,.docx"
        onChange={(e) => { const t = replaceTargetRef.current; if (e.target.files?.[0] && t) onReplaceFile(e.target.files[0], t); if (replaceInputRef.current) replaceInputRef.current.value = ''; }} />

      <button onClick={() => onNavigate('dashboard')} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: 0, color: 'var(--tc-text-3)', fontSize: 13, cursor: 'pointer', marginBottom: 14, padding: 0, fontFamily: 'inherit' }}>
        <TCIcon name="chevleft" size={15} />Về bảng điều khiển
      </button>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 20, marginBottom: 24, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flex: 1, minWidth: 0 }}>
          <div style={{ width: 48, height: 48, borderRadius: 14, background: theme.gradient, display: 'grid', placeItems: 'center', color: '#fff', flexShrink: 0 }}>
            <TCIcon name={type.icon} size={22} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>{session.title}</h1>
              <Chip bg={theme.chipBg} fg={theme.chipFg} icon={type.icon}>{type.name}</Chip>
            </div>
            <p style={{ fontSize: 13, color: 'var(--tc-text-4)', margin: 0 }}>{session.fileCount} tài liệu · {session.analyzedCount} đã chấm</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <PrimaryButton onClick={goPractice} gradient="linear-gradient(135deg,#7C3AED,#DB2777)" glow="0 10px 22px -8px rgba(124,58,237,.4)" icon="message">
            Luyện phản biện
          </PrimaryButton>
          <PrimaryButton onClick={goDefense} gradient="linear-gradient(135deg,#2563EB,#7C3AED)" glow="0 10px 22px -8px rgba(37,99,235,.4)" icon="mic">
            Thực hành Q&A
          </PrimaryButton>
        </div>
      </div>

      {/* Overall banner */}
      <Reveal as="section" preset="fadeUp" deps={[session]} style={{ borderRadius: 20, padding: 28, background: 'var(--tc-gradient-hero)', color: '#fff', position: 'relative', overflow: 'hidden', boxShadow: 'var(--tc-shadow-blue)', marginBottom: 26 }}>
        <div style={{ position: 'absolute', right: -90, bottom: -110, width: 260, height: 260, background: 'rgba(255,255,255,.06)', borderRadius: '50%' }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 26, flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'center', flexShrink: 0 }}>
            <div style={{ fontSize: 52, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1 }}><CountUp value={session.overall} decimals={1} /></div>
            <div style={{ fontSize: 13, color: 'rgba(219,234,254,.9)', marginTop: 4, fontWeight: 600 }}>Đánh giá chung /10</div>
          </div>
          <div style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,.18)' }} />
          <div style={{ flex: 1, minWidth: 260 }}>
            <h3 style={{ fontSize: 17, fontWeight: 800, margin: '0 0 10px' }}>Mức {session.verdict}</h3>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 999, background: 'rgba(255,255,255,.14)' }}>
                <TCIcon name="presentation" size={14} /><span style={{ fontSize: 13, fontWeight: 600 }}>Thuyết trình</span><strong style={{ fontSize: 14, fontWeight: 800 }}><CountUp value={session.present} decimals={1} /></strong>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 999, background: 'rgba(255,255,255,.14)' }}>
                <TCIcon name="message" size={14} /><span style={{ fontSize: 13, fontWeight: 600 }}>Phản biện</span>
                <strong style={{ fontSize: 14, fontWeight: 800 }}>{session.hasQAPractice ? <CountUp value={session.rebuttal} decimals={1} /> : '0 · chưa luyện'}</strong>
              </div>
            </div>
          </div>
        </div>
      </Reveal>

      {session.combined && (
        <CombinedReportCard combined={session.combined as CombinedReport} />
      )}

      {error && (
        <p style={{ margin: '0 0 16px', fontSize: 13, color: '#DC2626', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '10px 12px' }}>{error}</p>
      )}

      {/* Files */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 12 }}>
        <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>Tài liệu trong buổi</h2>
        <button onClick={() => addInputRef.current?.click()} disabled={Boolean(busy)} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 14px', minHeight: 44, fontSize: 13, fontWeight: 700, color: theme.accent, background: theme.soft, border: 0, borderRadius: 10, cursor: busy ? 'default' : 'pointer', fontFamily: 'inherit', opacity: busy ? 0.6 : 1 }}>
          {busy === '__add__' ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}Thêm tài liệu
        </button>
      </div>

      {/* Banner tiến trình: tải lên (có % XHR) → phân tích (đồng hồ trôi). */}
      {busyPhase && (
        <div role="status" aria-live="polite" style={{ marginBottom: 14, padding: '12px 16px', borderRadius: 12, background: theme.soft, border: '1px solid var(--tc-border-soft)' }}>
          {busyPhase === 'uploading' ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 13, fontWeight: 700, color: theme.accent, minWidth: 0 }}>
                <Upload size={14} style={{ flexShrink: 0 }} aria-hidden="true" />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Đang tải lên “{busyName}”</span>
                <span style={{ marginLeft: 'auto', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{uploadProgress >= 100 ? 'Đang xử lý…' : `${uploadProgress}%`}</span>
              </div>
              <div style={{ height: 6, width: '100%', background: '#fff', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${uploadProgress}%`, background: theme.accent, borderRadius: 999, transition: 'width .2s var(--tc-ease-out)' }} />
              </div>
              <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--tc-text-3)' }}>File lớn (video) có thể mất vài phút — vui lòng giữ nguyên trang.</p>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: theme.accent, minWidth: 0 }}>
                <Loader2 size={14} className="animate-spin" style={{ flexShrink: 0 }} aria-hidden="true" />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Đang phân tích “{busyName}”</span>
                <span style={{ marginLeft: 'auto', flexShrink: 0, fontVariantNumeric: 'tabular-nums', color: 'var(--tc-text-3)' }}>{formatElapsed(analysisElapsed)}</span>
              </div>
              <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--tc-text-3)' }}>AI đang chấm điểm — video dài có thể mất vài phút. Bạn có thể rời trang, kết quả sẽ được lưu.</p>
            </>
          )}
        </div>
      )}

      {files.length === 0 ? (
        <EmptyState
          compact
          icon={<Upload className="w-6 h-6" />}
          title="Chưa có tài liệu"
          description="Thêm slide, báo cáo hoặc video để AI chấm điểm buổi luyện tập này."
          actionLabel="Thêm tài liệu"
          onAction={() => addInputRef.current?.click()}
          gradient="from-blue-500 to-purple-600"
        />
      ) : (
        <Reveal preset="stagger" childSelector="> *" deps={[session]} as="div" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {files.map((f) => {
            const isBusy = busy === f.documentId;
            const open = historyOpen[f.documentId];
            const priorVersions = f.versions.slice(1); // exclude current
            return (
              <div key={f.documentId} style={{ background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 16, boxShadow: 'var(--tc-shadow-card)', padding: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                  <div style={{ flexShrink: 0 }}>
                    {f.present > 0
                      ? <ScoreRing value={f.present} max={10} size={56} ring1={SKILLS.present.ring1} ring2={SKILLS.present.ring2} id={`sf-${f.documentId}`} />
                      : <div style={{ width: 56, height: 56, borderRadius: 14, background: theme.soft, color: theme.accent, display: 'grid', placeItems: 'center' }}><FileText size={22} /></div>}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--tc-text-1)', margin: '0 0 3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</p>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                      {f.status === 'done' ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#16A34A', fontWeight: 600 }}><CheckCircle size={13} />Thuyết trình {f.present}/10{typeof f.score === 'number' ? ` · ${f.score}/100` : ''}</span>
                      ) : isBusy && busyPhase === 'uploading' ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: theme.accent, fontWeight: 600 }}><Loader2 size={13} className="animate-spin" />Đang tải lên… {uploadProgress}%</span>
                      ) : f.status === 'analyzing' || isBusy ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: theme.accent, fontWeight: 600 }}><Loader2 size={13} className="animate-spin" />Đang phân tích…{isBusy ? ` ${formatElapsed(analysisElapsed)}` : ''}</span>
                      ) : f.status === 'error' ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#DC2626', fontWeight: 600 }}><AlertCircle size={13} />Lỗi phân tích</span>
                      ) : (
                        <span style={{ color: 'var(--tc-text-4)', fontWeight: 600 }}>{f.type?.toUpperCase?.()} · chưa phân tích</span>
                      )}
                      {priorVersions.length > 0 && (
                        <button onClick={() => setHistoryOpen((p) => ({ ...p, [f.documentId]: !open }))} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--tc-text-4)', background: 'transparent', border: 0, cursor: 'pointer', fontSize: 12, fontWeight: 600, fontFamily: 'inherit' }}>
                          <History size={12} />{priorVersions.length} bản trước
                        </button>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
                    {(f.status === 'uploaded' || f.status === 'error') && !isBusy && (
                      <button onClick={() => analyzeDoc(f.documentId)} disabled={Boolean(busy)} className="tc-focus" style={btnPrimary(theme.gradient, Boolean(busy))}>Phân tích</button>
                    )}
                    {f.status === 'done' && (
                      <button onClick={() => { localStorage.setItem('analysisDocumentId', f.documentId); onNavigate('analysis'); }} className="tc-focus" style={btnSoft(theme)}>
                        <Eye size={13} aria-hidden="true" />Chi tiết
                      </button>
                    )}
                    <button onClick={() => { replaceTargetRef.current = f.documentId; replaceInputRef.current?.click(); }} disabled={Boolean(busy)} className="tc-focus" style={btnGhost(Boolean(busy))} title="Tải lại bản đã sửa để chấm lại">
                      <RotateCw size={13} aria-hidden="true" />Tải lại bản sửa
                    </button>
                  </div>
                </div>

                {open && priorVersions.length > 0 && (
                  <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--tc-border-soft)' }}>
                    <p style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--tc-text-4)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 10px' }}>Lịch sử điểm các bản trước</p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {priorVersions.map((v, vi) => (
                        <div key={v.documentId} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: 'var(--tc-text-3)' }}>
                          <span style={{ width: 20, height: 20, borderRadius: 6, background: '#F3F4F6', color: 'var(--tc-text-4)', display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>v{priorVersions.length - vi}</span>
                          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.name}</span>
                          <strong style={{ color: 'var(--tc-text-2)' }}>{v.present > 0 ? `${v.present}/10` : 'Chưa chấm'}</strong>
                          {v.analyzedAt && <span style={{ color: 'var(--tc-text-4)' }}>{new Date(v.analyzedAt).toLocaleDateString('vi-VN')}</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </Reveal>
      )}

      {/* Skill legend */}
      <Reveal preset="fadeUp" deps={[session]} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 22 }}>
        {SKILL_ORDER.map((id) => {
          const sk = SKILLS[id];
          return (
            <div key={id} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 13px', borderRadius: 999, background: sk.soft, color: sk.chipFg, fontSize: 12.5, fontWeight: 600 }}>
              <TCIcon name={sk.icon} size={13} />Kỹ năng {sk.name}: {id === 'present' ? session.present : (session.hasQAPractice ? session.rebuttal : 0)}/10
            </div>
          );
        })}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 13px', borderRadius: 999, background: '#F3F4F6', color: 'var(--tc-text-3)', fontSize: 12.5, fontWeight: 600 }}>
          {verdictBand(session.overall)}
        </div>
      </Reveal>
    </div>
  );
}

const btnPrimary = (gradient: string, disabled: boolean): React.CSSProperties => ({
  padding: '8px 14px', minHeight: 44, fontSize: 12.5, fontWeight: 700, color: '#fff', background: gradient, border: 0, borderRadius: 9, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1, fontFamily: 'inherit',
});
const btnSoft = (theme: { accent: string; soft: string }): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 14px', fontSize: 12.5, fontWeight: 700, color: theme.accent, background: theme.soft, border: 0, borderRadius: 9, cursor: 'pointer', fontFamily: 'inherit',
});
const btnGhost = (disabled: boolean): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 14px', fontSize: 12.5, fontWeight: 700, color: 'var(--tc-text-2)', background: '#fff', border: '1px solid var(--tc-border-strong)', borderRadius: 9, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1, fontFamily: 'inherit',
});

function ptext(p: CombinedFeedback | string): string {
  return typeof p === 'string' ? p : p.point;
}

function CombinedSectionBlock({
  title,
  source,
  section,
  emptyHint,
}: {
  title: string;
  source?: { name: string };
  section: CombinedSection | null;
  emptyHint: string;
}) {
  const available = section && typeof section.score === 'number' && !section.skipped;
  return (
    <div style={{ background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 14, padding: 16, flex: 1, minWidth: 240 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
        <strong style={{ fontSize: 14, fontWeight: 800 }}>{title}</strong>
        {available
          ? <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--tc-text-1)' }}>{section!.score}/100</span>
          : <span style={{ fontSize: 12, color: 'var(--tc-text-4)', fontWeight: 600 }}>—</span>}
      </div>
      {available ? (
        <>
          <p style={{ fontSize: 11.5, color: 'var(--tc-text-4)', margin: '0 0 10px' }}>
            {source ? `Lấy từ: ${source.name}` : ''}
          </p>
          {(section!.strengths || []).slice(0, 2).map((s, i) => (
            <p key={`s${i}`} style={{ fontSize: 12.5, color: '#16A34A', margin: '0 0 4px' }}>＋ {ptext(s)}</p>
          ))}
          {(section!.improvements || section!.suggestions || []).slice(0, 2).map((s, i) => (
            <p key={`i${i}`} style={{ fontSize: 12.5, color: 'var(--tc-text-3)', margin: '0 0 4px' }}>→ {ptext(s)}</p>
          ))}
        </>
      ) : (
        <p style={{ fontSize: 12.5, color: 'var(--tc-text-4)', margin: 0 }}>{emptyHint}</p>
      )}
    </div>
  );
}

function CombinedReportCard({ combined }: { combined: CombinedReport }) {
  return (
    <section style={{ borderRadius: 18, padding: 20, background: '#fff', border: '1px solid var(--tc-border-soft)', boxShadow: 'var(--tc-shadow-card)', marginBottom: 26 }}>
      <h2 style={{ fontSize: 17, fontWeight: 800, margin: '0 0 4px' }}>Báo cáo tổng hợp buổi</h2>
      <p style={{ fontSize: 12.5, color: 'var(--tc-text-4)', margin: '0 0 14px' }}>
        Ghép nội dung từ tài liệu và phần trình bày từ video trong buổi này.
      </p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <CombinedSectionBlock title="Báo cáo" source={combined.sources.report} section={combined.report} emptyHint="Chưa có tài liệu để chấm." />
        <CombinedSectionBlock title="Nội dung" source={combined.sources.content} section={combined.content} emptyHint="Chưa có tài liệu để chấm nội dung." />
        <CombinedSectionBlock title="Trình bày" source={combined.sources.performance} section={combined.performance} emptyHint="Chưa có video để chấm phần trình bày." />
      </div>
    </section>
  );
}

export default SessionDetailPage;
