import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Upload, FileText, FileVideo, Presentation, X, CheckCircle,
  CloudUpload, AlertCircle, Eye,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';

interface UploadPageProps {
  onNavigate: (page: PageType) => void;
}

interface UploadedFile {
  id: string;
  name: string;
  type: 'ppt' | 'pdf' | 'video';
  size: string;
  uploadDate: string;
  status: 'analyzing' | 'done' | 'error';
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
};

export function UploadPage({ onNavigate }: UploadPageProps) {
  const [files, setFiles] = useState<UploadedFile[]>([
    { id: '1', name: 'Slide_BaoVe_Final.pptx', type: 'ppt', size: '4.2 MB', uploadDate: '25/01/2026', status: 'done', score: 82 },
    { id: '2', name: 'BaoCao_DoAn_v3.pdf', type: 'pdf', size: '2.8 MB', uploadDate: '24/01/2026', status: 'done', score: 78 },
    { id: '3', name: 'Video_ThuyetTrinh_Final.mp4', type: 'video', size: '125 MB', uploadDate: '23/01/2026', status: 'done', score: 75 },
  ]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  const simulateUpload = async (type: 'ppt' | 'pdf' | 'video') => {
    const id = Date.now().toString();
    const ext = type === 'ppt' ? 'pptx' : type === 'pdf' ? 'pdf' : 'mp4';
    const names: Record<string, string> = { ppt: 'New_Slide.pptx', pdf: 'New_Report.pdf', video: 'New_Video.mp4' };

    const newFile: UploadedFile = {
      id,
      name: names[type],
      type,
      size: '1.5 MB',
      uploadDate: new Date().toLocaleDateString('vi-VN'),
      status: 'analyzing',
    };
    setFiles((prev) => [newFile, ...prev]);
    setUploadingId(id);

    await new Promise((r) => setTimeout(r, 2500));
    setFiles((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, status: 'done', score: Math.floor(Math.random() * 20) + 70 } : f
      )
    );
    setUploadingId(null);
  };

  const handleDelete = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 mb-1">Tải tài liệu bảo vệ</h1>
        <p className="text-gray-500">Upload slide, báo cáo và video để AI phân tích chi tiết</p>
      </div>

      {/* Upload cards */}
      <div className="grid md:grid-cols-3 gap-5 mb-8">
        {(Object.entries(fileTypeConfig) as [keyof typeof fileTypeConfig, typeof fileTypeConfig.ppt][]).map(([type, cfg]) => (
          <motion.div
            key={type}
            className={`bg-white rounded-2xl border-2 ${cfg.border} p-6 text-center group hover:shadow-lg transition-all cursor-pointer relative overflow-hidden`}
            whileHover={{ y: -4, scale: 1.01 }}
            onClick={() => simulateUpload(type)}
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${cfg.gradient} opacity-0 group-hover:opacity-5 transition-opacity`} />
            <div className={`w-16 h-16 ${cfg.bg} rounded-2xl flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform`}>
              <span className={cfg.color}>{cfg.icon}</span>
            </div>
            <h3 className="font-bold text-gray-800 mb-1">{cfg.label}</h3>
            <p className="text-sm text-gray-500 mb-4">{cfg.desc}</p>
            <div className={`inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r ${cfg.gradient} text-white text-sm font-semibold rounded-lg shadow-sm`}>
              <Upload size={15} />
              Chọn file
            </div>
          </motion.div>
        ))}
      </div>

      {/* Drag & Drop zone */}
      <motion.div
        ref={dropRef}
        className={`mb-8 rounded-2xl border-2 border-dashed transition-all duration-300 ${
          isDragging ? 'border-blue-500 bg-blue-50 scale-[1.01]' : 'border-gray-200 bg-gray-50/50 hover:border-blue-300 hover:bg-blue-50/30'
        }`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => { e.preventDefault(); setIsDragging(false); simulateUpload('ppt'); }}
        whileHover={{ scale: 1.005 }}
      >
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
            Hỗ trợ: PPT, PPTX, PDF, MP4, AVI, MOV · Tối đa 500 MB
          </p>
        </div>
      </motion.div>

      {/* File list */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            Tài liệu đã tải lên
            <span className="ml-1 text-base font-normal text-gray-400">({files.length})</span>
          </CardTitle>
          <CardDescription>Quản lý và xem phân tích AI cho từng file</CardDescription>
        </CardHeader>
        <CardContent>
          <AnimatePresence>
            {files.length === 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-16"
              >
                <CloudUpload className="w-16 h-16 text-gray-200 mx-auto mb-4" />
                <p className="text-gray-400 font-medium">Chưa có tài liệu nào</p>
                <p className="text-sm text-gray-300 mt-1">Tải lên file để bắt đầu phân tích</p>
              </motion.div>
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
                      className="flex items-center gap-4 p-4 bg-gray-50/70 rounded-xl border border-gray-100 hover:bg-white hover:shadow-sm transition-all group"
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
                            Đang phân tích...
                          </div>
                        ) : file.status === 'done' ? (
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1.5 text-green-600 text-sm font-medium">
                              <CheckCircle className="w-4 h-4" />
                              Đã phân tích
                            </div>
                            {file.score && (
                              <span className={`text-sm font-bold px-2 py-0.5 rounded-lg ${file.score >= 80 ? 'bg-green-50 text-green-700' : file.score >= 65 ? 'bg-yellow-50 text-yellow-700' : 'bg-red-50 text-red-600'}`}>
                                {file.score}/100
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-red-500 text-sm">
                            <AlertCircle className="w-4 h-4" />
                            Lỗi
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button variant="outline" size="sm" onClick={() => onNavigate('analysis')} className="flex items-center gap-1.5 text-xs">
                          <Eye size={13} />
                          Chi tiết
                        </Button>
                        <button
                          onClick={() => handleDelete(file.id)}
                          className="p-2 hover:bg-red-50 text-gray-400 hover:text-red-500 rounded-lg transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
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
        <Button variant="outline" onClick={() => onNavigate('dashboard')}>← Về Dashboard</Button>
        <Button
          onClick={() => onNavigate('analysis')}
          className="bg-gradient-to-r from-blue-600 to-purple-600 flex items-center gap-2"
          disabled={files.filter((f) => f.status === 'done').length === 0}
        >
          Xem phân tích AI
          <Eye size={16} />
        </Button>
      </div>
    </div>
  );
}
