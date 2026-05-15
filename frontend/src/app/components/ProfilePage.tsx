import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { User, Mail, BookOpen, FileText, Save, Edit2, Camera, Award, Calendar, TrendingUp } from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth, UserProfile } from '@/contexts/AuthContext';
import { userAPI, dashboardAPI } from '@/services/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';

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

const achievements = [
  { icon: '🔥', label: '7 ngày liên tiếp', desc: 'Chuỗi luyện tập', color: 'from-orange-50 to-red-50', border: 'border-orange-200' },
  { icon: '🎯', label: 'Điểm 8.5/10', desc: 'Kỷ lục cá nhân', color: 'from-blue-50 to-indigo-50', border: 'border-blue-200' },
  { icon: '📚', label: '48 từ vựng', desc: 'Đã học', color: 'from-purple-50 to-violet-50', border: 'border-purple-200' },
  { icon: '💬', label: '12 lần Q&A', desc: 'Luyện tập', color: 'from-green-50 to-teal-50', border: 'border-green-200' },
];

export function ProfilePage({ onNavigate }: ProfilePageProps) {
  const { user, refreshUser } = useAuth();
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
    }
  );
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    dashboardAPI.getStats().then(setStats).catch(() => {});
  }, []);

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
    } catch { /* ignore */ }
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
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 mb-1">Hồ sơ cá nhân</h1>
        <p className="text-gray-500">Quản lý thông tin tài khoản và đề tài của bạn</p>
      </div>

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
        <div className="lg:col-span-1 space-y-5">
          {/* Avatar + basic info */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-col items-center text-center">
                {/* Avatar */}
                <div className="relative mb-4">
                  <motion.div
                    className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white text-3xl font-bold shadow-xl shadow-blue-200"
                    whileHover={{ scale: 1.05 }}
                  >
                    {initials}
                  </motion.div>
                  <button className="absolute bottom-0 right-0 w-8 h-8 bg-white rounded-full border-2 border-gray-100 flex items-center justify-center shadow-sm hover:shadow-md transition-shadow">
                    <Camera size={14} className="text-gray-600" />
                  </button>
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
                      <span>Tham gia: 15/01/2026</span>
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
              <div className="grid grid-cols-2 gap-3">
                {achievements.map((ach) => (
                  <motion.div
                    key={ach.label}
                    className={`p-3 rounded-xl bg-gradient-to-br ${ach.color} border ${ach.border} text-center`}
                    whileHover={{ scale: 1.03 }}
                  >
                    <div className="text-2xl mb-1">{ach.icon}</div>
                    <p className="text-xs font-bold text-gray-800">{ach.label}</p>
                    <p className="text-xs text-gray-500">{ach.desc}</p>
                  </motion.div>
                ))}
              </div>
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
              <div className="space-y-3">
                {[
                  { label: 'Tài liệu đã tải', value: String(stats?.documents ?? 0), icon: '📄' },
                  { label: 'Lần luyện Q&A', value: String(stats?.qaCount ?? 0), icon: '🎯' },
                  { label: 'Từ vựng đã học', value: String(stats?.vocabCount ?? 0), icon: '📚' },
                  { label: 'Điểm cao nhất', value: `${stats?.bestScore ?? 0}/10`, icon: '⭐' },
                ].map((stat) => (
                  <div key={stat.label} className="flex items-center justify-between py-1.5">
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <span>{stat.icon}</span>
                      <span>{stat.label}</span>
                    </div>
                    <span className="text-sm font-bold text-gray-800">{stat.value}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Edit form */}
        <div className="lg:col-span-2 space-y-5">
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
                  className="flex items-center gap-2"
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
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      disabled={!isEditing}
                      className="pl-9"
                    />
                  </div>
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
                  onValueChange={(v: 'thesis_defense' | 'class_presentation' | 'competition') =>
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
                    <SelectItem value="competition">🏆 Cuộc thi</SelectItem>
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
                  <p className="text-xs text-gray-400">Cập nhật lần cuối: 15/01/2026</p>
                </div>
                <Button variant="outline" size="sm">Đổi mật khẩu</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex justify-start mt-8">
        <Button variant="outline" onClick={() => onNavigate('dashboard')}>← Về Dashboard</Button>
      </div>
    </div>
  );
}
