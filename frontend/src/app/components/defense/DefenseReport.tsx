import { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import { Trophy, AlertTriangle, RotateCcw, LayoutDashboard, Mic2, Quote, Headphones } from 'lucide-react';
import { PageType } from '@/app/App';
import { defenseAPI } from '@/services/api';
import { Button } from '@/app/components/ui/button';
import { ErrorState } from '@/app/components/ErrorState';
import { Skeleton } from '@/app/components/Skeleton';

interface DefenseReportProps {
  defenseId: string;
  recordings?: Record<number, Blob>;
  // Tiêu đề tuỳ ngữ cảnh — mặc định Mock Defense; Luyện nói tiếng Anh truyền đè.
  title?: string;
  onNavigate: (page: PageType) => void;
  onRestart: () => void;
}

interface DeliveryFeedback {
  fillerWords: string;
  pace: string;
  lengthAssessment: string;
  confidence: string;
}

const DELIVERY_LABELS: Array<[keyof DeliveryFeedback, string]> = [
  ['fillerWords', 'Từ đệm'],
  ['pace', 'Tốc độ nói'],
  ['lengthAssessment', 'Độ dài câu trả lời'],
  ['confidence', 'Mức độ tự tin'],
];

function scoreColor(score: number): string {
  if (score >= 8) return 'text-green-600';
  if (score >= 5) return 'text-yellow-600';
  return 'text-red-600';
}

export function DefenseReport({ defenseId, recordings, title = 'Kết quả buổi bảo vệ thử', onNavigate, onRestart }: DefenseReportProps) {
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState('');

  // Object URL cho bản ghi từng câu (giữ ở client trong phiên) để nghe lại.
  const audioUrls = useMemo(() => {
    const map: Record<number, string> = {};
    Object.entries(recordings || {}).forEach(([k, blob]) => { map[Number(k)] = URL.createObjectURL(blob); });
    return map;
  }, [recordings]);
  useEffect(() => () => { Object.values(audioUrls).forEach((u) => URL.revokeObjectURL(u)); }, [audioUrls]);

  const loadReport = () => {
    setError('');
    defenseAPI
      .getReport(defenseId)
      .then(setReport)
      .catch(() => setError('Không tải được báo cáo. Vui lòng thử lại.'));
  };

  useEffect(() => {
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defenseId]);

  if (error) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <ErrorState onRetry={loadReport} message={error} />
        <div className="text-center mt-4">
          <Button onClick={() => onNavigate('dashboard')}>Về Dashboard</Button>
        </div>
      </div>
    );
  }
  if (!report) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <Skeleton height={220} />
        <Skeleton height={180} />
        <Skeleton height={180} />
      </div>
    );
  }

  const graded = report.questions.filter((q: any) => q.gradingStatus === 'done');

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      {/* Tổng kết */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center mb-8"
      >
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-purple-600 text-white mb-4">
          <Trophy size={26} />
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">{title}</h1>
        <p className="text-gray-500 text-sm mb-5">{report.topic || report.documentId?.name || ''}</p>
        {graded.length === 0 ? (
          <>
            <p className="text-lg font-semibold text-amber-600">Chưa có câu nào được chấm</p>
            <p className="text-sm text-gray-500 mt-2">
              Có lỗi khi gửi hoặc xử lý âm thanh — hãy thử luyện lại.
            </p>
          </>
        ) : (
          <>
            <div className={`text-5xl font-bold ${scoreColor(report.averageScore)}`}>
              {report.averageScore}<span className="text-2xl text-gray-400">/10</span>
            </div>
            <p className="text-sm text-gray-500 mt-2">
              {graded.length}/{report.totalQuestions} câu được chấm · {report.excellentCount} câu xuất sắc
            </p>
          </>
        )}
      </motion.div>

      {/* Từng câu */}
      <div className="space-y-6">
        {report.questions.map((q: any, i: number) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            className={`bg-white rounded-2xl border shadow-sm p-6 ${q.isFollowUp ? 'border-purple-100 sm:ml-6 border-l-4 border-l-purple-300' : 'border-gray-100'}`}
          >
            <div className="flex items-start justify-between gap-4 mb-3">
              <div className="min-w-0">
                {q.isFollowUp && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-purple-700 bg-purple-50 border border-purple-100 rounded-full px-2 py-0.5 mb-1">
                    ↳ Câu hỏi đào sâu{typeof q.parentIndex === 'number' ? ` (từ câu ${q.parentIndex + 1})` : ''}
                  </span>
                )}
                <h3 className="font-semibold text-gray-900">Câu {i + 1}: {q.question}</h3>
              </div>
              {q.gradingStatus === 'done' && (
                <span className={`text-xl font-bold shrink-0 ${scoreColor(q.aiScore)}`}>{q.aiScore}/10</span>
              )}
            </div>

            {/* Nghe lại bản ghi của chính mình (chỉ trong phiên — không lưu server) */}
            {audioUrls[i] && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
                  <Headphones size={13} aria-hidden="true" /> Nghe lại câu trả lời của bạn
                </span>
                <audio controls src={audioUrls[i]} className="h-9 max-w-full" />
              </div>
            )}

            {q.gradingStatus !== 'done' ? (
              <div className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>Câu này chưa chấm được (lỗi gửi hoặc xử lý âm thanh).</span>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Transcript */}
                <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-700">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 mb-1">
                    <Quote size={12} /> Bạn đã nói
                  </div>
                  {q.transcript || '(Không nghe được nội dung)'}
                </div>

                {/* Criteria bars */}
                <div className="space-y-2">
                  {(q.criteria || []).map((c: any) => (
                    <div key={c.key}>
                      <div className="flex justify-between text-xs text-gray-600 mb-0.5">
                        <span>{c.label} <span className="text-gray-400">— {c.sublabel}</span></span>
                        <span className="font-semibold">{c.score}/100</span>
                      </div>
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-purple-500 rounded-full"
                          style={{ width: `${c.score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Delivery */}
                {q.deliveryFeedback && (
                  <div className="border border-purple-100 bg-purple-50/50 rounded-lg p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-700 mb-2">
                      <Mic2 size={12} /> Cách trình bày
                    </div>
                    <dl className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                      {DELIVERY_LABELS.map(([key, label]) => (
                        <div key={key}>
                          <dt className="text-xs text-gray-500">{label}</dt>
                          <dd className="text-gray-800">{q.deliveryFeedback[key] || '—'}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                {/* Nhận xét + câu trả lời mẫu */}
                {q.aiFeedback && <p className="text-sm text-gray-700">{q.aiFeedback}</p>}
                {q.betterAnswer && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-blue-600 font-medium">Xem câu trả lời mẫu</summary>
                    <p className="mt-2 text-gray-700 bg-blue-50/50 border border-blue-100 rounded-lg p-3">{q.betterAnswer}</p>
                  </details>
                )}
              </div>
            )}
          </motion.div>
        ))}
      </div>

      {/* Hành động */}
      <div className="flex flex-wrap justify-center gap-3 mt-8">
        <Button variant="outline" onClick={onRestart} style={{ minHeight: 44 }} className="gap-1.5">
          <RotateCcw size={15} /> Luyện lại
        </Button>
        <Button onClick={() => onNavigate('dashboard')} style={{ minHeight: 44 }} className="gap-1.5 bg-gradient-to-r from-blue-600 to-purple-600">
          <LayoutDashboard size={15} /> Xem tiến bộ trên Dashboard
        </Button>
      </div>
    </div>
  );
}
