import { useRef } from 'react';
import { motion, useInView } from 'motion/react';
import {
  BarChart3, FileText, MessageCircle, BookOpen, TrendingUp,
  Clock, ArrowRight, Flame, Target, Upload,
} from 'lucide-react';
import { PageType, UserProfile } from '@/app/App';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Progress } from '@/app/components/ui/progress';

interface DashboardProps {
  onNavigate: (page: PageType) => void;
  userProfile: UserProfile | null;
}

const scoreHistory = [
  { date: '20/01', score: 6.5 },
  { date: '22/01', score: 7.0 },
  { date: '25/01', score: 7.5 },
  { date: '27/01', score: 7.8 },
  { date: '30/01', score: 8.2 },
  { date: '02/02', score: 8.5 },
];

const quickActions = [
  { icon: <Upload className="w-7 h-7" />, title: 'Tải tài liệu mới', description: 'Thêm PPT, PDF, hoặc video', page: 'upload' as PageType, gradient: 'from-blue-500 to-blue-600', shadow: 'shadow-blue-200' },
  { icon: <BarChart3 className="w-7 h-7" />, title: 'Xem phân tích AI', description: 'Nhận xét chi tiết từ AI', page: 'analysis' as PageType, gradient: 'from-purple-500 to-purple-600', shadow: 'shadow-purple-200' },
  { icon: <MessageCircle className="w-7 h-7" />, title: 'Luyện Q&A', description: 'Giả lập hội đồng chấm', page: 'qa' as PageType, gradient: 'from-indigo-500 to-blue-600', shadow: 'shadow-indigo-200' },
  { icon: <BookOpen className="w-7 h-7" />, title: 'Học tiếng Anh', description: 'Từ vựng chuyên ngành', page: 'english' as PageType, gradient: 'from-violet-500 to-purple-600', shadow: 'shadow-violet-200' },
];

const activities = [
  { time: '2 giờ trước', action: 'Hoàn thành bài luyện Q&A', detail: 'Điểm: 8.5/10 · +0.3 cải thiện', type: 'qa' },
  { time: '1 ngày trước', action: 'Tải lên video thuyết trình', detail: 'AI đã phân tích xong · 15p 32s', type: 'upload' },
  { time: '2 ngày trước', action: 'Học 15 từ vựng mới', detail: 'Tiếng Anh chuyên ngành CNTT', type: 'english' },
  { time: '3 ngày trước', action: 'Cập nhật slide PPT', detail: '30 slides đã được phân tích', type: 'upload' },
  { time: '4 ngày trước', action: 'Luyện Q&A lần 11', detail: 'Điểm: 8.0/10', type: 'qa' },
];

const activityColor: Record<string, string> = {
  qa: 'bg-blue-500',
  upload: 'bg-purple-500',
  english: 'bg-green-500',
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

export function Dashboard({ onNavigate, userProfile }: DashboardProps) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Welcome banner */}
      <FadeCard>
        <div className="relative overflow-hidden bg-gradient-to-r from-blue-600 to-purple-700 rounded-2xl p-6 md:p-8 mb-8 shadow-lg shadow-blue-200">
          <div className="absolute right-0 top-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/4" />
          <div className="absolute right-16 bottom-0 w-40 h-40 bg-white/5 rounded-full translate-y-1/3" />

          <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-white mb-1">
                Xin chào, {userProfile?.name?.split(' ').slice(-1)[0]}! 👋
              </h1>
              <p className="text-blue-100 text-sm mb-3">
                Đề tài: <span className="font-semibold text-white">{userProfile?.projectTitle}</span>
              </p>
              <div className="flex items-center gap-2 text-blue-100 text-xs">
                <Flame className="w-4 h-4 text-orange-300" />
                <span>Chuỗi luyện tập: <strong className="text-white">7 ngày liên tiếp</strong></span>
              </div>
            </div>
            <motion.button
              onClick={() => onNavigate('qa')}
              className="flex-shrink-0 flex items-center gap-2 px-5 py-2.5 bg-white/15 text-white text-sm font-semibold rounded-xl border border-white/25 hover:bg-white/25 transition-all backdrop-blur"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
            >
              Luyện Q&A ngay
              <ArrowRight size={16} />
            </motion.button>
          </div>
        </div>
      </FadeCard>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { icon: <FileText className="w-5 h-5 text-blue-600" />, label: 'Tài liệu đã tải', value: '5', bg: 'bg-blue-50', trend: '+1 tuần này' },
          { icon: <BarChart3 className="w-5 h-5 text-purple-600" />, label: 'Điểm trung bình', value: '8.2', bg: 'bg-purple-50', trend: '+0.7 tháng này' },
          { icon: <MessageCircle className="w-5 h-5 text-indigo-600" />, label: 'Lần luyện Q&A', value: '12', bg: 'bg-indigo-50', trend: '+3 tuần này' },
          { icon: <BookOpen className="w-5 h-5 text-violet-600" />, label: 'Từ vựng đã học', value: '48', bg: 'bg-violet-50', trend: '+15 tuần này' },
        ].map((stat, i) => (
          <FadeCard key={stat.label} delay={i * 0.08}>
            <Card className="overflow-hidden hover:shadow-md transition-shadow">
              <CardContent className="pt-5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs text-gray-500 mb-1">{stat.label}</p>
                    <p className="text-3xl font-bold text-gray-800 mb-1">{stat.value}</p>
                    <p className="text-xs text-green-600 font-medium flex items-center gap-1">
                      <TrendingUp size={10} /> {stat.trend}
                    </p>
                  </div>
                  <div className={`p-2.5 ${stat.bg} rounded-xl`}>{stat.icon}</div>
                </div>
              </CardContent>
            </Card>
          </FadeCard>
        ))}
      </div>

      {/* Main Grid */}
      <div className="grid lg:grid-cols-3 gap-6 mb-8">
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
              {/* Mini bar chart */}
              <div className="flex items-end gap-2 mb-5 h-28">
                {scoreHistory.map((entry, i) => (
                  <div key={entry.date} className="flex-1 flex flex-col items-center gap-1">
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
                {scoreHistory.map((entry) => (
                  <div key={entry.date} className="flex-1 text-center text-xs text-gray-400">{entry.date}</div>
                ))}
              </div>

              <div className="mt-5 space-y-3 border-t pt-5">
                {scoreHistory.slice(-3).map((entry, index) => (
                  <div key={entry.date} className="flex items-center gap-3">
                    <span className="text-xs text-gray-500 w-12">{entry.date}</span>
                    <div className="flex-1">
                      <Progress value={entry.score * 10} className="h-2" />
                    </div>
                    <span className="text-sm font-semibold text-gray-700 w-14 text-right">{entry.score}/10</span>
                  </div>
                ))}
              </div>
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
                {[
                  { label: 'Nội dung', score: 85, color: 'bg-green-500', textColor: 'text-green-600' },
                  { label: 'Slide PPT', score: 72, color: 'bg-blue-500', textColor: 'text-blue-600' },
                  { label: 'Tiếng Anh', score: 65, color: 'bg-purple-500', textColor: 'text-purple-600' },
                  { label: 'Phản biện', score: 60, color: 'bg-orange-500', textColor: 'text-orange-600' },
                  { label: 'Phong thái', score: 78, color: 'bg-indigo-500', textColor: 'text-indigo-600' },
                ].map((skill, i) => (
                  <div key={skill.label}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-sm font-medium text-gray-700">{skill.label}</span>
                      <span className={`text-xs font-bold ${skill.textColor}`}>{skill.score}%</span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-2">
                      <motion.div
                        className={`${skill.color} h-2 rounded-full`}
                        initial={{ width: 0 }}
                        animate={{ width: `${skill.score}%` }}
                        transition={{ duration: 0.8, delay: 0.3 + i * 0.1, ease: 'easeOut' }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 p-3 bg-orange-50 rounded-xl border border-orange-100">
                <p className="text-xs text-orange-700 font-medium mb-1">💡 Gợi ý hôm nay</p>
                <p className="text-xs text-orange-600">Luyện thêm Q&A phản biện để cải thiện kỹ năng yếu nhất (60%)</p>
              </div>
            </CardContent>
          </Card>
        </FadeCard>
      </div>

      {/* Quick Actions */}
      <FadeCard delay={0.2}>
        <div className="mb-8">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Truy cập nhanh</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {quickActions.map((action) => (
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
            <div className="space-y-0">
              {activities.map((activity, i) => (
                <motion.div
                  key={i}
                  className="flex items-start gap-4 py-3.5 border-b border-gray-50 last:border-0 hover:bg-gray-50/50 -mx-2 px-2 rounded-lg transition-colors cursor-default"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3 + i * 0.06 }}
                >
                  <div className={`flex-shrink-0 w-2.5 h-2.5 ${activityColor[activity.type]} rounded-full mt-1.5`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800">{activity.action}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{activity.detail}</p>
                  </div>
                  <span className="text-xs text-gray-400 flex-shrink-0 mt-0.5">{activity.time}</span>
                </motion.div>
              ))}
            </div>
          </CardContent>
        </Card>
      </FadeCard>
    </div>
  );
}
