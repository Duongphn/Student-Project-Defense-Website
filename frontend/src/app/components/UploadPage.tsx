import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Reveal } from '@/app/lib/motion';
import {
  Upload, FileText, FileVideo, Presentation, X, CheckCircle,
  CloudUpload, AlertCircle, Eye, PlayCircle,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { EmptyState } from '@/app/components/EmptyState';
import { ErrorState } from '@/app/components/ErrorState';
import { Skeleton } from '@/app/components/Skeleton';
import { documentAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { SubjectSelector, SubjectSelection } from '@/app/components/SubjectSelector';
import { FeedbackLanguageToggle, FeedbackLanguage } from '@/app/components/FeedbackLanguageToggle';
import { notify } from '@/app/lib/notify';
import { ACCEPTED_EXTENSIONS, validateUploadFile, formatElapsed } from '@/app/lib/uploadValidation';

interface UploadPageProps {
  onNavigate: (page: PageType) => void;
}

interface UploadedFile {
  id: string;
  name: string;
  type: 'ppt' | 'pdf' | 'video' | 'outline';
  size: string;
  uploadDate: string;
  status: 'uploaded' | 'analyzing' | 'done' | 'error';
  score?: number;
}

const fileTypeConfig = {
  ppt: {
    icon: <Presentation className="w-5 h-5" />,
    color: 'text-orange-600',
    bg: 'bg-orange-50',
    border: 'border-orange-200',
    gradient: 'from-orange-500 to-red-500',
    label: 'Slide PowerPoint',
    accept: '.ppt,.pptx',
    desc: 'Tải lên file .ppt hoặc .pptx',
  },
  pdf: {
    icon: <FileText className="w-5 h-5" />,
    color: 'text-red-600',
    bg: 'bg-red-50',
    border: 'border-red-200',
    gradient: 'from-red-500 to-red-600',
    label: 'Báo cáo PDF',
    accept: '.pdf',
    desc: 'Tải lên báo cáo .pdf',
  },
  video: {
    icon: <FileVideo className="w-5 h-5" />,
    color: 'text-purple-600',
    bg: 'bg-purple-50',
    border: 'border-purple-200',
    gradient: 'from-purple-500 to-purple-600',
    label: 'Video thuyết trình',
    accept: '.mp4,.avi,.mov',
    desc: 'Tải lên video .mp4 hoặc .avi',
  },
  outline: {
    icon: <FileText className="w-5 h-5" />,
    color: 'text-teal-600',
    bg: 'bg-teal-50',
    border: 'border-teal-200',
    gradient: 'from-teal-500 to-teal-600',
    label: 'Dàn ý thuyết trình',
    accept: '.txt,.doc,.docx',
    desc: 'Tải lên dàn ý hoặc script bài nói',
  },
};

export function UploadPage({ onNavigate }: UploadPageProps) {
  const { refreshUser } = useAuth();
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [activeAnalysisId, setActiveAnalysisId] = useState<string | null>(null);
  const [analysisErrors, setAnalysisErrors] = useState<Record<string, string>>({});
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsError, setDocsError] = useState(false);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState<SubjectSelection>({});
  const [feedbackLanguage, setFeedbackLanguage] = useState<FeedbackLanguage>('vi');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [analysisElapsed, setAnalysisElapsed] = useState(0);
  const dropRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Mounted guard: poll loop can run up to ~5 min, so bail out if user navigates away.
  const mountedRef = useRef(true);
  // Ids đang được poll (tránh poll trùng khi vừa analyze vừa resume).
  const pollingRef = useRef<Set<string>>(new Set());

  // Tải danh sách tài liệu + resume-poll các tài liệu đang phân tích ở backend.
  // Dùng cho cả mount lẫn ErrorState's onRetry — retry phải khôi phục đầy đủ trạng thái
  // trang (kể cả resume-polling), không chỉ load lại danh sách suông.
  const reloadAll = async () => {
    setDocsLoading(true);
    setDocsError(false);
    try {
      const docs = await loadDocuments();
      // Tài liệu đang phân tích ở backend (user rời trang giữa chừng rồi quay lại)
      // → tự poll để UI hội tụ thay vì kẹt "Đang phân tích…" cho tới khi refresh tay.
      docs.filter((d) => d.status === 'analyzing').forEach((d) => watchAnalyzing(d.id, d.type));
    } finally {
      setDocsLoading(false);
    }
  };

  useEffect(() => {
    reloadAll();
  }, []);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Bộ đếm thời gian trôi cho lần phân tích đang chạy (cảm nhận tiến trình rõ hơn
  // một spinner vô định).
  useEffect(() => {
    if (!activeAnalysisId) { setAnalysisElapsed(0); return; }
    setAnalysisElapsed(0);
    const t = setInterval(() => setAnalysisElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [activeAnalysisId]);

  const loadDocuments = async (): Promise<UploadedFile[]> => {
    try {
      const docs = await documentAPI.list();
      const mapped: UploadedFile[] = docs.map((d: any) => ({
        id: d._id,
        name: d.name,
        type: d.type,
        size: d.fileSize,
        uploadDate: new Date(d.createdAt).toLocaleDateString('vi-VN'),
        status: d.status,
        score: d.score,
      }));
      setFiles(mapped);
      setDocsError(false);
      return mapped;
    } catch (error) {
      if (import.meta.env.DEV) console.error('Failed to load documents:', error);
      setDocsError(true);
      return [];
    }
  };

  // Poll một tài liệu đang phân tích ở backend cho tới khi done/error, rồi cập nhật
  // UI. Dùng cho cả luồng resume (mount) — handleAnalyze tự poll riêng.
  const watchAnalyzing = async (id: string, type?: string) => {
    if (pollingRef.current.has(id)) return;
    pollingRef.current.add(id);
    try {
      const finalStatus = await pollDocumentStatus(id);
      if (!mountedRef.current) return;
      await loadDocuments();
      await refreshUser();
      if (finalStatus === 'done') notify.success('Phân tích hoàn tất');
    } catch (e) {
      if (!mountedRef.current) return;
      const fallback = type === 'video'
        ? 'Không thể hoàn tất phân tích video/audio. Vui lòng thử lại.'
        : 'Không thể hoàn tất phân tích. Vui lòng thử lại.';
      setAnalysisErrors((prev) => ({ ...prev, [id]: e instanceof Error ? e.message || fallback : fallback }));
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'error' } : f)));
    } finally {
      pollingRef.current.delete(id);
    }
  };

  const handleUploadClick = (accept?: string) => {
    if (uploading) return;
    if (fileInputRef.current) {
      // Áp accept theo loại card được bấm (mặc định nhận mọi định dạng hỗ trợ).
      fileInputRef.current.accept = accept || ACCEPTED_EXTENSIONS.join(',');
      fileInputRef.current.click();
    }
  };

  const processUpload = async (file: File) => {
    if (uploading) {
      notify.error(null, 'Đang tải lên một file khác, vui lòng đợi.');
      return;
    }
    const validationError = validateUploadFile(file);
    if (validationError) {
      notify.error(null, validationError);
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    try {
      const uploaded = await documentAPI.upload(file, { onProgress: (p) => setUploadProgress(p) });
      const newFile: UploadedFile = {
        id: uploaded._id,
        name: uploaded.name,
        type: uploaded.type,
        size: uploaded.fileSize,
        uploadDate: new Date(uploaded.createdAt).toLocaleDateString('vi-VN'),
        status: uploaded.status || 'uploaded',
      };

      setFiles((prev) => [newFile, ...prev]);
      notify.success('Tải lên thành công');
    } catch (error) {
      if (import.meta.env.DEV) console.error('Upload failed:', error);
      notify.error(error, 'Tải lên thất bại. Vui lòng thử lại.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  // Polling document.status sau khi backend trả 202 cho /analyze.
  // Timeout 5 phut (= 150 lan x 2s) — du cho video Gemini analysis.
  const pollDocumentStatus = async (
    id: string,
    intervalMs = 2000,
    maxAttempts = 150
  ): Promise<'done' | 'error'> => {
    for (let i = 0; i < maxAttempts; i++) {
      if (!mountedRef.current) throw new Error('unmounted');
      try {
        const doc: any = await documentAPI.get(id);
        if (doc?.status === 'done') return 'done';
        if (doc?.status === 'error') return 'error';
      } catch {
        /* retry */
      }
      await new Promise((r) => setTimeout(r, intervalMs));
      if (!mountedRef.current) throw new Error('unmounted');
    }
    throw new Error('Phân tích quá thời gian chờ. Vui lòng thử lại sau.');
  };

  const handleAnalyze = async (id: string) => {
    if (activeAnalysisId) return;

    const currentFile = files.find((file) => file.id === id);
    setActiveAnalysisId(id);
    setAnalysisErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'analyzing' } : f)));

    try {
      await documentAPI.analyze(id, subject, feedbackLanguage); // 202: phan tich chay nen, polling de cho done/error
      const finalStatus = await pollDocumentStatus(id);
      if (finalStatus === 'error') {
        throw new Error('Máy chủ báo lỗi trong quá trình phân tích');
      }
      localStorage.setItem('analysisDocumentId', id);
      await loadDocuments();
      await refreshUser(); // phân tích chạy nền nên 202 không có creditsRemaining → đồng bộ số dư khi xong
      notify.success('Phân tích hoàn tất');
    } catch (analyzeError) {
      // Component unmounted mid-poll — skip state updates and surfacing.
      if (!mountedRef.current) return;
      if (import.meta.env.DEV) console.error('Analysis error:', analyzeError);
      const fallback = currentFile?.type === 'video'
        ? 'Không thể hoàn tất phân tích video/audio. Vui lòng thử video ngắn hơn, rõ tiếng hơn hoặc kiểm tra cấu hình AI.'
        : 'Không thể hoàn tất phân tích. Vui lòng thử lại.';
      const msg = analyzeError instanceof Error ? analyzeError.message || fallback : fallback;
      setAnalysisErrors((prev) => ({ ...prev, [id]: msg }));
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'error' } : f)));
      notify.error(analyzeError, fallback);
    } finally {
      if (mountedRef.current) setActiveAnalysisId(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processUpload(e.target.files[0]);
    }
    // reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDelete = async (id: string) => {
    if (deletingIds.has(id)) return;
    setDeletingIds((prev) => new Set(prev).add(id));
    try {
      await documentAPI.delete(id);
      setFiles((prev) => prev.filter((f) => f.id !== id));
      notify.success('Đã xóa tài liệu');
    } catch (error) {
      if (import.meta.env.DEV) console.error('Delete failed:', error);
      notify.error(error, 'Không thể xóa tài liệu. Vui lòng thử lại.');
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <Reveal preset="fadeUp" className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 mb-1">Tải tài liệu thuyết trình</h1>
        <p className="text-gray-500">Tải <strong>nhiều tài liệu</strong>, mỗi tài liệu được AI chấm riêng, sau đó có <strong>đánh giá chung</strong> cho toàn bộ.</p>
      </Reveal>

      <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-amber-800 leading-relaxed">
            Khi phân tích video, hệ thống có thể gửi audio/video tới AI provider để tạo transcript và ước lượng speech, body language, eye contact. Các chỉ số này chỉ mang tính tham khảo; video dài hoặc chất lượng thấp có thể xử lý lâu hơn và trả cảnh báo.
          </p>
        </div>
      </div>

      {/* Upload cards */}
      <Reveal preset="stagger" childSelector="> *" className="grid md:grid-cols-4 gap-5 mb-8">
        {(Object.entries(fileTypeConfig) as [keyof typeof fileTypeConfig, typeof fileTypeConfig.ppt][]).map(([type, cfg]) => (
          <motion.div
            key={type}
            role="button"
            tabIndex={0}
            aria-label={`${cfg.label} — chọn file để tải lên`}
            className={`bg-white rounded-2xl border-2 ${cfg.border} p-6 text-center group hover:shadow-lg transition-all cursor-pointer relative overflow-hidden tc-focus`}
            whileHover={{ y: -4, scale: 1.01 }}
            onClick={() => handleUploadClick(cfg.accept)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleUploadClick(cfg.accept); }
            }}
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${cfg.gradient} opacity-0 group-hover:opacity-5 transition-opacity`} />
            <div className={`w-16 h-16 ${cfg.bg} rounded-2xl flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform`}>
              <span className={cfg.color} aria-hidden="true">{cfg.icon}</span>
            </div>
            <h3 className="font-bold text-gray-800 mb-1">{cfg.label}</h3>
            <p className="text-sm text-gray-500 mb-4">{cfg.desc}</p>
            <div className={`inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r ${cfg.gradient} text-white text-sm font-semibold rounded-lg shadow-sm`}>
              <Upload size={15} aria-hidden="true" />
              Chọn file
            </div>
          </motion.div>
        ))}
      </Reveal>

      {/* Drag & Drop zone */}
      <motion.div
        ref={dropRef}
        className={`mb-8 rounded-2xl border-2 border-dashed transition-all duration-300 ${
          isDragging ? 'border-blue-500 bg-blue-50 scale-[1.01]' : 'border-gray-200 bg-gray-50/50 hover:border-blue-300 hover:bg-blue-50/30'
        }`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => { 
          e.preventDefault(); 
          setIsDragging(false); 
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            processUpload(e.dataTransfer.files[0]);
          }
        }}
        whileHover={{ scale: 1.005 }}
      >
        <input 
          type="file" 
          ref={fileInputRef} 
          className="hidden" 
          onChange={handleFileChange}
          accept=".pdf,.ppt,.pptx,.mp4,.avi,.mov,.txt,.doc,.docx" 
        />
        <div className="p-12 text-center">
          <motion.div
            animate={isDragging ? { scale: 1.15, y: -5 } : { scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 300 }}
          >
            <CloudUpload className={`w-16 h-16 mx-auto mb-4 ${isDragging ? 'text-blue-600' : 'text-gray-300'}`} />
          </motion.div>
          <h3 className={`text-lg font-bold mb-2 ${isDragging ? 'text-blue-700' : 'text-gray-600'}`}>
            {isDragging ? 'Thả file để tải lên!' : 'Kéo thả file vào đây'}
          </h3>
          <p className="text-gray-400 text-sm mb-3">hoặc nhấn vào một loại file ở trên để chọn</p>
          <p className="text-xs text-gray-400 bg-white/60 inline-block px-4 py-2 rounded-full border border-gray-100">
            Hỗ trợ: PPT, PPTX, PDF, TXT, DOC, DOCX, MP4, AVI, MOV · Tối đa 500 MB
          </p>
          <p className="text-xs text-gray-400 mt-2">
            Video upload sẽ được phân tích audio, hình ảnh và eye-contact estimate ở backend nên có thể mất nhiều thời gian hơn tài liệu text.
          </p>
        </div>
      </motion.div>

      {/* Upload progress */}
      <AnimatePresence>
        {uploading && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-6 rounded-xl border border-blue-200 bg-blue-50 px-5 py-4"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-blue-800 flex items-center gap-2">
                <CloudUpload className="w-4 h-4" aria-hidden="true" />
                Đang tải lên… {uploadProgress > 0 && uploadProgress < 100 ? `${uploadProgress}%` : uploadProgress >= 100 ? 'Đang xử lý…' : ''}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-blue-100 overflow-hidden">
              <motion.div
                className="h-full rounded-full bg-blue-600"
                animate={{ width: `${uploadProgress}%` }}
                transition={{ ease: 'easeOut', duration: 0.2 }}
              />
            </div>
            <p className="text-xs text-blue-700/80 mt-2">File lớn (video) có thể mất vài phút — vui lòng giữ nguyên trang.</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subject selector for analysis */}
      <Reveal preset="fadeUp" className="mb-6 rounded-xl border border-gray-200 bg-white px-5 py-4">
        <p className="text-sm font-medium text-gray-700 mb-3">Ngành / Môn học (tùy chọn)</p>
        <SubjectSelector value={subject} onChange={setSubject} disabled={Boolean(activeAnalysisId)} />
        <div className="mt-4 border-t border-gray-100 pt-4">
          <p className="text-sm font-medium text-gray-700 mb-3">Ngôn ngữ nhận xét</p>
          <FeedbackLanguageToggle
            value={feedbackLanguage}
            onChange={setFeedbackLanguage}
            disabled={Boolean(activeAnalysisId)}
            hint="Nhận xét AI sẽ được viết bằng ngôn ngữ này."
          />
        </div>
      </Reveal>

      {/* File list */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            Tài liệu đã tải lên
            {!docsLoading && (
              <span className="ml-1 text-base font-normal text-gray-400">({files.length})</span>
            )}
          </CardTitle>
          <CardDescription>Quản lý và xem phân tích AI cho từng file</CardDescription>
        </CardHeader>
        <CardContent>
          <AnimatePresence>
            {docsLoading ? (
              <div className="space-y-3">
                <Skeleton height={76} />
                <Skeleton height={76} />
                <Skeleton height={76} />
              </div>
            ) : docsError && files.length === 0 ? (
              <ErrorState onRetry={reloadAll} message="Không tải được danh sách tài liệu." />
            ) : files.length === 0 ? (
              <EmptyState
                icon={<CloudUpload className="w-7 h-7" />}
                title="Chưa có tài liệu nào"
                description="Tải lên slide PPT, báo cáo PDF hoặc video thuyết trình để AI phân tích và cho nhận xét chi tiết."
                actionLabel="Tải file lên"
                onAction={() => handleUploadClick()}
                gradient="from-blue-500 to-purple-600"
              />
            ) : (
              <div className="space-y-3">
                {files.map((file, i) => {
                  const cfg = fileTypeConfig[file.type];
                  return (
                    <motion.div
                      key={file.id}
                      layout
                      initial={{ opacity: 0, y: -15 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: 20, scale: 0.95 }}
                      transition={{ delay: i * 0.05 }}
                      className="flex flex-wrap items-center gap-4 p-4 bg-gray-50/70 rounded-xl border border-gray-100 hover:bg-white hover:shadow-sm transition-all group"
                    >
                      <div className={`w-10 h-10 ${cfg.bg} rounded-xl flex items-center justify-center flex-shrink-0`}>
                        <span className={cfg.color}>{cfg.icon}</span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <h4 className="font-medium text-gray-800 truncate">{file.name}</h4>
                        </div>
                        <p className="text-xs text-gray-400">{file.size} · Tải lên: {file.uploadDate}</p>
                      </div>

                      {/* Status */}
                      <div className="flex-shrink-0">
                        {file.status === 'analyzing' ? (
                          <div className="flex items-center gap-2 text-blue-600 text-sm">
                            <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                            {file.type === 'video' ? 'Đang phân tích video/audio...' : 'Đang phân tích...'}
                            {file.id === activeAnalysisId && (
                              <span className="text-blue-400 tabular-nums">· {formatElapsed(analysisElapsed)}</span>
                            )}
                          </div>
                        ) : file.status === 'done' ? (
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1.5 text-green-600 text-sm font-medium">
                              <CheckCircle className="w-4 h-4" />
                              Đã phân tích
                            </div>
                            {file.score != null && (
                              <span className={`text-sm font-bold px-2 py-0.5 rounded-lg ${file.score >= 80 ? 'bg-green-50 text-green-700' : file.score >= 65 ? 'bg-yellow-50 text-yellow-700' : 'bg-red-50 text-red-600'}`}>
                                {file.score}/100
                              </span>
                            )}
                          </div>
                        ) : file.status === 'uploaded' ? (
                          <div className="flex items-center gap-1.5 text-gray-500 text-sm">
                            <FileText className="w-4 h-4" />
                            Chưa phân tích
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-red-500 text-sm">
                            <AlertCircle className="w-4 h-4" />
                            Lỗi
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
                        {(file.status === 'uploaded' || file.status === 'error') && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleAnalyze(file.id)}
                            disabled={Boolean(activeAnalysisId)}
                            className="flex items-center gap-1.5 text-xs max-md:min-h-[44px]"
                          >
                            <PlayCircle size={13} />
                            {file.status === 'error' ? 'Thử lại' : 'Phân tích'}
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            localStorage.setItem('analysisDocumentId', file.id);
                            onNavigate('analysis');
                          }}
                          disabled={file.status !== 'done'}
                          className="flex items-center gap-1.5 text-xs max-md:min-h-[44px]"
                        >
                          <Eye size={13} />
                          Chi tiết
                        </Button>
                        <button
                          onClick={() => handleDelete(file.id)}
                          disabled={deletingIds.has(file.id)}
                          aria-label={`Xóa tài liệu ${file.name}`}
                          className="inline-flex items-center justify-center p-2 hover:bg-red-50 text-gray-400 hover:text-red-500 rounded-lg transition-colors tc-focus disabled:opacity-50 disabled:cursor-not-allowed max-md:min-h-[44px] max-md:min-w-[44px]"
                        >
                          {deletingIds.has(file.id) ? (
                            <div className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                          ) : (
                            <X className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {file.type === 'video' && (
                        <div className="basis-full pl-14 -mt-2 text-xs text-gray-500">
                          Video analysis có thể mất vài phút; speech/gaze/body-language là ước lượng AI.
                        </div>
                      )}
                      {analysisErrors[file.id] && (
                        <div className="basis-full pl-14 -mt-2">
                          <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                            {analysisErrors[file.id]}
                          </p>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex justify-between mt-8">
        <Button variant="outline" onClick={() => onNavigate('dashboard')} className="max-md:min-h-[44px]">← Về Dashboard</Button>
        <Button
          onClick={() => {
            // Nút tổng hợp (không gắn với 1 hàng cụ thể) → xóa id cũ để Analysis luôn mở
            // đúng bản phân tích mới nhất thay vì kẹt lại tài liệu đã xem trước đó.
            localStorage.removeItem('analysisDocumentId');
            onNavigate('analysis');
          }}
          className="bg-gradient-to-r from-blue-600 to-purple-600 flex items-center gap-2 max-md:min-h-[44px]"
          disabled={files.filter((f) => f.status === 'done').length === 0}
        >
          Xem phân tích AI
          <Eye size={16} />
        </Button>
      </div>
    </div>
  );
}
