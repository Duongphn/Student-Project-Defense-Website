import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Reveal } from '@/app/lib/motion';
import { User, Mail, BookOpen, FileText, Save, Edit2, Camera, Award, Calendar, TrendingUp, Lock } from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth, UserProfile } from '@/contexts/AuthContext';
import { userAPI, dashboardAPI, MEDIA_BASE } from '@/services/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { notify } from '@/app/lib/notify';
import { ErrorState } from '@/app/components/ErrorState';

interface ProfilePageProps {
  onNavigate: (page: PageType) => void;
}

const levelMap = {
  basic: { label: 'Cơ bản (A1-A2)', color: 'text-green-700', bg: 'bg-green-50', border: 'border-green-200' },
  intermediate: { label: 'Trung cấp (B1-B2)', color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200' },
  advanced: { label: 'Nâng cao (C1-C2)', color: 'text-purple-700', bg: 'bg-purple-50', border: 'border-purple-200' },
};

const presentationModeMap = {
  thesis_defense: { label: 'Bảo vệ đồ án', topicLabel: 'Tên đề tài', helper: 'AI cá nhân hóa theo đề tài đồ án của bạn' },
  class_presentation: { label: 'Bài tập nhóm / Trên lớp', topicLabel: 'Chủ đề thuyết trình', helper: 'AI cá nhân hóa theo bài thuyết trình môn học' },
  competition: { label: 'Cuộc thi', topicLabel: 'Dự án thi', helper: 'AI cá nhân hóa theo pitch/demo cuộc thi' },
} as const;

// Format an ISO date into "dd/MM/yyyy" (vi-VN). Returns "—" if invalid/missing.
const formatDate = (iso?: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

type Stats = {
  documents?: number;
  avgScore?: number;
  bestScore?: number; // max của analysis + Q&A đã hoàn thành
  analysisBestScore?: number;
  analysisAvgScore?: number;
  qaBestScore?: number;
  qaAvgScore?: number;
  qaCount?: number; // chỉ session đã hoàn thành
  qaGeneratedCount?: number;
  vocabCount?: number;
  totalVocab?: number;
  streak?: number;
};

const buildAchievements = (stats: Stats | null, streakFallback: number) => {
  const streak = stats?.streak ?? streakFallback ?? 0;
  // "Kỷ lục" lấy max giữa slide analysis và Q&A đã hoàn thành. Cả hai đều phải có data.
  const analysisBest = stats?.analysisBestScore ?? 0;
  const qaBest = stats?.qaBestScore ?? 0;
  const best = Math.max(analysisBest, qaBest);
  const hasScore = analysisBest > 0 || qaBest > 0;
  const vocab = stats?.vocabCount ?? 0;
  const qa = stats?.qaCount ?? 0; // chỉ session đã hoàn thành

  // Hint giúp user hiểu kỷ lục đến từ đâu
  const scoreSource =
    analysisBest > 0 && qaBest > 0
      ? 'Phân tích + Q&A'
      : analysisBest > 0
      ? 'Phân tích slide'
      : qaBest > 0
      ? 'Q&A'
      : 'Hoàn thành 1 phiên để mở khoá';

  return [
    {
      icon: '🔥',
      label: streak > 0 ? `${streak} ngày liên tiếp` : 'Chưa có chuỗi',
      desc: 'Chuỗi luyện tập',
      color: 'from-orange-50 to-red-50',
      border: 'border-orange-200',
      empty: streak === 0,
    },
    {
      icon: '🎯',
      label: hasScore ? `Điểm ${best.toFixed(1)}/10` : 'Chưa có điểm',
      desc: scoreSource,
      color: 'from-blue-50 to-indigo-50',
      border: 'border-blue-200',
      empty: !hasScore,
    },
    {
      icon: '📚',
      label: vocab > 0 ? `${vocab} từ vựng` : 'Chưa học từ',
      desc: 'Đã học',
      color: 'from-purple-50 to-violet-50',
      border: 'border-purple-200',
      empty: vocab === 0,
    },
    {
      icon: '💬',
      label: qa > 0 ? `${qa} phiên Q&A` : 'Chưa hoàn thành Q&A',
      desc: 'Đã trả lời xong',
      color: 'from-green-50 to-teal-50',
      border: 'border-green-200',
      empty: qa === 0,
    },
  ];
};

export function ProfilePage({ onNavigate }: ProfilePageProps) {
  const { user, refreshUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);

  const handleAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file later
    if (!file) return;
    setAvatarUploading(true);
    try {
      await userAPI.uploadAvatar(file);
      await refreshUser();
      notify.success('Cập nhật ảnh đại diện thành công');
    } catch (err: any) {
      notify.error(err, 'Tải ảnh thất bại');
    } finally {
      setAvatarUploading(false);
    }
  };

  const [formData, setFormData] = useState<UserProfile>(
    user || {
      id: '',
      name: '',
      email: '',
      major: '',
      projectTitle: '',
      presentationMode: 'thesis_defense',
      presentationTopic: '',
      englishLevel: 'intermediate',
      streak: 0,
      credits: 0,
    }
  );
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const handleChangePassword = async () => {
    if (newPassword !== confirmNewPassword) {
      notify.error(null, 'Mật khẩu xác nhận không khớp');
      return;
    }
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      notify.error(null, 'Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số');
      return;
    }
    setChangingPassword(true);
    try {
      await userAPI.changePassword(currentPassword, newPassword);
      notify.success('Đổi mật khẩu thành công');
      setShowPasswordForm(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err: any) {
      notify.error(err, 'Đổi mật khẩu thất bại');
    } finally {
      setChangingPassword(false);
    }
  };

  const loadStats = () => {
    setStatsLoading(true);
    setStatsError(false);
    dashboardAPI
      .getStats()
      .then((data) => setStats(data))
      .catch(() => setStatsError(true))
      .finally(() => setStatsLoading(false));
  };

  useEffect(() => {
    loadStats();
  }, []);

  const achievements = buildAchievements(stats, user?.streak ?? 0);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await userAPI.updateProfile({
        name: formData.name,
        major: formData.major,
        projectTitle: formData.projectTitle,
        presentationMode: formData.presentationMode,
        presentationTopic: formData.presentationTopic || formData.projectTitle,
        englishLevel: formData.englishLevel,
      });
      await refreshUser();
      setIsEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      notify.success('Đã lưu hồ sơ');
    } catch (error) {
      notify.error(error, 'Không thể lưu hồ sơ. Vui lòng thử lại.');
    }
    setIsSaving(false);
  };

  const initials = formData.name
    ? formData.name.split(' ').map((w) => w[0]).slice(-2).join('')
    : 'U';

  const levelCfg = levelMap[formData.englishLevel];
  const modeCfg = presentationModeMap[formData.presentationMode || 'thesis_defense'];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <Reveal preset="fadeUp" className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 mb-1">Hồ sơ cá nhân</h1>
        <p className="text-gray-500">Quản lý thông tin tài khoản và đề tài của bạn</p>
      </Reveal>

      {saved && (
        <motion.div
          className="mb-6 p-4 bg-green-50 border border-green-200 rounded-xl text-green-700 text-sm font-medium flex items-center gap-2"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
        >
          ✅ Hồ sơ đã được cập nhật thành công!
        </motion.div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left: Profile card */}
        <Reveal preset="fadeUp" className="lg:col-span-1 space-y-5">
          {/* Avatar + basic info */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-col items-center text-center">
                {/* Avatar */}
                <div className="relative mb-4">
                  <motion.div
                    className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white text-3xl font-bold shadow-xl shadow-blue-200 overflow-hidden"
                    whileHover={{ scale: 1.05 }}
                  >
                    {user?.avatar
                      ? <img src={`${MEDIA_BASE}${user.avatar}`} alt="Avatar" className="w-full h-full object-cover" />
                      : initials}
                  </motion.div>
                  <button
                    type="button"
                    aria-label="Thay đổi ảnh đại diện"
                    disabled={avatarUploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-0 right-0 w-8 h-8 max-md:min-h-[44px] max-md:min-w-[44px] bg-white rounded-full border-2 border-gray-100 flex items-center justify-center shadow-sm hover:shadow-md transition-shadow disabled:opacity-50 tc-focus"
                  >
                    {avatarUploading
                      ? <div className="w-3.5 h-3.5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                      : <Camera size={14} className="text-gray-600" aria-hidden="true" />}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleAvatarSelect}
                  />
                </div>

                <h2 className="text-xl font-bold text-gray-800 mb-1">{formData.name || '—'}</h2>
                <p className="text-sm text-gray-500 mb-3">{formData.email || '—'}</p>

                <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold ${levelCfg.color} ${levelCfg.bg} ${levelCfg.border}`}>
                  <BookOpen size={12} />
                  {levelCfg.label}
                </div>

                <div className="w-full mt-4 pt-4 border-t border-gray-50">
                  <div className="text-left space-y-2">
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <BookOpen size={14} className="text-blue-500 flex-shrink-0" />
                      <span className="truncate">{formData.major || 'Chưa cập nhật'}</span>
                    </div>
                    <div className="flex items-start gap-2 text-sm text-gray-600">
                      <FileText size={14} className="text-purple-500 flex-shrink-0 mt-0.5" />
                      <span className="line-clamp-2 leading-relaxed">{formData.presentationTopic || formData.projectTitle || 'Chưa cập nhật'}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Calendar size={14} className="text-green-500 flex-shrink-0" />
                      <span>Tham gia: {formatDate(user?.createdAt)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Achievements */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Award className="w-5 h-5 text-yellow-500" />
                Thành tích
              </CardTitle>
            </CardHeader>
            <CardContent>
              {statsLoading ? (
                <div className="grid grid-cols-2 gap-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-center animate-pulse"
                    >
                      <div className="w-7 h-7 mx-auto mb-2 rounded-full bg-gray-200" />
                      <div className="h-3 w-16 mx-auto mb-1.5 rounded bg-gray-200" />
                      <div className="h-2.5 w-12 mx-auto rounded bg-gray-100" />
                    </div>
                  ))}
                </div>
              ) : statsError ? (
                <ErrorState onRetry={loadStats} message="Không tải được thành tích." minHeight={160} />
              ) : (
                <Reveal preset="stagger" childSelector="> *" deps={[stats]} className="grid grid-cols-2 gap-3">
                  {achievements.map((ach) => (
                    <motion.div
                      key={ach.desc}
                      className={`p-3 rounded-xl bg-gradient-to-br ${ach.color} border ${ach.border} text-center ${
                        ach.empty ? 'opacity-60 grayscale-[40%]' : ''
                      }`}
                      whileHover={!ach.empty ? { scale: 1.03 } : undefined}
                    >
                      <div className="text-2xl mb-1">{ach.icon}</div>
                      <p className="text-xs font-bold text-gray-800">{ach.label}</p>
                      <p className="text-xs text-gray-500">{ach.desc}</p>
                    </motion.div>
                  ))}
                </Reveal>
              )}
            </CardContent>
          </Card>

          {/* Stats */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="w-5 h-5 text-blue-600" />
                Thống kê
              </CardTitle>
            </CardHeader>
            <CardContent>
              {statsLoading ? (
                <div className="space-y-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center justify-between py-1.5 animate-pulse">
                      <div className="h-3.5 w-32 rounded bg-gray-100" />
                      <div className="h-3.5 w-10 rounded bg-gray-100" />
                    </div>
                  ))}
                </div>
              ) : statsError ? (
                <ErrorState onRetry={loadStats} message="Không tải được thống kê." minHeight={160} />
              ) : (
                <Reveal preset="stagger" childSelector="> *" deps={[stats]} className="space-y-3">
                  {[
                    { label: 'Tài liệu đã tải', value: String(stats?.documents ?? 0), icon: '📄' },
                    {
                      label: 'Phiên Q&A đã hoàn thành',
                      value: String(stats?.qaCount ?? 0),
                      icon: '🎯',
                    },
                    {
                      label: 'Từ vựng đã học',
                      value: stats?.totalVocab
                        ? `${stats?.vocabCount ?? 0}/${stats.totalVocab}`
                        : String(stats?.vocabCount ?? 0),
                      icon: '📚',
                    },
                    {
                      label: 'Điểm phân tích cao nhất',
                      value: stats?.analysisBestScore
                        ? `${stats.analysisBestScore.toFixed(1)}/10`
                        : 'Chưa có',
                      icon: '📊',
                    },
                    {
                      label: 'Điểm Q&A cao nhất',
                      value: stats?.qaBestScore
                        ? `${stats.qaBestScore.toFixed(1)}/10`
                        : 'Chưa có',
                      icon: '⭐',
                    },
                    {
                      label: 'Chuỗi hiện tại',
                      value: stats?.streak ? `${stats.streak} ngày` : '0 ngày',
                      icon: '🔥',
                    },
                  ].map((stat) => (
                    <div key={stat.label} className="flex items-center justify-between py-1.5">
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <span>{stat.icon}</span>
                        <span>{stat.label}</span>
                      </div>
                      <span className="text-sm font-bold text-gray-800">{stat.value}</span>
                    </div>
                  ))}
                </Reveal>
              )}
            </CardContent>
          </Card>
        </Reveal>

        {/* Right: Edit form */}
        <Reveal preset="fadeUp" className="lg:col-span-2 space-y-5">
          {/* Personal info */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <User className="w-5 h-5 text-blue-600" />
                    Thông tin cá nhân
                  </CardTitle>
                  <CardDescription>Cập nhật thông tin và cài đặt tài khoản</CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditing(!isEditing)}
                  className="flex items-center gap-2 max-md:min-h-[44px]"
                >
                  <Edit2 size={14} />
                  {isEditing ? 'Hủy' : 'Chỉnh sửa'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Họ và tên</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                    <Input
                      id="name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      disabled={!isEditing}
                      className="pl-9"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                    <Input
                      id="email"
                      type="email"
                      value={formData.email}
                      disabled
                      readOnly
                      aria-describedby="email-hint"
                      className="pl-9"
                    />
                  </div>
                  <p id="email-hint" className="text-xs text-gray-400">Email không thể thay đổi.</p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="major">Ngành học</Label>
                <Input
                  id="major"
                  value={formData.major}
                  onChange={(e) => setFormData({ ...formData, major: e.target.value })}
                  disabled={!isEditing}
                  placeholder="Ví dụ: Kinh doanh quốc tế"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="presentationMode">Chế độ thuyết trình</Label>
                <Select
                  value={formData.presentationMode || 'thesis_defense'}
                  onValueChange={(v: 'thesis_defense' | 'class_presentation') =>
                    setFormData({ ...formData, presentationMode: v })
                  }
                  disabled={!isEditing}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="thesis_defense">🎓 Bảo vệ đồ án</SelectItem>
                    <SelectItem value="class_presentation">📚 Bài tập nhóm / Trên lớp</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="englishLevel">Trình độ tiếng Anh</Label>
                <Select
                  value={formData.englishLevel}
                  onValueChange={(v: 'basic' | 'intermediate' | 'advanced') =>
                    setFormData({ ...formData, englishLevel: v })
                  }
                  disabled={!isEditing}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="basic">🌱 Cơ bản (A1-A2)</SelectItem>
                    <SelectItem value="intermediate">🌿 Trung cấp (B1-B2)</SelectItem>
                    <SelectItem value="advanced">🌳 Nâng cao (C1-C2)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {isEditing && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                >
                  <motion.button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="w-full py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold rounded-xl shadow-md shadow-blue-200 hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-70"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                  >
                    {isSaving ? (
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <Save size={16} />
                        Lưu thay đổi
                      </>
                    )}
                  </motion.button>
                </motion.div>
              )}
            </CardContent>
          </Card>

          {/* Project info */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-purple-600" />
                Thông tin thuyết trình
              </CardTitle>
              <CardDescription>{modeCfg.helper}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="projectTitle">{modeCfg.topicLabel}</Label>
                <Input
                  id="projectTitle"
                  value={formData.presentationTopic || formData.projectTitle}
                  onChange={(e) => setFormData({ ...formData, projectTitle: e.target.value, presentationTopic: e.target.value })}
                  disabled={!isEditing}
                  placeholder="Ví dụ: Phân tích chiến lược Marketing của Vinamilk..."
                />
              </div>

              {!isEditing && (formData.presentationTopic || formData.projectTitle) && (
                <div className="p-4 bg-gradient-to-r from-blue-50 to-purple-50 rounded-xl border border-blue-100">
                  <p className="text-xs text-blue-500 font-medium mb-1">AI đang cá nhân hóa theo {modeCfg.label.toLowerCase()}:</p>
                  <p className="text-sm text-gray-700 font-medium">{formData.presentationTopic || formData.projectTitle}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Security */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Bảo mật tài khoản</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                <div>
                  <p className="text-sm font-medium text-gray-700">Mật khẩu</p>
                  <p className="text-xs text-gray-400">
                    Hồ sơ cập nhật lần cuối: {formatDate(user?.updatedAt)}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setShowPasswordForm((v) => !v)} className="max-md:min-h-[44px]">
                  {showPasswordForm ? 'Hủy' : 'Đổi mật khẩu'}
                </Button>
              </div>

              {showPasswordForm && (
                <div className="mt-4 space-y-4 p-4 border border-gray-200 rounded-xl">
                  <div className="space-y-2">
                    <Label htmlFor="currentPassword">Mật khẩu hiện tại</Label>
                    <Input
                      id="currentPassword"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="newPassword">Mật khẩu mới</Label>
                    <Input
                      id="newPassword"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmNewPassword">Xác nhận mật khẩu mới</Label>
                    <Input
                      id="confirmNewPassword"
                      type="password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                  </div>
                  <Button onClick={handleChangePassword} disabled={changingPassword} className="w-full gap-2 max-md:min-h-[44px]">
                    <Lock className="w-4 h-4" />
                    {changingPassword ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </Reveal>
      </div>

      <div className="flex justify-start mt-8">
        <Button variant="outline" onClick={() => onNavigate('dashboard')} className="max-md:min-h-[44px]">← Về Dashboard</Button>
      </div>
    </div>
  );
}
