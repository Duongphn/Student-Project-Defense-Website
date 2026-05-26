import { useRef, useState, useEffect } from 'react';
import { motion, useInView } from 'motion/react';
import {
  BarChart3, FileText, MessageCircle, BookOpen, TrendingUp,
  Clock, ArrowRight, Flame, Target, Upload,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboarding, isOnboardingDone } from '@/contexts/OnboardingContext';
import { dashboardAPI } from '@/services/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Progress } from '@/app/components/ui/progress';
import { EmptyState } from '@/app/components/EmptyState';

interface DashboardProps {
  onNavigate: (page: PageType) => void;
}

const quickActions = [
  { icon: <Upload className="w-7 h-7" />, title: 'Tải tài liệu mới', description: 'Thêm PPT, PDF, hoặc video', page: 'upload' as PageType, gradient: 'from-blue-500 to-blue-600', shadow: 'shadow-blue-200' },
  { icon: <BarChart3 className="w-7 h-7" />, title: 'Xem phân tích AI', description: 'Nhận xét chi tiết từ AI', page: 'analysis' as PageType, gradient: 'from-purple-500 to-purple-600', shadow: 'shadow-purple-200' },
  { icon: <MessageCircle className="w-7 h-7" />, title: 'Luyện Q&A', description: 'Giả lập hội đồng chấm', page: 'qa' as PageType, gradient: 'from-indigo-500 to-blue-600', shadow: 'shadow-indigo-200' },
  { icon: <BookOpen className="w-7 h-7" />, title: 'Học tiếng Anh', description: 'Từ vựng chuyên ngành', page: 'english' as PageType, gradient: 'from-violet-500 to-purple-600', shadow: 'shadow-violet-200' },
];

const modeCopy = {
  thesis_defense: { topicLabel: 'Đề tài', qaTitle: 'Luyện Q&A', qaDescription: 'Giả lập hội đồng chấm', cta: 'Luyện Q&A ngay' },
  class_presentation: { topicLabel: 'Chủ đề thuyết trình', qaTitle: 'Luyện phản biện', qaDescription: 'Giảng viên & lớp học hỏi', cta: 'Luyện phản biện ngay' },
  competition: { topicLabel: 'Dự án thi', qaTitle: 'Luyện hỏi đáp cuộc thi', qaDescription: 'Ban giám khảo đặt câu hỏi', cta: 'Luyện hỏi đáp ngay' },
} as const;

const activityColor: Record<string, string> = {
  qa: 'bg-blue-500',
  upload: 'bg-purple-500',
  english: 'bg-green-500',
  login: 'bg-gray-400',
};

function FadeCard({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 20 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function Dashboard({ onNavigate }: DashboardProps) {
  const { user } = useAuth();
  const { startWelcome, startTour } = useOnboarding();
  const [stats, setStats] = useState<any>(null);
  const [scoreHistory, setScoreHistory] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || isOnboardingDone(user.id)) return;
    const justRegistered = sessionStorage.getItem('thesiscore_just_registered');
    if (justRegistered) {
      sessionStorage.removeItem('thesiscore_just_registered');
      const t = setTimeout(() => startWelcome(user.id), 600);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => startTour(user.id), 800);
    return () => clearTimeout(t);
  }, [user, startWelcome, startTour]);

  useEffect(() => {
    const load = async () => {
      try {
        const [s, h, sk, a] = await Promise.all([
          dashboardAPI.getStats(),
          dashboardAPI.getScoreHistory(),
          dashboardAPI.getSkills(),
          dashboardAPI.getActivities(),
        ]);
        setStats(s);
        setScoreHistory(h);
        setSkills(sk);
        setActivities(a);
      } catch { /* ignore */ }
      setLoading(false);
    };
    load();
  }, []);

  const skillColors = [
    { color: 'bg-green-500', textColor: 'text-green-600' },
    { color: 'bg-blue-500', textColor: 'text-blue-600' },
    { color: 'bg-purple-500', textColor: 'text-purple-600' },
    { color: 'bg-orange-500', textColor: 'text-orange-600' },
    { color: 'bg-indigo-500', textColor: 'text-indigo-600' },
  ];
  const copy = modeCopy[user?.presentationMode || 'thesis_defense'];
  const topic = user?.presentationTopic || user?.projectTitle || 'Chưa cập nhật';
  const actions = quickActions.map((action) =>
    action.page === 'qa' ? { ...action, title: copy.qaTitle, description: copy.qaDescription } : action
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Welcome banner */}
      <FadeCard>
        <div data-tour="welcome-banner" className="relative overflow-hidden bg-gradient-to-r from-blue-600 to-purple-700 rounded-2xl p-6 md:p-8 mb-8 shadow-lg shadow-blue-200">
          <div className="absolute right-0 top-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/4" />
          <div className="absolute right-16 bottom-0 w-40 h-40 bg-white/5 rounded-full translate-y-1/3" />

          <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-white mb-1">
                Xin chào, {user?.name?.split(' ').slice(-1)[0]}! 👋
              </h1>
              <p className="text-blue-100 text-sm mb-3">
                {copy.topicLabel}: <span className="font-semibold text-white">{topic}</span>
              </p>
              <div className="flex items-center gap-2 text-blue-100 text-xs">
                <Flame className="w-4 h-4 text-orange-300" />
                <span>Chuỗi luyện tập: <strong className="text-white">{user?.streak || 0} ngày liên tiếp</strong></span>
              </div>
            </div>
            <motion.button
              onClick={() => onNavigate('qa')}
              className="flex-shrink-0 flex items-center gap-2 px-5 py-2.5 bg-white/15 text-white text-sm font-semibold rounded-xl border border-white/25 hover:bg-white/25 transition-all backdrop-blur"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
            >
              {copy.cta}
              <ArrowRight size={16} />
            </motion.button>
          </div>
        </div>
      </FadeCard>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { icon: <FileText className="w-5 h-5 text-blue-600" />, label: 'Tài liệu đã tải', value: String(stats?.documents ?? 0), bg: 'bg-blue-50' },
          { icon: <BarChart3 className="w-5 h-5 text-purple-600" />, label: 'Điểm trung bình', value: String(stats?.avgScore ?? 0), bg: 'bg-purple-50' },
          { icon: <MessageCircle className="w-5 h-5 text-indigo-600" />, label: 'Lần luyện Q&A', value: String(stats?.qaCount ?? 0), bg: 'bg-indigo-50' },
          { icon: <BookOpen className="w-5 h-5 text-violet-600" />, label: 'Từ vựng đã học', value: `${stats?.vocabCount ?? 0}/${stats?.totalVocab ?? 0}`, bg: 'bg-violet-50' },
        ].map((stat, i) => (
          <FadeCard key={stat.label} delay={i * 0.08}>
            <Card className="overflow-hidden hover:shadow-md transition-shadow">
              <CardContent className="pt-5">
                {loading ? (
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="h-3 w-20 bg-gray-200 rounded animate-pulse mb-3" />
                      <div className="h-8 w-14 bg-gray-100 rounded-lg animate-pulse" />
                    </div>
                    <div className="w-10 h-10 bg-gray-100 rounded-xl animate-pulse" />
                  </div>
                ) : (
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs text-gray-500 mb-1">{stat.label}</p>
                      <p className="text-3xl font-bold text-gray-800 mb-1">{stat.value}</p>
                    </div>
                    <div className={`p-2.5 ${stat.bg} rounded-xl`}>{stat.icon}</div>
                  </div>
                )}
              </CardContent>
            </Card>
          </FadeCard>
        ))}
      </div>

      {/* Main Grid */}
      <div data-tour="progress-section" className="grid lg:grid-cols-3 gap-6 mb-8">
        {/* Score Progress Chart */}
        <FadeCard delay={0.1}>
          <Card className="lg:col-span-2 h-full">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-blue-600" />
                Tiến độ luyện tập
              </CardTitle>
              <CardDescription>Điểm AI qua các lần bảo vệ gần nhất</CardDescription>
            </CardHeader>
            <CardContent>
              {scoreHistory.length > 0 ? (
                <>
                  <div className="flex items-end gap-2 mb-5 h-28">
                    {scoreHistory.map((entry: any, i: number) => (
                      <div key={entry.date || i} className="flex-1 flex flex-col items-center gap-1">
                        <motion.div
                          className="w-full bg-gradient-to-t from-blue-600 to-purple-500 rounded-t-md relative group"
                          initial={{ height: 0 }}
                          animate={{ height: `${(entry.score / 10) * 100}%` }}
                          transition={{ duration: 0.6, delay: i * 0.1, ease: 'easeOut' }}
                        >
                          <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-xs px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                            {entry.score}/10
                          </div>
                        </motion.div>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    {scoreHistory.map((entry: any, i: number) => (
                      <div key={i} className="flex-1 text-center text-xs text-gray-400">{entry.date}</div>
                    ))}
                  </div>
                  <div className="mt-5 space-y-3 border-t pt-5">
                    {scoreHistory.slice(-3).map((entry: any, index: number) => (
                      <div key={index} className="flex items-center gap-3">
                        <span className="text-xs text-gray-500 w-12">{entry.date}</span>
                        <div className="flex-1">
                          <Progress value={entry.score * 10} className="h-2" />
                        </div>
                        <span className="text-sm font-semibold text-gray-700 w-14 text-right">{entry.score}/10</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <EmptyState
                  compact
                  icon={<TrendingUp className="w-6 h-6" />}
                  title="Chưa có dữ liệu"
                  description="Hoàn thành phiên luyện Q&A đầu tiên để thấy biểu đồ tiến bộ tại đây."
                  actionLabel="Luyện Q&A ngay"
                  onAction={() => onNavigate('qa')}
                  gradient="from-blue-500 to-indigo-600"
                />
              )}
            </CardContent>
          </Card>
        </FadeCard>

        {/* Skills */}
        <FadeCard delay={0.15}>
          <Card className="h-full">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <Target className="w-5 h-5 text-purple-600" />
                Kỹ năng
              </CardTitle>
              <CardDescription>Tập trung cải thiện mảng này</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {skills.map((skill: any, i: number) => {
                  const colors = skillColors[i % skillColors.length];
                  // hasData = false -> chưa có dữ liệu (chưa phân tích / chưa hoàn thành Q&A / chưa học từ vựng)
                  const hasData = skill.hasData !== false;
                  // skill.score là điểm trên thang 10 -> nhân 10 để ra phần trăm.
                  const pct = hasData ? Math.min(Math.round(skill.score * 10), 100) : 0;

                  return (
                    <div key={skill.name}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-sm font-medium text-gray-700">{skill.name}</span>
                        {hasData ? (
                          <span className={`text-xs font-bold ${colors.textColor}`}>{pct}%</span>
                        ) : (
                          <span className="text-[11px] font-medium text-gray-400 italic">
                            Chưa đánh giá
                          </span>
                        )}
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                        {hasData ? (
                          <motion.div
                            className={`${colors.color} h-2 rounded-full`}
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.8, delay: 0.3 + i * 0.1, ease: 'easeOut' }}
                          />
                        ) : (
                          <div className="h-2 w-full bg-[repeating-linear-gradient(45deg,_#f3f4f6_0,_#f3f4f6_4px,_#ffffff_4px,_#ffffff_8px)]" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {(() => {
                const evaluated = skills.filter((s: any) => s.hasData !== false);
                if (evaluated.length === 0) {
                  return (
                    <div className="mt-6 p-3 bg-blue-50 rounded-xl border border-blue-100">
                      <p className="text-xs text-blue-700 font-medium mb-1">💡 Bắt đầu thôi</p>
                      <p className="text-xs text-blue-600">
                        Tải tài liệu và hoàn thành 1 phiên Q&A để hệ thống chấm điểm các tiêu chí của bạn.
                      </p>
                    </div>
                  );
                }
                const weakest = Math.min(...evaluated.map((s: any) => Math.round(s.score * 10)));
                return (
                  <div className="mt-6 p-3 bg-orange-50 rounded-xl border border-orange-100">
                    <p className="text-xs text-orange-700 font-medium mb-1">💡 Gợi ý hôm nay</p>
                    <p className="text-xs text-orange-600">
                      Luyện thêm Q&A phản biện để cải thiện kỹ năng yếu nhất ({weakest}%)
                    </p>
                  </div>
                );
              })()}
            </CardContent>
          </Card>
        </FadeCard>
      </div>

      {/* Quick Actions */}
      <FadeCard delay={0.2}>
        <div data-tour="quick-actions" className="mb-8">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Truy cập nhanh</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {actions.map((action) => (
              <motion.button
                key={action.page}
                onClick={() => onNavigate(action.page)}
                className={`text-left bg-white rounded-2xl p-5 shadow-sm hover:shadow-lg hover:shadow-${action.shadow} transition-all border border-gray-100 group`}
                whileHover={{ y: -3, scale: 1.01 }}
                whileTap={{ scale: 0.97 }}
              >
                <div className={`inline-flex w-12 h-12 p-0 bg-gradient-to-br ${action.gradient} text-white rounded-xl mb-4 items-center justify-center shadow-sm group-hover:scale-110 transition-transform`}>
                  {action.icon}
                </div>
                <h3 className="text-sm font-bold text-gray-800 mb-1">{action.title}</h3>
                <p className="text-xs text-gray-500">{action.description}</p>
              </motion.button>
            ))}
          </div>
        </div>
      </FadeCard>

      {/* Recent Activity */}
      <FadeCard delay={0.25}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-gray-500" />
              Hoạt động gần đây
            </CardTitle>
          </CardHeader>
          <CardContent>
            {activities.length > 0 ? (
              <div className="space-y-0">
                {activities.map((activity: any, i: number) => (
                  <motion.div
                    key={i}
                    className="flex items-start gap-4 py-3.5 border-b border-gray-50 last:border-0 hover:bg-gray-50/50 -mx-2 px-2 rounded-lg transition-colors cursor-default"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3 + i * 0.06 }}
                  >
                    <div className={`flex-shrink-0 w-2.5 h-2.5 ${activityColor[activity.type] || 'bg-gray-400'} rounded-full mt-1.5`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-800">{activity.action}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{activity.detail}</p>
                    </div>
                    <span className="text-xs text-gray-400 flex-shrink-0 mt-0.5">{activity.time}</span>
                  </motion.div>
                ))}
              </div>
            ) : (
              <EmptyState
                compact
                icon={<Clock className="w-6 h-6" />}
                title="Chưa có hoạt động"
                description="Các hoạt động luyện tập của bạn sẽ được ghi lại tại đây."
                gradient="from-gray-400 to-gray-500"
              />
            )}
          </CardContent>
        </Card>
      </FadeCard>
    </div>
  );
}
