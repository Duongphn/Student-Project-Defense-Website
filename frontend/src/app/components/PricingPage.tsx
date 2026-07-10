import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Reveal } from '@/app/lib/motion';
import {
  Zap, Sparkles, BookOpen, Award, Users, Check, ArrowRight,
  FileText, Mic, MessageSquare, ClipboardCheck, Upload as UploadIcon,
  ChevronDown, ShieldCheck,
} from 'lucide-react';
import type { PageType } from '@/app/App';
import type { UserProfile } from '@/contexts/AuthContext';
import { PaymentModal } from './PaymentModal';

interface PricingPageProps {
  onNavigate: (page: PageType) => void;
  isLoggedIn: boolean;
  user: UserProfile | null;
}

const vnd = (n: number) => n.toLocaleString('vi-VN');

type Tier = {
  id: 'starter' | 'fast' | 'standard' | 'student-pro' | 'group';
  starterOnly?: boolean;
  big?: boolean;
  name: string;
  tag?: string;
  badge?: string;
  priceLabel: number | string;
  priceSub?: string;
  credits: number;
  perCredit?: number;
  description: string;
  features: string[];
  cta: string;
  Icon: typeof Zap;
};

const tiers: Tier[] = [
  {
    id: 'starter',
    starterOnly: true,
    name: 'Trải nghiệm',
    tag: 'Starter Pack',
    priceLabel: 'Miễn phí',
    priceSub: 'Khi tạo tài khoản mới',
    credits: 10,
    description:
      'Tự động kích hoạt cho mọi tài khoản mới — dùng thử AI phân tích, Q&A và học từ vựng trước khi nạp tiền.',
    features: [
      '1 lần AI phân tích slide / report',
      '1 phiên Q&A 5 câu hỏi mẫu',
      'Học 10 từ vựng chuyên ngành',
    ],
    cta: 'Tự động được tặng',
    Icon: Sparkles,
  },
  {
    id: 'fast',
    name: 'Cấp Tốc',
    priceLabel: 39000,
    credits: 15,
    perCredit: 2600,
    description:
      'Cho 1 buổi luyện tập gấp — đủ cho 1 lần phân tích slide + 1 phiên Q&A trước hôm bảo vệ.',
    features: [
      '15 credits',
      'AI phân tích nội dung + slide',
      '1 phiên Mock Defense bằng giọng nói',
    ],
    cta: 'Mua gói Cấp Tốc',
    Icon: Zap,
  },
  {
    id: 'standard',
    name: 'Tiêu Chuẩn',
    priceLabel: 59000,
    credits: 30,
    perCredit: 1967,
    badge: 'Phổ biến cho cá nhân',
    description:
      'Cho cả tuần ôn bảo vệ — 3 lần phân tích slide, 3 phiên Q&A và 20 từ vựng tiếng Anh chuyên ngành.',
    features: [
      '30 credits',
      'Tất cả tính năng AI',
      'Lưu lịch sử phân tích 30 ngày',
    ],
    cta: 'Mua gói Tiêu Chuẩn',
    Icon: BookOpen,
  },
  {
    id: 'student-pro',
    name: 'Student Pro',
    priceLabel: 149000,
    credits: 120,
    perCredit: 1242,
    badge: 'Tiết kiệm 52%',
    description:
      'Cho cả kỳ đồ án tốt nghiệp — đủ cho 8 lần luyện tập đầy đủ với phân tích video + Q&A nâng cao.',
    features: [
      '120 credits',
      'Phân tích video thuyết trình',
      'Q&A nâng cao theo hội đồng',
      'AI chấm điểm theo Rubric',
      'Lưu lịch sử 6 tháng',
    ],
    cta: 'Mua gói Student Pro',
    Icon: Award,
  },
  {
    id: 'group',
    name: 'Nhóm',
    big: true,
    priceLabel: 299000,
    credits: 350,
    perCredit: 854,
    badge: 'Tốt nhất · Tiết kiệm 67%',
    description:
      'Cho nhóm 3–5 sinh viên cùng đồ án nhóm — chia sẻ credits, dashboard chung, lịch luyện tập tổng hợp.',
    features: [
      '350 credits dùng chung',
      'Tối đa 5 thành viên',
      'Dashboard nhóm + so sánh điểm',
      'Phân tích Q&A theo từng thành viên',
      'Kho dữ liệu chung của nhóm',
      'Hỗ trợ kỹ thuật ưu tiên',
    ],
    cta: 'Mua gói Nhóm',
    Icon: Users,
  },
];

// Color tokens per tier (Tailwind class strings)
const tierStyles: Record<Tier['id'], {
  cardBg: string;
  cardBorder: string;
  iconBg: string;
  iconText: string;
  chipBg: string;
  chipText: string;
  badgeBg: string;
  badgeText: string;
  ctaClass: string;
  accent: string;
}> = {
  starter: {
    cardBg: 'bg-gradient-to-br from-gray-50 to-gray-100/60',
    cardBorder: 'border border-dashed border-gray-300',
    iconBg: 'bg-white',
    iconText: 'text-gray-500',
    chipBg: 'bg-white',
    chipText: 'text-gray-600',
    badgeBg: 'bg-white border border-gray-200',
    badgeText: 'text-gray-500',
    ctaClass: 'bg-gray-100 text-gray-400 cursor-default',
    accent: 'text-gray-500',
  },
  fast: {
    cardBg: 'bg-gradient-to-b from-sky-50 to-white',
    cardBorder: 'border border-sky-100',
    iconBg: 'bg-sky-50',
    iconText: 'text-sky-600',
    chipBg: 'bg-sky-50',
    chipText: 'text-sky-700',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-700',
    ctaClass: 'bg-gradient-to-r from-sky-500 to-blue-500 text-white shadow-sky-200/60',
    accent: 'text-sky-600',
  },
  standard: {
    cardBg: 'bg-gradient-to-b from-violet-50/70 to-white',
    cardBorder: 'border border-violet-100',
    iconBg: 'bg-violet-50',
    iconText: 'text-violet-600',
    chipBg: 'bg-violet-50',
    chipText: 'text-violet-700',
    badgeBg: 'bg-violet-100',
    badgeText: 'text-violet-700',
    ctaClass: 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-violet-200/60',
    accent: 'text-violet-600',
  },
  'student-pro': {
    cardBg: 'bg-gradient-to-b from-orange-50/80 to-white',
    cardBorder: 'border border-orange-100',
    iconBg: 'bg-orange-50',
    iconText: 'text-orange-600',
    chipBg: 'bg-orange-50',
    chipText: 'text-orange-700',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-700',
    ctaClass: 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-orange-200/70',
    accent: 'text-orange-600',
  },
  group: {
    cardBg: 'bg-[linear-gradient(135deg,#1D4ED8_0%,#2563EB_45%,#6D28D9_100%)]',
    cardBorder: '',
    iconBg: 'bg-white/20 border border-white/30',
    iconText: 'text-white',
    chipBg: 'bg-white/20 border border-white/30',
    chipText: 'text-white',
    badgeBg: 'bg-white/20 border border-white/30 backdrop-blur',
    badgeText: 'text-white',
    ctaClass: 'bg-white text-blue-700 shadow-black/20',
    accent: 'text-white',
  },
};

// ─── Credit usage data ─────────────────────────────────────────────────────
const usageRows: Array<{
  feat: string;
  desc: string;
  cost: number;
  unit: string;
  Icon: typeof Zap;
  tintBg: string;
  tintFg: string;
}> = [
  {
    feat: 'Upload Slide / Report / Video',
    desc: 'Lưu vào kho dữ liệu cá nhân hoặc kho chung của nhóm.',
    cost: 0,
    unit: 'Miễn phí',
    Icon: UploadIcon,
    tintBg: 'bg-emerald-50',
    tintFg: 'text-emerald-600',
  },
  {
    feat: 'Phân tích Slide / Report',
    desc: 'AI trích xuất luận điểm cốt lõi, sơ đồ tư duy và các điểm logic còn yếu trong bài.',
    cost: 2,
    unit: '/ file',
    Icon: FileText,
    tintBg: 'bg-blue-50',
    tintFg: 'text-blue-600',
  },
  {
    feat: 'Học từ vựng chuyên ngành & Mẫu câu kỹ năng thuyết trình',
    desc: 'Mở khoá kho từ vựng theo môn học và bộ cấu trúc câu "kinh điển" để bảo vệ luận điểm.',
    cost: 1,
    unit: '/ chủ đề',
    Icon: BookOpen,
    tintBg: 'bg-green-50',
    tintFg: 'text-green-600',
  },
  {
    feat: 'Tạo câu hỏi phản biện (Text)',
    desc: 'AI đóng vai hội đồng giám khảo, tự sinh 5 câu hỏi xoáy sâu vào điểm yếu của Slide/Report.',
    cost: 3,
    unit: '/ bộ 5 câu',
    Icon: MessageSquare,
    tintBg: 'bg-indigo-50',
    tintFg: 'text-indigo-600',
  },
  {
    feat: 'Mock Defense & Q&A bằng Voice',
    desc: 'AI hỏi 3 câu bám sát tài liệu rồi hỏi đào sâu theo câu trả lời của bạn — trả lời bằng giọng nói realtime.',
    cost: 5,
    unit: '/ phiên (3 câu gốc + đào sâu)',
    Icon: Mic,
    tintBg: 'bg-violet-50',
    tintFg: 'text-violet-600',
  },
  {
    feat: 'Luyện nói tiếng Anh theo chủ đề',
    desc: 'AI đặt câu hỏi tiếng Anh theo chủ đề luyện tập, chấm nội dung lẫn cách trình bày từng câu nói.',
    cost: 3,
    unit: '/ buổi luyện',
    Icon: Mic,
    tintBg: 'bg-teal-50',
    tintFg: 'text-teal-600',
  },
  {
    feat: 'Phân tích tiến bộ sâu bằng AI',
    desc: 'AI tổng hợp toàn bộ lịch sử luyện tập và đề xuất lộ trình cải thiện trên Dashboard.',
    cost: 1,
    unit: '/ lần',
    Icon: Sparkles,
    tintBg: 'bg-purple-50',
    tintFg: 'text-purple-600',
  },
  {
    feat: 'AI chấm điểm theo Rubric chuyên ngành',
    desc: 'Đánh giá từng câu trả lời theo thang điểm chuẩn — đã gồm trong giá phiên Q&A / Mock Defense / Luyện nói.',
    cost: 0,
    unit: 'Đã gồm trong phiên',
    Icon: ClipboardCheck,
    tintBg: 'bg-orange-50',
    tintFg: 'text-orange-600',
  },
];

const faqs = [
  {
    q: 'Credits có hết hạn không?',
    a: 'Không — credits không có thời gian hết hạn. Số credits bạn nạp sẽ luôn còn trong tài khoản cho đến khi dùng hết.',
  },
  {
    q: 'Mình có thể mua nhiều gói cùng lúc không?',
    a: 'Được — credits từ các gói khác nhau sẽ cộng dồn vào số dư và dùng chung, không phân biệt gói nào.',
  },
  {
    q: 'Gói Trải nghiệm 10 credits có thể mua thêm không?',
    a: 'Không. Starter Pack là quà tặng tự động cho tài khoản mới và chỉ kích hoạt 1 lần. Khi cần thêm, bạn vào danh mục Nạp tiền để chọn 1 trong 4 gói trả phí.',
  },
  {
    q: 'Thanh toán thế nào?',
    a: 'Hỗ trợ Momo, VNPay, chuyển khoản ngân hàng và Visa/Mastercard. Hoá đơn VAT có thể yêu cầu sau khi mua.',
  },
  {
    q: 'Gói Nhóm chia sẻ credits như thế nào?',
    a: 'Người mua tạo nhóm và mời tối đa 5 thành viên qua email. Tất cả thành viên dùng chung số dư; chủ nhóm thấy được lịch sử sử dụng theo từng người.',
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────
export function PricingPage({ onNavigate, isLoggedIn, user }: PricingPageProps) {
  // Logged-in users land directly on "topup" mode (no Starter Pack shown).
  // Guests see landing mode with Starter Pack banner + tier.
  const [view, setView] = useState<'landing' | 'topup'>(isLoggedIn ? 'topup' : 'landing');
  const isInApp = view === 'topup';
  const [buyTier, setBuyTier] = useState<Tier | null>(null);

  const visibleTiers = useMemo(
    () => tiers.filter((t) => (isInApp ? !t.starterOnly : true)),
    [isInApp],
  );

  const handleBuy = (tier: Tier) => {
    if (tier.starterOnly) return;
    if (!isLoggedIn) {
      onNavigate('login');
      return;
    }
    setBuyTier(tier);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FAFAFE] via-white to-white">
      {/* ─── Hero ───────────────────────────── */}
      <section className="relative overflow-hidden px-6 pt-20 pb-12 text-center">
        <div
          className="pointer-events-none absolute -top-10 left-[12%] h-[360px] w-[360px] rounded-full blur-3xl"
          style={{ background: 'rgba(96,165,250,.18)' }}
        />
        <div
          className="pointer-events-none absolute top-[5%] right-[8%] h-[320px] w-[320px] rounded-full blur-3xl"
          style={{ background: 'rgba(168,85,247,.16)' }}
        />

        <div className="relative mx-auto max-w-3xl">
          {/* View toggle (only for logged-in users so they can preview landing if they want) */}
          {isLoggedIn && (
            <div className="mb-5 inline-flex rounded-full border border-gray-200 bg-white/80 p-1 text-xs font-semibold backdrop-blur">
              <button
                onClick={() => setView('topup')}
                aria-pressed={isInApp}
                className={`rounded-full px-3.5 py-1.5 transition ${
                  isInApp ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Nạp tiền
              </button>
              <button
                onClick={() => setView('landing')}
                aria-pressed={!isInApp}
                className={`rounded-full px-3.5 py-1.5 transition ${
                  !isInApp ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Bảng giá đầy đủ
              </button>
            </div>
          )}

          <span className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-700">
            <Zap size={13} />
            {isInApp
              ? `Số dư hiện tại: ${(user?.credits ?? 0).toLocaleString('vi-VN')} credits · Thanh toán an toàn`
              : 'Bảng giá đơn giản · Trả theo nhu cầu'}
          </span>

          <h1 className="m-0 mb-3 text-[44px] font-extrabold leading-[1.1] tracking-tight text-gray-900 sm:text-[52px]">
            {isInApp ? 'Chọn gói credits ' : 'Trả đúng theo '}
            <span className="bg-gradient-to-r from-blue-600 via-violet-600 to-purple-600 bg-clip-text text-transparent">
              {isInApp ? 'phù hợp với bạn' : 'nhu cầu luyện tập'}
            </span>
          </h1>
          <p className="mx-auto max-w-2xl text-[16.5px] leading-relaxed text-gray-500">
            {isInApp
              ? 'Nạp credits một lần, dùng dần cho phân tích AI, Q&A và học từ vựng tiếng Anh. Không phí ẩn, không tự động gia hạn.'
              : 'Không gói đăng ký hàng tháng. Bạn chỉ trả khi cần, đúng số credits cần dùng cho buổi luyện tập sắp tới.'}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-gray-400">
            {['Thanh toán Momo · VNPay · Banking', 'Không tự động gia hạn', 'Hoàn tiền trong 7 ngày'].map(
              (s) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <Check size={13} className="text-emerald-500" />
                  {s}
                </span>
              ),
            )}
          </div>
        </div>
      </section>

      {/* ─── Starter banner (landing only) ──── */}
      {!isInApp && (
        <section className="mx-auto mb-10 max-w-5xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="flex items-center gap-4 rounded-2xl border border-dashed border-emerald-300 bg-gradient-to-r from-emerald-50 to-green-50/80 p-5"
          >
            <div className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-xl bg-emerald-500 text-white shadow-md shadow-emerald-500/30">
              <Sparkles size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[14.5px] font-bold text-emerald-900">
                Tài khoản mới được tặng 10 credits miễn phí · Starter Pack
              </p>
              <p className="mt-0.5 text-[13px] leading-snug text-emerald-700">
                Tự động kích hoạt khi bạn đăng nhập lần đầu — đủ trải nghiệm 1
                lần AI + 1 phiên Q&A trước khi quyết định nạp credits.
              </p>
            </div>
            <button
              onClick={() => onNavigate('register')}
              className="hidden whitespace-nowrap rounded-xl bg-emerald-500 px-5 py-2.5 text-[13px] font-bold text-white shadow-lg shadow-emerald-500/30 transition hover:scale-[1.03] sm:inline-flex"
            >
              Đăng ký miễn phí →
            </button>
          </motion.div>
        </section>
      )}

      {/* ─── Balance card (topup mode) ────────── */}
      {isInApp && (
        <section className="mx-auto mb-10 max-w-5xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="relative overflow-hidden rounded-3xl border border-amber-100 bg-gradient-to-br from-amber-50 via-orange-50/60 to-white px-7 py-6 shadow-[0_18px_40px_-22px_rgba(234,88,12,.35)]"
          >
            <div
              className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full"
              style={{ background: 'radial-gradient(circle, rgba(251,146,60,.25) 0%, transparent 70%)' }}
            />
            <div className="relative flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="grid h-14 w-14 flex-shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-orange-300/40">
                  <Zap size={26} className="fill-white" />
                </div>
                <div>
                  <p className="m-0 text-[11.5px] font-bold uppercase tracking-wider text-amber-700/80">
                    Số dư hiện tại
                  </p>
                  <p className="m-0 mt-0.5 flex items-baseline gap-1.5">
                    <span className="text-[36px] font-extrabold leading-none tracking-tight text-gray-900">
                      {(user?.credits ?? 0).toLocaleString('vi-VN')}
                    </span>
                    <span className="text-[15px] font-bold text-amber-700">credits</span>
                  </p>
                  <p className="m-0 mt-1 text-[12.5px] text-gray-500">
                    Đủ cho khoảng{' '}
                    <span className="font-semibold text-gray-700">
                      {Math.floor((user?.credits ?? 0) / 2)} lần phân tích slide
                    </span>{' '}
                    hoặc{' '}
                    <span className="font-semibold text-gray-700">
                      {Math.floor((user?.credits ?? 0) / 5)} phiên Mock Defense
                    </span>
                    .
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 self-stretch sm:self-auto">
                <button
                  onClick={() => onNavigate('profile')}
                  className="rounded-xl border border-amber-200 bg-white px-4 py-2.5 text-[13px] font-semibold text-amber-700 transition hover:bg-amber-50"
                >
                  Lịch sử dùng
                </button>
                <a
                  href="#tier-grid"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-[13px] font-bold text-white shadow-md shadow-orange-300/40 transition hover:scale-[1.03]"
                >
                  Nạp thêm
                  <ArrowRight size={14} />
                </a>
              </div>
            </div>
          </motion.div>
        </section>
      )}

      {/* ─── Tier grid ─────────────────────────── */}
      <section id="tier-grid" className="mx-auto max-w-7xl px-6 pb-16">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-12">
          {visibleTiers.map((tier) => (
            <TierCard key={tier.id} tier={tier} isInApp={isInApp} onBuy={handleBuy} />
          ))}
        </div>
      </section>

      {/* ─── Credit usage table ───────────────── */}
      <Reveal as="section" preset="fadeUp" className="border-t border-gray-100 bg-gradient-to-b from-gray-50/70 to-white px-6 py-20">
        <div className="mx-auto max-w-4xl">
          <div className="mb-9 text-center">
            <h2 className="m-0 mb-2 text-[30px] font-extrabold tracking-tight text-gray-900">
              1 credit dùng được những gì?
            </h2>
            <p className="m-0 text-[15px] text-gray-500">
              Giá credits cố định cho mọi gói. Chọn gói tuỳ thuộc vào lượng bạn cần và mức giá/credit
              muốn tối ưu.
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04),_0_18px_36px_-18px_rgba(37,99,235,.12)]">
            {usageRows.map((r, i) => (
              <div
                key={r.feat}
                className={`flex items-start gap-4 px-6 py-5 ${
                  i ? 'border-t border-gray-50' : ''
                } transition hover:bg-gray-50/60`}
              >
                <div
                  className={`grid h-11 w-11 flex-shrink-0 place-items-center rounded-xl ${r.tintBg} ${r.tintFg}`}
                >
                  <r.Icon size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-[15px] font-semibold text-gray-900">{r.feat}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-gray-500">{r.desc}</p>
                </div>
                <div className="flex-shrink-0 self-center max-w-[42%] sm:max-w-none">
                  {r.cost === 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1.5 text-[12.5px] font-bold text-emerald-700">
                      <Check size={13} />
                      Miễn phí
                    </span>
                  ) : (
                    <span className="inline-flex flex-wrap items-center gap-1.5 sm:whitespace-nowrap rounded-full bg-gray-100 px-3.5 py-1.5 text-[12.5px] font-bold text-gray-800">
                      <Zap size={13} className="text-violet-600" />
                      {r.cost} credit{r.cost > 1 ? 's' : ''}{' '}
                      <span className="font-medium text-gray-500">{r.unit}</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <p className="mt-5 flex items-center justify-center gap-2 text-xs text-gray-400">
            <ShieldCheck size={14} /> Credits chỉ bị trừ khi tác vụ chạy thành công — lỗi hệ thống
            sẽ được hoàn lại tự động.
          </p>
        </div>
      </Reveal>

      {/* ─── FAQ ──────────────────────────────── */}
      <FaqSection />

      {/* ─── Bottom CTA ───────────────────────── */}
      {!isInApp && (
        <Reveal as="section" preset="fadeUp" className="px-6 pb-20 pt-6">
          <div className="relative mx-auto flex max-w-5xl flex-col items-center justify-between gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-blue-700 to-purple-700 px-10 py-10 text-white shadow-[0_30px_60px_-20px_rgba(37,99,235,.45)] sm:flex-row sm:px-12">
            <div
              className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full"
              style={{ background: 'rgba(255,255,255,.08)' }}
            />
            <div className="relative">
              <h3 className="m-0 mb-1 text-[24px] font-extrabold tracking-tight">
                Chưa chắc chọn gói nào?
              </h3>
              <p className="m-0 text-[14px] text-blue-100">
                Đăng ký để nhận 10 credits miễn phí và thử trước khi nạp.
              </p>
            </div>
            <div className="relative flex gap-3">
              <button
                onClick={() => onNavigate('register')}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-[14px] font-bold text-blue-700 shadow-lg transition hover:scale-[1.03]"
              >
                Tạo tài khoản miễn phí
                <ArrowRight size={15} />
              </button>
              <button className="rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-[14px] font-semibold text-white backdrop-blur transition hover:bg-white/20">
                Liên hệ kinh doanh
              </button>
            </div>
          </div>
        </Reveal>
      )}

      <footer className="px-6 pb-9 pt-2 text-center text-xs text-gray-400">
        © 2026 ThesisCore · Giá đã bao gồm VAT · Hỗ trợ: support@thesiscore.vn
      </footer>

      {buyTier && (
        <PaymentModal
          packageId={buyTier.id}
          packageName={buyTier.name}
          onClose={() => setBuyTier(null)}
        />
      )}
    </div>
  );
}

// ─── Tier card ────────────────────────────────────────────────────────────────
function TierCard({
  tier,
  isInApp: _isInApp,
  onBuy,
}: {
  tier: Tier;
  isInApp: boolean;
  onBuy: (tier: Tier) => void;
}) {
  const s = tierStyles[tier.id];
  const isGroup = tier.big;
  const isStarter = tier.starterOnly;
  const TierIcon = tier.Icon;

  // Group tier spans 2 cols on lg, others span 1 (or sometimes 3 to fit the 5-card layout)
  // Layout: starter (3) | fast (3) | standard (3) | student-pro (3) | group (12) when landing
  // Or topup: fast (3) | standard (3) | student-pro (3) | group (3) -> group(6) on lg
  // We use a simpler approach: each takes equal width on lg, group spans more cols.
  const span = isGroup ? 'lg:col-span-12 xl:col-span-12' : 'lg:col-span-3';

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      whileHover={!isStarter ? { y: -6 } : undefined}
      className={`group relative col-span-1 flex flex-col overflow-hidden rounded-3xl ${s.cardBg} ${s.cardBorder} ${span} ${
        isGroup
          ? 'p-8 text-white shadow-[0_30px_60px_-20px_rgba(124,58,237,.50),_0_20px_35px_-15px_rgba(37,99,235,.40)]'
          : isStarter
          ? 'p-7 shadow-none'
          : 'p-7 shadow-[0_1px_3px_rgba(15,23,42,.05),_0_14px_30px_-16px_rgba(37,99,235,.12)]'
      }`}
    >
      {/* Decorative rings for group hero card */}
      {isGroup && (
        <>
          <div
            className="pointer-events-none absolute -right-32 -top-40 h-[360px] w-[360px] rounded-full border border-white/10"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -right-12 -top-20 h-[220px] w-[220px] rounded-full border border-white/10"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -bottom-32 -left-24 h-[320px] w-[320px] rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(255,255,255,.12) 0%, transparent 70%)',
            }}
            aria-hidden
          />
        </>
      )}

      {/* Badge / Tag row */}
      <div className="relative mb-3 min-h-[22px]">
        {tier.badge && isGroup && (
          <span className="absolute right-0 top-0 inline-flex rounded-full border border-white/30 bg-white/20 px-3 py-1 text-[11.5px] font-bold text-white backdrop-blur">
            {tier.badge}
          </span>
        )}
        {tier.badge && !isGroup && (
          <span
            className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${s.badgeBg} ${s.badgeText}`}
          >
            {tier.badge}
          </span>
        )}
        {tier.tag && (
          <span className="inline-flex rounded-md border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-500">
            {tier.tag}
          </span>
        )}
      </div>

      {/* Icon + Name */}
      <div className={`relative mb-3 flex items-center gap-2.5 ${isGroup ? 'mb-4' : ''}`}>
        <div
          className={`grid place-items-center rounded-xl ${s.iconBg} ${s.iconText} ${
            isGroup ? 'h-11 w-11' : 'h-9 w-9'
          }`}
        >
          <TierIcon size={isGroup ? 22 : 17} />
        </div>
        <h3
          className={`m-0 font-extrabold tracking-tight ${
            isGroup ? 'text-[24px] text-white' : 'text-[18px] text-gray-900'
          }`}
        >
          {tier.name}
        </h3>
      </div>

      {/* Description */}
      <p
        className={`relative mb-5 text-[13.5px] leading-relaxed ${
          isGroup ? 'text-blue-100' : 'text-gray-500'
        } ${isGroup ? '' : 'min-h-[58px]'}`}
      >
        {tier.description}
      </p>

      {/* Price */}
      <div className="relative mb-5">
        {typeof tier.priceLabel === 'number' ? (
          <div className="flex items-baseline gap-1.5">
            <span
              className={`font-extrabold leading-none tracking-tight ${
                isGroup ? 'text-[54px] text-white' : 'text-[36px] text-gray-900'
              }`}
            >
              {vnd(tier.priceLabel)}
            </span>
            <span
              className={`font-bold ${
                isGroup ? 'text-[18px] text-blue-100' : 'text-[15px] text-gray-500'
              }`}
            >
              đ
            </span>
          </div>
        ) : (
          <div>
            <span className="text-[28px] font-extrabold text-gray-800">{tier.priceLabel}</span>
            {tier.priceSub && (
              <p className="mt-1 text-[12px] text-gray-400">{tier.priceSub}</p>
            )}
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold ${s.chipBg} ${s.chipText}`}
          >
            <Zap size={11} />
            {tier.credits} Credits
          </span>
          {tier.perCredit && (
            <span
              className={`font-mono text-[11.5px] ${
                isGroup ? 'text-blue-100/90' : 'text-gray-400'
              }`}
            >
              ≈ {vnd(tier.perCredit)}đ/credit
            </span>
          )}
        </div>
      </div>

      {/* Divider */}
      <div
        className={`relative mb-4 h-px ${isGroup ? 'bg-white/20' : 'bg-gray-100'}`}
        aria-hidden
      />

      {/* Features */}
      <ul
        className={`relative m-0 mb-6 flex flex-1 list-none flex-col gap-2.5 p-0 ${
          isGroup ? 'lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-2.5' : ''
        }`}
      >
        {tier.features.map((f, i) => (
          <li
            key={i}
            className={`flex items-start gap-2.5 leading-snug ${
              isGroup ? 'text-[13.5px] text-blue-50' : 'text-[12.5px] text-gray-600'
            }`}
          >
            <span
              className={`mt-0.5 grid h-4.5 w-4.5 flex-shrink-0 place-items-center rounded-full ${
                isGroup ? 'bg-white/20 text-white' : `${s.chipBg} ${s.accent}`
              }`}
              style={{ width: 18, height: 18 }}
            >
              <Check size={11} strokeWidth={3} />
            </span>
            {f}
          </li>
        ))}
      </ul>

      {/* CTA */}
      <button
        disabled={isStarter}
        onClick={() => onBuy(tier)}
        className={`relative inline-flex w-full items-center justify-center gap-2 rounded-xl font-bold transition active:scale-[0.98] ${
          isGroup ? 'px-5 py-4 text-[15px]' : 'px-4 py-3 text-[13.5px]'
        } ${s.ctaClass} ${
          !isStarter && !isGroup ? 'shadow-lg hover:scale-[1.02]' : ''
        } ${isGroup ? 'shadow-xl hover:scale-[1.02]' : ''}`}
      >
        {tier.cta}
        {!isStarter && <ArrowRight size={isGroup ? 17 : 14} />}
      </button>
    </motion.div>
  );
}

// ─── FAQ section ──────────────────────────────────────────────────────────────
function FaqSection() {
  const [open, setOpen] = useState<number>(0);
  return (
    <section className="bg-white px-6 py-20">
      <div className="mx-auto max-w-3xl">
        <h2 className="m-0 mb-2 text-center text-[30px] font-extrabold tracking-tight text-gray-900">
          Câu hỏi thường gặp
        </h2>
        <p className="m-0 mb-9 text-center text-[15px] text-gray-500">
          Còn thắc mắc khác? Nhắn cho support@thesiscore.vn.
        </p>

        <div className="flex flex-col gap-2.5">
          {faqs.map((f, i) => {
            const isOpen = open === i;
            return (
              <div
                key={i}
                className="overflow-hidden rounded-2xl border border-gray-100 bg-gray-50/60"
              >
                <button
                  onClick={() => setOpen(isOpen ? -1 : i)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-gray-100/60"
                >
                  <span className="text-[14.5px] font-bold text-gray-900">{f.q}</span>
                  <motion.span
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex-shrink-0 text-gray-400"
                  >
                    <ChevronDown size={16} />
                  </motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: 'easeOut' }}
                      className="overflow-hidden"
                    >
                      <p className="m-0 px-5 pb-5 pt-1 text-[13.5px] leading-relaxed text-gray-600">
                        {f.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
