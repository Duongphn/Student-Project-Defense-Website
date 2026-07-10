import { useState, useRef, useEffect } from 'react';
import { ChevronLeft, Check, CheckCircle, AlertCircle, FileText, Eye, X, Loader2 } from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { userAPI, documentAPI, sessionAPI } from '@/services/api';
import { SubjectSelector, SubjectSelection } from '@/app/components/SubjectSelector';
import { FeedbackLanguageToggle, FeedbackLanguage } from '@/app/components/FeedbackLanguageToggle';
import {
  SESSION_TYPES, getModeTheme, SKILLS, SKILL_ORDER, type PresentationMode, type ModeTheme,
} from '@/app/components/thesiscore/tokens';
import { PrimaryButton, TCIcon } from '@/app/components/thesiscore/primitives';
import { notify } from '@/app/lib/notify';
import { fluid, fz, sp, usePhone } from '@/app/lib/responsive';
import { validateUploadFile, formatElapsed } from '@/app/lib/uploadValidation';

interface CreateProjectPageProps {
  onNavigate: (page: PageType) => void;
}

const STEPS = ['Loại buổi', 'Thông tin', 'Tài liệu'];
const TYPE_IDS: PresentationMode[] = ['thesis_defense', 'class_presentation'];

// 3-step wizard: pick session type → adaptive info → upload. Mirrors prototype/CreateProject.jsx.
export function CreateProjectPage({ onNavigate }: CreateProjectPageProps) {
  const { user, refreshUser } = useAuth();
  const phone = usePhone();
  const coerceMode = (m?: string | null): PresentationMode | null =>
    m === 'class_presentation' ? 'class_presentation' : m === 'thesis_defense' ? 'thesis_defense' : null;
  const preset = typeof localStorage !== 'undefined' ? localStorage.getItem('createSessionType') : null;
  const [step, setStep] = useState(0);
  const [typeId, setTypeId] = useState<PresentationMode | null>(coerceMode(preset) || coerceMode(user?.presentationMode));
  const [topic, setTopic] = useState(user?.presentationTopic || user?.projectTitle || '');
  const [major, setMajor] = useState(user?.major || '');
  const [saving, setSaving] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const theme = getModeTheme(typeId || 'thesis_defense');

  const persistType = async (id: PresentationMode) => {
    try { await userAPI.updateProfile({ presentationMode: id }); await refreshUser?.(); } catch { /* non-blocking */ }
  };

  const goInfo = async () => {
    if (!typeId) return;
    setSaving(true);
    await persistType(typeId);
    setSaving(false);
    setStep(1);
  };

  // Create the practice session (buổi luyện tập) once info is confirmed, then go to upload.
  // Lưu hồ sơ là best-effort; nhưng tạo session là bước then chốt — nếu lỗi thì
  // báo người dùng và KHÔNG sang bước 3 (để retry), tránh upload file vào hư vô.
  const goUpload = async () => {
    if (!typeId) return;
    setSaving(true);
    try {
      try {
        await userAPI.updateProfile({ presentationTopic: topic, projectTitle: topic, ...(major.trim() ? { major: major.trim() } : {}) });
        await refreshUser?.();
      } catch { /* lưu hồ sơ không chặn luồng */ }
      if (!sessionId) {
        const created = await sessionAPI.create(typeId, topic || (typeId === 'thesis_defense' ? 'Buổi bảo vệ đồ án' : 'Buổi thuyết trình'));
        setSessionId(created._id);
      }
      setStep(2);
    } catch (e) {
      notify.error(e, 'Không thể tạo buổi luyện tập. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', padding: `${fluid(24, 36)} ${sp.gutter} ${sp.sectionY}` }}>
      <div style={{ marginBottom: 28 }}>
        <button onClick={() => onNavigate('dashboard')} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: 0, color: 'var(--tc-text-3)', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', marginBottom: 14, padding: 0 }}>
          <ChevronLeft size={15} />Huỷ
        </button>
        <h1 style={{ fontSize: fz.h1, fontWeight: 800, margin: '0 0 18px', letterSpacing: '-0.02em' }}>Tạo buổi luyện tập mới</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
          {STEPS.map((s, i) => (
            <div key={s} style={{ display: 'flex', alignItems: 'center', flex: i < STEPS.length - 1 ? 1 : 'unset', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <div style={{ width: 30, height: 30, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700, background: i <= step ? theme.gradient : '#F3F4F6', color: i <= step ? '#fff' : 'var(--tc-text-4)', transition: 'all .3s var(--tc-ease-out)' }}>
                  {i < step ? <Check size={15} /> : i + 1}
                </div>
                {/* Hide labels on phones to keep the stepper from overflowing; the active step stays obvious by color. */}
                {(!phone || i === step) && (
                  <span style={{ fontSize: 13.5, fontWeight: i === step ? 700 : 500, color: i <= step ? 'var(--tc-text-1)' : 'var(--tc-text-4)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s}</span>
                )}
              </div>
              {i < STEPS.length - 1 && <div style={{ flex: 1, minWidth: 12, height: 2, margin: `0 ${phone ? 8 : 14}px`, background: i < step ? theme.accent : '#E5E7EB', transition: 'background .3s' }} />}
            </div>
          ))}
        </div>
      </div>

      {step === 0 && (
        <StepType selected={typeId} onSelect={setTypeId} onNext={goInfo} saving={saving} />
      )}
      {step === 1 && typeId && (
        <StepDetails typeId={typeId} theme={theme} topic={topic} setTopic={setTopic} major={major} setMajor={setMajor} onBack={() => setStep(0)} onNext={goUpload} saving={saving} />
      )}
      {step === 2 && typeId && (
        <StepUpload theme={theme} sessionId={sessionId} onBack={() => setStep(1)} onNavigate={onNavigate} />
      )}
    </div>
  );
}

function StepType({ selected, onSelect, onNext, saving }: { selected: PresentationMode | null; onSelect: (id: PresentationMode) => void; onNext: () => void; saving: boolean }) {
  return (
    <div>
      <p style={{ fontSize: 15, color: 'var(--tc-text-2)', margin: '0 0 18px' }}>Bạn đang chuẩn bị cho loại buổi nào? App sẽ điều chỉnh tiêu chí chấm và câu hỏi Q&A cho phù hợp.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 16, marginBottom: 26 }}>
        {TYPE_IDS.map((tid) => {
          const t = SESSION_TYPES[tid];
          const th = getModeTheme(tid);
          const active = selected === tid;
          return (
            <div
              key={tid}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={`Loại đề tài: ${t.name}`}
              className="tc-focus"
              onClick={() => onSelect(tid)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(tid); }
              }}
              style={{ cursor: 'pointer', borderRadius: 18, padding: 22, border: `2px solid ${active ? th.accent : 'var(--tc-border-soft)'}`, background: active ? th.soft : '#fff', boxShadow: active ? `0 16px 32px -14px ${th.glow}` : 'var(--tc-shadow-card)', transition: 'all .2s var(--tc-ease-out)', position: 'relative' }}
            >
              {active && (
                <div style={{ position: 'absolute', top: 16, right: 16, width: 22, height: 22, borderRadius: '50%', background: th.accent, display: 'grid', placeItems: 'center', color: '#fff' }}>
                  <Check size={13} strokeWidth={3} aria-hidden="true" />
                </div>
              )}
              <div style={{ width: 48, height: 48, borderRadius: 14, background: th.gradient, display: 'grid', placeItems: 'center', color: '#fff', marginBottom: 14 }}>
                <TCIcon name={t.icon} size={24} />
              </div>
              <h3 style={{ fontSize: 17, fontWeight: 800, margin: '0 0 6px' }}>{t.name}</h3>
              <p style={{ fontSize: 12.5, color: 'var(--tc-text-3)', lineHeight: 1.5, margin: 0 }}>{t.blurb}</p>
            </div>
          );
        })}
      </div>
      {selected && <SelectedTypePreview typeId={selected} />}
      <div style={{ marginTop: 24 }}>
        <PrimaryButton onClick={onNext} disabled={!selected || saving} gradient={selected ? getModeTheme(selected).gradient : undefined}>
          {saving ? 'Đang lưu…' : 'Tiếp tục'}
        </PrimaryButton>
      </div>
    </div>
  );
}

function SelectedTypePreview({ typeId }: { typeId: PresentationMode }) {
  const type = SESSION_TYPES[typeId];
  const theme = getModeTheme(typeId);
  return (
    <div style={{ padding: 18, borderRadius: 14, background: theme.soft, border: `1px solid ${theme.chipBg}` }}>
      <p style={{ margin: '0 0 12px', fontSize: 12, fontWeight: 700, color: theme.chipFg, textTransform: 'uppercase', letterSpacing: '0.06em' }}>AI sẽ chấm 2 kỹ năng cho buổi này</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 10 }}>
        {SKILL_ORDER.map((id) => {
          const sk = SKILLS[id];
          return (
            <div key={id} style={{ display: 'flex', gap: 11, padding: '12px 14px', background: '#fff', borderRadius: 12, border: `1px solid ${theme.chipBg}` }}>
              <div style={{ width: 34, height: 34, borderRadius: 9, background: sk.soft, color: sk.accent, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                <TCIcon name={sk.icon} size={17} />
              </div>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: '0 0 2px', fontSize: 13.5, fontWeight: 700, color: 'var(--tc-text-1)' }}>{sk.name}</p>
                <p style={{ margin: 0, fontSize: 11.5, color: 'var(--tc-text-4)', lineHeight: 1.4 }}>{sk.criteria.length} tiêu chí · {id === 'rebuttal' ? type.qaPersona : 'slide & giọng nói'}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const fieldStyle: React.CSSProperties = { width: '100%', padding: '12px 14px', border: '1px solid var(--tc-border-strong)', borderRadius: 10, background: '#fff', fontSize: 14, fontFamily: 'inherit', color: 'var(--tc-text-1)', outline: 'none' };
const backBtn: React.CSSProperties = { padding: '13px 24px', background: '#fff', color: 'var(--tc-text-2)', fontWeight: 600, fontSize: 14, border: '1px solid var(--tc-border-strong)', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit' };

function StepDetails({ typeId, theme, topic, setTopic, major, setMajor, onBack, onNext, saving }: { typeId: PresentationMode; theme: ModeTheme; topic: string; setTopic: (v: string) => void; major: string; setMajor: (v: string) => void; onBack: () => void; onNext: () => void; saving: boolean }) {
  const type = SESSION_TYPES[typeId];
  const isDefense = typeId === 'thesis_defense';
  const phone = usePhone();
  // On phones every field stacks (1 column); otherwise fields share rows on wider screens.
  const cols = phone ? '1fr' : '1fr 1fr';
  const fullSpan = phone ? 'span 1' : 'span 2';
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
        <div style={{ width: 38, height: 38, flexShrink: 0, borderRadius: 11, background: theme.gradient, display: 'grid', placeItems: 'center', color: '#fff' }}>
          <TCIcon name={type.icon} size={19} />
        </div>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0 }}>Thông tin buổi {type.short.toLowerCase()}</h2>
          <p style={{ fontSize: 12.5, color: theme.accent, fontWeight: 600, margin: '2px 0 0' }}>{type.name}</p>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 16, marginBottom: 26 }}>
        <div style={{ gridColumn: fullSpan }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--tc-text-2)', marginBottom: 7 }}>{isDefense ? 'Tên đề tài' : 'Tên bài thuyết trình'}</label>
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={isDefense ? 'VD: Ứng dụng AI trong phân tích tài chính' : 'VD: Marketing số cho thương hiệu Việt'} style={fieldStyle} />
        </div>
        <div style={{ gridColumn: fullSpan }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--tc-text-2)', marginBottom: 7 }}>{isDefense ? 'Ngành / chuyên ngành' : 'Môn học'}</label>
          <input value={major} onChange={(e) => setMajor(e.target.value)} placeholder={isDefense ? 'VD: Công nghệ thông tin' : 'VD: Marketing căn bản'} style={fieldStyle} />
        </div>
      </div>
      <div style={{ display: 'flex', gap: 12 }}>
        <button onClick={onBack} style={backBtn}>Quay lại</button>
        <PrimaryButton onClick={onNext} disabled={saving} gradient={theme.gradient}>{saving ? 'Đang lưu…' : 'Tiếp tục'}</PrimaryButton>
      </div>
    </div>
  );
}

interface WizardFile {
  id: string;
  name: string;
  type: 'ppt' | 'pdf' | 'video' | 'outline';
  size: string;
  status: 'uploaded' | 'analyzing' | 'done' | 'error';
  score?: number;
}

// Step 3: upload + analyze documents inline (no page jump). Files are attached to the
// practice session (sessionId). Mirrors UploadPage logic (upload → analyze → poll).
function StepUpload({ theme, sessionId, onBack, onNavigate }: { theme: ModeTheme; sessionId: string | null; onBack: () => void; onNavigate: (page: PageType) => void }) {
  const { refreshUser } = useAuth();
  const [files, setFiles] = useState<WizardFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [activeAnalysisId, setActiveAnalysisId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [removingIds, setRemovingIds] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState<SubjectSelection>({});
  const [feedbackLanguage, setFeedbackLanguage] = useState<FeedbackLanguage>('vi');
  const inputRef = useRef<HTMLInputElement>(null);
  // Lets the analysis polling loop bail out once the user navigates away, instead
  // of running its full ~5-minute setTimeout chain in the background after unmount.
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);

  // Đồng hồ trôi cho lần phân tích đang chạy (cảm nhận tiến trình rõ hơn spinner vô định).
  const [analysisElapsed, setAnalysisElapsed] = useState(0);
  useEffect(() => {
    if (!activeAnalysisId) { setAnalysisElapsed(0); return; }
    setAnalysisElapsed(0);
    const t = setInterval(() => setAnalysisElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [activeAnalysisId]);

  const processUpload = async (file: File) => {
    if (uploading) { notify.error(null, 'Đang tải lên một file khác, vui lòng đợi.'); return; }
    const invalid = validateUploadFile(file);
    if (invalid) { notify.error(null, invalid); return; }
    setUploading(true);
    setUploadProgress(0);
    try {
      const up = await documentAPI.upload(file, { ...(sessionId ? { sessionId } : {}), onProgress: (p) => setUploadProgress(p) });
      setFiles((prev) => [{ id: up._id, name: up.name, type: up.type, size: up.fileSize, status: up.status || 'uploaded' }, ...prev]);
      notify.success('Tải lên thành công');
    } catch (error) {
      notify.error(error, 'Tải lên thất bại. Vui lòng thử lại.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const pollStatus = async (id: string, intervalMs = 2000, maxAttempts = 150): Promise<'done' | 'error'> => {
    for (let i = 0; i < maxAttempts; i++) {
      if (!mountedRef.current) throw new Error('unmounted');
      try {
        const doc: any = await documentAPI.get(id);
        if (doc?.status === 'done') return 'done';
        if (doc?.status === 'error') return 'error';
      } catch { /* retry */ }
      await new Promise((r) => setTimeout(r, intervalMs));
      if (!mountedRef.current) throw new Error('unmounted');
    }
    throw new Error('Phân tích quá thời gian chờ. Thử lại sau.');
  };

  const analyze = async (id: string) => {
    if (activeAnalysisId) return;
    const target = files.find((f) => f.id === id);
    setActiveAnalysisId(id);
    setErrors((prev) => { const n = { ...prev }; delete n[id]; return n; });
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'analyzing' } : f)));
    try {
      await documentAPI.analyze(id, subject, feedbackLanguage);
      const final = await pollStatus(id);
      if (final === 'error') throw new Error('Server báo lỗi trong quá trình phân tích');
      localStorage.setItem('analysisDocumentId', id);
      const fresh: any = await documentAPI.get(id);
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: fresh.status, score: fresh.score } : f)));
      await refreshUser?.(); // phân tích chạy nền nên 202 không có creditsRemaining → đồng bộ số dư khi xong
      notify.success('Phân tích hoàn tất');
    } catch (e) {
      if (!mountedRef.current) return; // navigated away mid-analysis — skip toast/setState
      const fallback = target?.type === 'video'
        ? 'Không thể hoàn tất phân tích video/audio. Thử video ngắn, rõ tiếng hơn.'
        : 'Không thể hoàn tất phân tích. Vui lòng thử lại.';
      setErrors((prev) => ({ ...prev, [id]: e instanceof Error ? e.message || fallback : fallback }));
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'error' } : f)));
      notify.error(e, fallback);
    } finally {
      setActiveAnalysisId(null);
    }
  };

  const removeFile = async (id: string) => {
    if (removingIds.has(id)) return; // chống double-submit khi bấm xóa liên tiếp
    setRemovingIds((prev) => new Set(prev).add(id));
    try {
      await documentAPI.delete(id);
      setFiles((prev) => prev.filter((f) => f.id !== id));
      notify.success('Đã xóa tài liệu');
    } catch (error) {
      notify.error(error, 'Không thể xóa tài liệu. Vui lòng thử lại.');
    } finally {
      setRemovingIds((prev) => { const n = new Set(prev); n.delete(id); return n; });
    }
  };

  const hasAnalyzed = files.some((f) => f.status === 'done');

  return (
    <div>
      <h2 style={{ fontSize: fz.h3, fontWeight: 800, margin: '0 0 6px' }}>Tải tài liệu & phân tích</h2>
      <p style={{ fontSize: 13.5, color: 'var(--tc-text-3)', margin: '0 0 18px' }}>Tải nhiều tài liệu (slide, báo cáo, video). Mỗi tài liệu được AI chấm riêng, sau đó có đánh giá chung cho toàn bộ.</p>

      <input ref={inputRef} type="file" hidden accept=".pdf,.ppt,.pptx,.mp4,.avi,.mov,.txt,.doc,.docx"
        onChange={(e) => { if (e.target.files?.[0]) processUpload(e.target.files[0]); if (inputRef.current) inputRef.current.value = ''; }} />

      {/* Dropzone */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Kéo thả hoặc bấm để chọn file tải lên"
        className="tc-focus"
        onClick={() => { if (!uploading) inputRef.current?.click(); }}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !uploading) { e.preventDefault(); inputRef.current?.click(); }
        }}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => { e.preventDefault(); setIsDragging(false); if (e.dataTransfer.files?.[0]) processUpload(e.dataTransfer.files[0]); }}
        style={{ border: `2px dashed ${isDragging ? theme.accent : 'var(--tc-border-strong)'}`, borderRadius: 18, padding: '40px 24px', textAlign: 'center', cursor: uploading ? 'default' : 'pointer', background: isDragging ? theme.soft : '#FAFAFE', transition: 'all .2s var(--tc-ease-out)', marginBottom: 18 }}
      >
        <div style={{ width: 56, height: 56, margin: '0 auto 14px', borderRadius: 16, background: '#fff', border: '1px solid var(--tc-border-soft)', display: 'grid', placeItems: 'center', color: theme.accent }}>
          {uploading ? <Loader2 size={26} className="animate-spin" aria-hidden="true" /> : <TCIcon name="upload" size={26} />}
        </div>
        <p style={{ fontWeight: 700, fontSize: 15, margin: '0 0 4px' }}>
          {uploading
            ? (uploadProgress > 0 && uploadProgress < 100 ? `Đang tải lên… ${uploadProgress}%` : uploadProgress >= 100 ? 'Đang xử lý…' : 'Đang tải lên…')
            : isDragging ? 'Thả file để tải lên' : 'Kéo thả hoặc bấm để chọn file'}
        </p>
        <p style={{ fontSize: 13, color: 'var(--tc-text-4)', margin: 0 }}>PPT, PDF, MP4, DOCX · tối đa 500 MB mỗi file</p>
        {uploading && (
          <div style={{ height: 6, width: '100%', maxWidth: 280, margin: '14px auto 0', background: 'var(--tc-border-soft)', borderRadius: 999, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${uploadProgress}%`, background: theme.accent, borderRadius: 999, transition: 'width .2s var(--tc-ease-out)' }} />
          </div>
        )}
      </div>

      {/* Subject (optional) */}
      <div style={{ marginBottom: 18 }}>
        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--tc-text-2)', margin: '0 0 8px' }}>Ngành / Môn học (tùy chọn)</p>
        <SubjectSelector value={subject} onChange={setSubject} disabled={Boolean(activeAnalysisId)} />
        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--tc-text-2)', margin: '14px 0 8px' }}>Ngôn ngữ nhận xét</p>
        <FeedbackLanguageToggle
          value={feedbackLanguage}
          onChange={setFeedbackLanguage}
          disabled={Boolean(activeAnalysisId)}
          hint="Nhận xét AI sẽ được viết bằng ngôn ngữ này."
        />
      </div>

      {/* File list */}
      {files.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
          {files.map((f) => (
            <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: 14, background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 14, boxShadow: 'var(--tc-shadow-xs)' }}>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: theme.soft, color: theme.accent, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                <FileText size={18} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--tc-text-1)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</p>
                <p style={{ fontSize: 11.5, color: 'var(--tc-text-4)', margin: '2px 0 0' }}>{f.size} · {f.type?.toUpperCase?.()}</p>
              </div>
              <div style={{ flexShrink: 0 }}>
                {f.status === 'analyzing' ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: theme.accent, fontWeight: 600 }}><Loader2 size={14} className="animate-spin" />Đang phân tích…{f.id === activeAnalysisId ? ` ${formatElapsed(analysisElapsed)}` : ''}</span>
                ) : f.status === 'done' ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#16A34A', fontWeight: 600 }}><CheckCircle size={14} />Đã chấm{typeof f.score === 'number' ? ` · ${f.score}/100` : ''}</span>
                ) : f.status === 'error' ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#DC2626', fontWeight: 600 }}><AlertCircle size={14} />Lỗi</span>
                ) : (
                  <span style={{ fontSize: 12.5, color: 'var(--tc-text-4)', fontWeight: 600 }}>Chưa phân tích</span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {(f.status === 'uploaded' || f.status === 'error') && (
                  <button onClick={() => analyze(f.id)} disabled={Boolean(activeAnalysisId)} style={{ padding: '7px 12px', minHeight: 44, fontSize: 12.5, fontWeight: 700, color: '#fff', background: theme.gradient, border: 0, borderRadius: 9, cursor: activeAnalysisId ? 'default' : 'pointer', opacity: activeAnalysisId ? 0.6 : 1, fontFamily: 'inherit' }}>
                    {f.status === 'error' ? 'Thử lại' : 'Phân tích'}
                  </button>
                )}
                {f.status === 'done' && (
                  <button onClick={() => { localStorage.setItem('analysisDocumentId', f.id); onNavigate('analysis'); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', fontSize: 12.5, fontWeight: 700, color: theme.accent, background: theme.soft, border: 0, borderRadius: 9, cursor: 'pointer', fontFamily: 'inherit' }}>
                    <Eye size={13} />Chi tiết
                  </button>
                )}
                <button onClick={() => removeFile(f.id)} disabled={removingIds.has(f.id)} style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', color: 'var(--tc-text-4)', background: 'transparent', border: 0, borderRadius: 8, cursor: removingIds.has(f.id) ? 'default' : 'pointer', opacity: removingIds.has(f.id) ? 0.5 : 1 }}>
                  {removingIds.has(f.id) ? <Loader2 size={15} className="animate-spin" /> : <X size={15} />}
                </button>
              </div>
              {errors[f.id] && (
                <p style={{ flexBasis: '100%', margin: '2px 0 0', fontSize: 12, color: '#DC2626', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '7px 10px' }}>{errors[f.id]}</p>
              )}
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 12 }}>
        <button onClick={onBack} style={backBtn}>Quay lại</button>
        <PrimaryButton
          onClick={() => {
            if (sessionId) { localStorage.setItem('currentSessionId', sessionId); onNavigate('session'); }
            else onNavigate('analysis');
          }}
          disabled={!hasAnalyzed}
          gradient={theme.gradient}
          icon="arrow"
        >
          Xem đánh giá buổi luyện tập
        </PrimaryButton>
      </div>
    </div>
  );
}

export default CreateProjectPage;
