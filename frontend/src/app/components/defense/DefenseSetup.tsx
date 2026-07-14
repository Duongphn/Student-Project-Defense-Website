import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Mic, FileText, Clock, Globe, AlertTriangle, GraduationCap, History, Play, FileBarChart, ListOrdered } from 'lucide-react';
import { PageType } from '@/app/App';
import { defenseAPI, sessionAPI, SpokenSessionSummary } from '@/services/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { EmptyState } from '@/app/components/EmptyState';
import { ErrorState } from '@/app/components/ErrorState';
import { Skeleton } from '@/app/components/Skeleton';
import { SubjectSelector, SubjectSelection } from '@/app/components/SubjectSelector';
import { notify } from '@/app/lib/notify';
import { withTransientRetry, isDeadResourceError } from '@/app/lib/loadRetry';

export interface DefenseConfig {
  language: 'vi' | 'en';
  timePerQuestion: 60 | 90 | 120;
}

interface SourceDocument {
  _id: string;
  name: string;
  type: string;
  status: string;
}

interface DefenseSetupProps {
  onNavigate: (page: PageType) => void;
  onStarted: (session: any, config: DefenseConfig) => void;
  // Tiếp tục một phiên dở từ lịch sử — nhận báo cáo đầy đủ của phiên đó.
  onResume: (session: any) => void;
  // Xem lại báo cáo một phiên đã xong.
  onOpenReport: (id: string) => void;
}

const TIME_OPTIONS: Array<60 | 90 | 120> = [60, 90, 120];
const TURN_OPTIONS: Array<{ value: 4 | 6 | 8; label: string }> = [
  { value: 4, label: 'Ngắn · 4 lượt' },
  { value: 6, label: 'Chuẩn · 6 lượt' },
  { value: 8, label: 'Sâu · 8 lượt' },
];

// Xin quyền mic trước khi vào phòng — trả về message lỗi (hoặc '' nếu OK).
// Export để trang Luyện nói tiếng Anh dùng chung trước khi vào phòng nói.
export async function ensureMicAccess(): Promise<string> {
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'Trình duyệt không hỗ trợ thu âm. Vui lòng dùng Chrome, Edge hoặc Firefox bản mới.';
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return '';
  } catch {
    return 'Bạn cần cấp quyền micro để vào phòng bảo vệ. Bấm biểu tượng ổ khóa trên thanh địa chỉ → bật Microphone → thử lại.';
  }
}

export function DefenseSetup({ onNavigate, onStarted, onResume, onOpenReport }: DefenseSetupProps) {
  const currentSessionId = typeof localStorage !== 'undefined' ? localStorage.getItem('currentSessionId') : null;
  const [documents, setDocuments] = useState<SourceDocument[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState('');
  const [language, setLanguage] = useState<'vi' | 'en'>('vi');
  const [timePerQuestion, setTimePerQuestion] = useState<60 | 90 | 120>(90);
  const [maxTurns, setMaxTurns] = useState<4 | 6 | 8>(6);
  const [subject, setSubject] = useState<SubjectSelection>({});
  const [loading, setLoading] = useState(true);
  // Lỗi tải tài liệu của buổi — tách khỏi "chưa có tài liệu" để không nuốt lỗi thành empty (C5).
  const [loadFailed, setLoadFailed] = useState(false);
  // Tổng số file trong buổi (kể cả chưa phân tích xong) — phân biệt "chưa
  // upload file nào" với "đã upload nhưng chưa có file phân tích xong".
  const [totalFiles, setTotalFiles] = useState(0);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  // Lịch sử phiên gần đây: xem lại báo cáo + tiếp tục phiên dở (vd sau refresh).
  const [history, setHistory] = useState<SpokenSessionSummary[]>([]);
  const [resumingId, setResumingId] = useState('');

  // Hủy setState sau khi rời trang giữa lúc chờ retry backoff.
  const mountedRef = useRef(true);

  // Chỉ tài liệu đã phân tích xong (status 'done') mới luyện bảo vệ được.
  const load = async () => {
    if (!currentSessionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadFailed(false);
    try {
      // Retry backoff cho lỗi tạm thời (cold start/redeploy/DB chậm) trước khi bỏ cuộc.
      const detail = await withTransientRetry(
        () => sessionAPI.get(currentSessionId),
        { isCancelled: () => !mountedRef.current },
      );
      if (!mountedRef.current) return;
      const allFiles: SourceDocument[] = (detail.files || [])
        .map((f: { documentId: string; name: string; type: string; status: string }) => ({
          _id: f.documentId,
          name: f.name,
          type: f.type,
          status: f.status,
        }));
      const docs = allFiles.filter((d) => d.status === 'done');
      setTotalFiles(allFiles.length);
      setDocuments(docs);
      // Chọn sẵn tài liệu được truyền từ nút "Bảo vệ thử" (SessionDetail/AIAnalysis).
      // Consume-once: xoá sau khi đọc để không dính qua các lần vào sau.
      let preselect: string | null = null;
      try {
        preselect = localStorage.getItem('defensePreselectDocumentId');
        if (preselect) localStorage.removeItem('defensePreselectDocumentId');
      } catch { /* storage blocked */ }
      const matched = preselect && docs.some((d: SourceDocument) => d._id === preselect) ? preselect : (docs[0]?._id || '');
      setSelectedDocumentId(matched);
    } catch (e: any) {
      if (!mountedRef.current) return;
      // Buổi không còn tồn tại → dọn `currentSessionId` cũ và đưa về dashboard thay vì
      // hiện màn lỗi "thử lại" mà bấm mấy cũng hỏng (self-heal cho localStorage stale).
      if (isDeadResourceError(e)) {
        if (typeof localStorage !== 'undefined') localStorage.removeItem('currentSessionId');
        notify.info('Buổi luyện tập không còn tồn tại. Đã đưa bạn về bảng điều khiển.');
        onNavigate('dashboard');
        return;
      }
      setLoadFailed(true);
    }
    if (mountedRef.current) setLoading(false);
  };

  useEffect(() => {
    mountedRef.current = true;
    load();
    return () => { mountedRef.current = false; };
    // currentSessionId đọc 1 lần lúc mount (trang remount mỗi lần điều hướng).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lịch sử phiên gần đây — lỗi thì bỏ qua (không chặn setup).
  useEffect(() => {
    defenseAPI.list().then((items) => setHistory(items || [])).catch(() => {});
  }, []);

  const handleStart = async () => {
    setError('');
    // Xin quyền mic TRƯỚC khi vào phòng — bị từ chối thì hướng dẫn, không cho vào.
    const micError = await ensureMicAccess();
    if (micError) {
      setError(micError);
      return;
    }

    setStarting(true);
    try {
      const session = await defenseAPI.start({
        documentId: selectedDocumentId,
        sessionId: currentSessionId || undefined,
        language,
        timePerQuestion,
        maxTurns,
        majorId: subject.majorId,
        subjectId: subject.subjectId,
      });
      onStarted(session, { language, timePerQuestion });
    } catch (e) {
      notify.error(e, 'Không tạo được buổi bảo vệ thử. Vui lòng thử lại.');
    } finally {
      setStarting(false);
    }
  };

  // Tiếp tục phiên dở: xin mic lại rồi tải trạng thái phiên từ báo cáo.
  const handleResumeClick = async (id: string) => {
    setError('');
    const micError = await ensureMicAccess();
    if (micError) {
      setError(micError);
      return;
    }
    setResumingId(id);
    try {
      const report = await defenseAPI.getReport(id);
      onResume(report);
    } catch (e) {
      notify.error(e, 'Không tải được phiên. Vui lòng thử lại.');
    } finally {
      setResumingId('');
    }
  };

  // Danh sách phiên gần đây — dùng ở cả màn setup lẫn màn "chưa có tài liệu"
  // (sau refresh vẫn tiếp tục/xem lại được dù chưa chọn buổi luyện tập).
  const historySection = history.length > 0 && (
    <div className="mt-8">
      <div className="flex items-center gap-2 mb-3">
        <History size={16} className="text-gray-400" />
        <h2 className="text-sm font-semibold text-gray-700">Phiên gần đây</h2>
      </div>
      <div className="space-y-2">
        {history.slice(0, 5).map((s) => {
          const done = !!s.conversationComplete;
          const date = new Date(s.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
          return (
            <div key={s._id} className="flex items-center justify-between gap-3 bg-white border border-gray-100 rounded-xl px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-800 truncate">
                  {s.documentId?.name || 'Buổi bảo vệ thử'}
                </p>
                <p className="text-xs text-gray-400">
                  {date}
                  {done
                    ? ` · Điểm ${s.averageScore}/10`
                    : ' · Đang dở'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!done && (
                  <button
                    onClick={() => void handleResumeClick(s._id)}
                    disabled={!!resumingId}
                    style={{ minHeight: 44 }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 text-white text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                    <Play size={12} /> {resumingId === s._id ? 'Đang tải...' : 'Tiếp tục'}
                  </button>
                )}
                <button
                  onClick={() => onOpenReport(s._id)}
                  style={{ minHeight: 44 }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-600 font-medium hover:bg-gray-50 transition-colors"
                >
                  <FileBarChart size={12} /> Báo cáo
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="text-center mb-8">
          <Skeleton height={56} borderRadius={16} style={{ width: 56, margin: '0 auto 16px' }} />
          <Skeleton height={26} style={{ maxWidth: 260, margin: '0 auto 8px' }} />
          <Skeleton height={16} style={{ maxWidth: 380, margin: '0 auto' }} />
        </div>
        <Skeleton height={420} />
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <ErrorState onRetry={load} message="Không tải được tài liệu của buổi. Vui lòng thử lại." />
        {error && (
          <div className="mt-4 flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {historySection}
      </div>
    );
  }

  if (!currentSessionId || documents.length === 0) {
    // Buổi có file nhưng chưa file nào phân tích xong — nói rõ thay vì "chưa có
    // tài liệu" chung chung khiến người dùng tưởng file upload đã mất.
    const hasUnanalyzedFiles = !!currentSessionId && totalFiles > 0;
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        {hasUnanalyzedFiles ? (
          <EmptyState
            icon={<FileText size={28} />}
            title="Tài liệu chưa được phân tích xong"
            description="Buổi này đã có file upload nhưng chưa có tài liệu nào được AI phân tích xong. Hãy mở buổi luyện tập để chạy phân tích (hoặc đợi phân tích đang chạy hoàn tất) rồi quay lại."
            actionLabel="Mở buổi luyện tập"
            onAction={() => onNavigate('session')}
          />
        ) : (
          <EmptyState
            icon={<FileText size={28} />}
            title="Chưa có tài liệu đã phân tích"
            description="Mock Defense cần một tài liệu đã được AI phân tích. Hãy mở một buổi luyện tập, upload tài liệu và chạy phân tích trước."
            actionLabel="Về Dashboard"
            onAction={() => onNavigate('dashboard')}
          />
        )}
        {error && (
          <div className="mt-4 flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {historySection}
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-purple-600 text-white mb-4">
            <Mic size={26} />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Phòng bảo vệ thử</h1>
          <p className="text-gray-500 mt-1">
            Giảng viên và các bạn cùng lớp lần lượt đặt câu hỏi, và hỏi đào sâu thêm dựa trên câu trả lời của bạn — bạn trả lời bằng giọng nói, mỗi câu chỉ nói một lần.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Thiết lập buổi bảo vệ</CardTitle>
            <CardDescription>Chọn tài liệu, ngôn ngữ và thời gian trả lời mỗi câu.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-1.5">
                <FileText size={14} /> Tài liệu
              </label>
              <select
                value={selectedDocumentId}
                onChange={(e) => setSelectedDocumentId(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
              >
                {documents.map((doc) => (
                  <option key={doc._id} value={doc._id}>{doc.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-1.5">
                <GraduationCap size={14} /> Mã môn (tùy chọn)
              </label>
              <SubjectSelector value={subject} onChange={setSubject} disabled={starting} />
              <p className="mt-1.5 text-xs text-gray-400">
                Chọn ngành và mã môn để câu hỏi sát chuyên môn hơn. Bỏ trống nếu muốn câu hỏi chung.
              </p>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-1.5">
                <Globe size={14} /> Ngôn ngữ trả lời
              </label>
              <div className="grid grid-cols-2 gap-2">
                {([['vi', 'Tiếng Việt'], ['en', 'English']] as const).map(([value, label]) => (
                  <button
                    key={value}
                    onClick={() => setLanguage(value)}
                    style={{ minHeight: 44 }}
                    className={`py-2 rounded-lg border text-sm font-medium transition-colors ${
                      language === value
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-gray-200 text-gray-600 hover:border-blue-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-1.5">
                <Clock size={14} /> Thời gian mỗi câu
              </label>
              <div className="grid grid-cols-3 gap-2">
                {TIME_OPTIONS.map((t) => (
                  <button
                    key={t}
                    onClick={() => setTimePerQuestion(t)}
                    style={{ minHeight: 44 }}
                    className={`py-2 rounded-lg border text-sm font-medium transition-colors ${
                      timePerQuestion === t
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-gray-200 text-gray-600 hover:border-blue-300'
                    }`}
                  >
                    {t} giây
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-1.5">
                <ListOrdered size={14} /> Độ dài buổi
              </label>
              <div className="grid grid-cols-3 gap-2">
                {TURN_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setMaxTurns(opt.value)}
                    className={`py-2 rounded-lg border text-sm font-medium transition-colors ${
                      maxTurns === opt.value
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-gray-200 text-gray-600 hover:border-blue-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-gray-400">
                3 câu hỏi gốc + câu hỏi đào sâu dựa trên câu trả lời của bạn, tối đa {maxTurns} lượt.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button
              onClick={handleStart}
              disabled={!selectedDocumentId || starting}
              style={{ minHeight: 44 }}
              className="w-full bg-gradient-to-r from-blue-600 to-purple-600"
            >
              {starting ? 'Đang chuẩn bị câu hỏi...' : 'Vào phòng bảo vệ'}
            </Button>
          </CardContent>
        </Card>

        {historySection}
      </motion.div>
    </div>
  );
}
