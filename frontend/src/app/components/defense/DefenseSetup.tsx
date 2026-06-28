import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Mic, FileText, Clock, Globe, AlertTriangle, GraduationCap } from 'lucide-react';
import { PageType } from '@/app/App';
import { defenseAPI, sessionAPI } from '@/services/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { EmptyState } from '@/app/components/EmptyState';
import { SubjectSelector, SubjectSelection } from '@/app/components/SubjectSelector';
import { notify } from '@/app/lib/notify';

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
}

const TIME_OPTIONS: Array<60 | 90 | 120> = [60, 90, 120];

export function DefenseSetup({ onNavigate, onStarted }: DefenseSetupProps) {
  const currentSessionId = typeof localStorage !== 'undefined' ? localStorage.getItem('currentSessionId') : null;
  const [documents, setDocuments] = useState<SourceDocument[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState('');
  const [language, setLanguage] = useState<'vi' | 'en'>('vi');
  const [timePerQuestion, setTimePerQuestion] = useState<60 | 90 | 120>(90);
  const [subject, setSubject] = useState<SubjectSelection>({});
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  // Chỉ tài liệu đã phân tích xong (status 'done') mới luyện bảo vệ được.
  useEffect(() => {
    const load = async () => {
      if (!currentSessionId) {
        setLoading(false);
        return;
      }
      try {
        const detail = await sessionAPI.get(currentSessionId);
        const docs: SourceDocument[] = (detail.files || [])
          .map((f: { documentId: string; name: string; type: string; status: string }) => ({
            _id: f.documentId,
            name: f.name,
            type: f.type,
            status: f.status,
          }))
          .filter((d: SourceDocument) => d.status === 'done');
        setDocuments(docs);
        setSelectedDocumentId(docs[0]?._id || '');
      } catch {
        setError('Không tải được tài liệu của buổi.');
      }
      setLoading(false);
    };
    load();
    // currentSessionId đọc 1 lần lúc mount (trang remount mỗi lần điều hướng).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStart = async () => {
    setError('');
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Trình duyệt không hỗ trợ thu âm. Vui lòng dùng Chrome, Edge hoặc Firefox bản mới.');
      return;
    }
    // Xin quyền mic TRƯỚC khi vào phòng — bị từ chối thì hướng dẫn, không cho vào.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      setError(
        'Bạn cần cấp quyền micro để vào phòng bảo vệ. Bấm biểu tượng ổ khóa trên thanh địa chỉ → bật Microphone → thử lại.'
      );
      return;
    }

    setStarting(true);
    try {
      const session = await defenseAPI.start({
        documentId: selectedDocumentId,
        sessionId: currentSessionId || undefined,
        language,
        timePerQuestion,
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

  if (loading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center text-gray-400">Đang tải tài liệu...</div>
    );
  }

  if (!currentSessionId || documents.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <EmptyState
          icon={<FileText size={28} />}
          title="Chưa có tài liệu đã phân tích"
          description="Mock Defense cần một tài liệu đã được AI phân tích. Hãy mở một buổi luyện tập, upload tài liệu và chạy phân tích trước."
          actionLabel="Về Dashboard"
          onAction={() => onNavigate('dashboard')}
        />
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

            {error && (
              <div className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button
              onClick={handleStart}
              disabled={!selectedDocumentId || starting}
              className="w-full bg-gradient-to-r from-blue-600 to-purple-600"
            >
              {starting ? 'Đang chuẩn bị câu hỏi...' : 'Vào phòng bảo vệ'}
            </Button>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
