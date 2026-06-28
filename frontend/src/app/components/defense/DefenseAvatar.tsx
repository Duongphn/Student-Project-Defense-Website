import { useId } from 'react';
import { motion, useReducedMotion, type Transition } from 'motion/react';

// Avatar giảng viên/bạn cùng lớp phản ứng theo state machine của DefenseRoom.
// Thuần SVG + motion/react: các vòng lặp (nói, chớp mắt, gật đầu) chạy qua WAAPI/rAF
// của motion — KHÔNG re-render React mỗi frame (xem MicWaveform cùng thư mục dùng rAF
// thủ công cho cùng mục tiêu). Đây là phần TRANG TRÍ: luôn aria-hidden, trạng thái
// thật được truyền qua text role="status" trong DefenseRoom.
export type AvatarExpression =
  | 'speaking' // đang đọc câu hỏi  (stage='asking')
  | 'listening' // đang nghe trả lời (stage='answering')
  | 'thinking' // đang xử lý/chấm  (preparing | stage='finishing')
  | 'happy' // câu trả lời tốt   (cần tín hiệu điểm — chưa wire trong flow hiện tại)
  | 'unconvinced' // chưa thuyết phục   (cần tín hiệu điểm)
  | 'idle'; // chờ / lỗi mic

interface DefenseAvatarProps {
  expression: AvatarExpression;
  /** Cặp màu gradient (hex) cho khuôn mặt — lấy theo persona. */
  colors: [string, string];
  /** Kích thước trang trí (px). */
  size?: number;
}

// Pupils nhìn theo biểu cảm (eye contact khi nghe, ngước lên khi suy nghĩ).
function pupilOffset(expr: AvatarExpression): { x: number; y: number } {
  if (expr === 'thinking') return { x: 1.5, y: -3 };
  if (expr === 'unconvinced') return { x: 1.8, y: -0.5 };
  return { x: 0, y: 1 };
}

// Chuyển động đầu theo biểu cảm: nói (nhún nhẹ), nghe (gật đầu định kỳ),
// suy nghĩ (nghiêng đầu giữ yên), vui (nhún chậm), idle (thở nhẹ).
function headMotion(
  expr: AvatarExpression,
  reduce: boolean,
): { animate: Record<string, number | number[]>; transition: Transition } {
  if (reduce) {
    return { animate: { y: 0, rotate: expr === 'thinking' ? -6 : 0 }, transition: { duration: 0 } };
  }
  switch (expr) {
    case 'speaking':
      return {
        animate: { y: [0, -2, 0, -1.2, 0] },
        transition: { duration: 0.7, repeat: Infinity, ease: 'easeInOut' },
      };
    case 'listening': // gật đầu hai nhịp rồi nghỉ
      return {
        animate: { y: [0, 0, 5, 1.5, 5, 0] },
        transition: { duration: 1.5, repeat: Infinity, repeatDelay: 1.6, ease: 'easeInOut' },
      };
    case 'thinking':
      return { animate: { rotate: -6, y: 0 }, transition: { duration: 0.8, ease: 'easeOut' } };
    case 'happy':
      return {
        animate: { y: [0, -2, 0] },
        transition: { duration: 1.3, repeat: Infinity, ease: 'easeInOut' },
      };
    case 'unconvinced':
      return { animate: { rotate: 3, y: 0 }, transition: { duration: 0.6, ease: 'easeOut' } };
    default: // idle: thở rất nhẹ
      return {
        animate: { y: [0, -1.5, 0] },
        transition: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' },
      };
  }
}

const DARK = '#1f2937'; // gray-800 cho mắt/miệng nổi trên nền màu

export function DefenseAvatar({ expression, colors, size = 104 }: DefenseAvatarProps) {
  const reduce = useReducedMotion() ?? false;
  // useId trả về dạng ":r0:" — ký tự ':' làm hỏng url(#id), nên loại bỏ.
  const gid = `defAv-${useId().replace(/:/g, '')}`;
  const [from, to] = colors;
  const pup = pupilOffset(expression);
  const head = headMotion(expression, reduce);

  // Chớp mắt: scaleY về ~0 rồi mở lại, lặp với quãng nghỉ dài (tự nhiên).
  const blinkAnimate = reduce ? { scaleY: 1 } : { scaleY: [1, 1, 0.1, 1] };
  const blinkTransition: Transition = reduce
    ? { duration: 0 }
    : { duration: 0.45, repeat: Infinity, repeatDelay: 2.8, ease: 'easeInOut' };

  // Lông mày theo biểu cảm: nhướn khi suy nghĩ / hoài nghi.
  const leftBrowY = expression === 'thinking' ? -2 : 0;
  const rightBrowY = expression === 'unconvinced' ? -4 : expression === 'thinking' ? -3 : 0;
  const rightBrowRot = expression === 'unconvinced' ? -10 : 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="presentation"
      aria-hidden="true"
      style={{ overflow: 'visible', filter: 'drop-shadow(0 6px 14px rgba(30,41,59,.18))' }}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={from} />
          <stop offset="100%" stopColor={to} />
        </linearGradient>
      </defs>

      {/* Sóng nói: vòng lan toả khi đang đọc câu hỏi (tắt khi reduced-motion). */}
      {expression === 'speaking' && !reduce && (
        <motion.circle
          cx={50}
          cy={50}
          r={42}
          fill="none"
          stroke={to}
          strokeWidth={2}
          initial={{ scale: 1, opacity: 0.5 }}
          animate={{ scale: [1, 1.18], opacity: [0.45, 0] }}
          transition={{ duration: 1.1, repeat: Infinity, ease: 'easeOut' }}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        />
      )}

      {/* Cả khuôn mặt nhún/gật/nghiêng theo biểu cảm */}
      <motion.g
        animate={head.animate}
        transition={head.transition}
        style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
      >
        {/* Đầu */}
        <circle cx={50} cy={50} r={40} fill={`url(#${gid})`} />
        {/* Bóng sáng nhẹ trên trán cho có khối */}
        <ellipse cx={40} cy={34} rx={16} ry={11} fill="#ffffff" opacity={0.12} />

        {/* Lông mày */}
        <motion.rect
          x={28}
          y={33}
          width={15}
          height={3.2}
          rx={1.6}
          fill={DARK}
          animate={{ y: leftBrowY }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        />
        <motion.rect
          x={57}
          y={33}
          width={15}
          height={3.2}
          rx={1.6}
          fill={DARK}
          animate={{ y: rightBrowY, rotate: rightBrowRot }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        />

        {/* Mắt trái (lòng trắng + con ngươi), bọc trong group để chớp mắt */}
        <motion.g
          animate={blinkAnimate}
          transition={blinkTransition}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        >
          <ellipse cx={37} cy={46} rx={6.5} ry={7.5} fill="#ffffff" />
          <motion.circle
            cx={37}
            cy={46}
            r={3.3}
            fill={DARK}
            animate={{ x: pup.x, y: pup.y }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />
        </motion.g>

        {/* Mắt phải */}
        <motion.g
          animate={blinkAnimate}
          transition={blinkTransition}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        >
          <ellipse cx={63} cy={46} rx={6.5} ry={7.5} fill="#ffffff" />
          <motion.circle
            cx={63}
            cy={46}
            r={3.3}
            fill={DARK}
            animate={{ x: pup.x, y: pup.y }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />
        </motion.g>

        {/* Miệng — đổi hình theo biểu cảm (chỉ render lại khi expression đổi, không phải mỗi frame) */}
        {expression === 'speaking' ? (
          // Đang nói: miệng mở/đóng liên tục
          <motion.ellipse
            cx={50}
            cy={64}
            rx={7}
            ry={5}
            fill={DARK}
            animate={{ scaleY: [0.25, 1, 0.5, 1, 0.3] }}
            transition={reduce ? { duration: 0 } : { duration: 0.34, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          />
        ) : expression === 'happy' ? (
          <path d="M37 60 Q50 75 63 60" fill="none" stroke={DARK} strokeWidth={3.4} strokeLinecap="round" />
        ) : expression === 'unconvinced' ? (
          // Hoài nghi: miệng lệch một bên
          <path d="M40 67 Q50 62 60 66" fill="none" stroke={DARK} strokeWidth={3.4} strokeLinecap="round" />
        ) : expression === 'thinking' ? (
          // Suy nghĩ: miệng nhỏ lệch sang trái
          <ellipse cx={45} cy={66} rx={4.5} ry={3} fill={DARK} />
        ) : (
          // listening / idle: mỉm cười nhẹ, thân thiện
          <path d="M41 63 Q50 70 59 63" fill="none" stroke={DARK} strokeWidth={3.2} strokeLinecap="round" />
        )}
      </motion.g>

      {/* Bong bóng suy nghĩ 🤔 — chấm nhấp nháy lệch nhịp khi đang xử lý/chấm */}
      {expression === 'thinking' && (
        <g>
          {[
            { cx: 82, cy: 40, r: 2.6, delay: 0 },
            { cx: 89, cy: 31, r: 3.4, delay: 0.18 },
            { cx: 97, cy: 21, r: 4.4, delay: 0.36 },
          ].map((d, i) => (
            <motion.circle
              key={i}
              cx={d.cx}
              cy={d.cy}
              r={d.r}
              fill={to}
              initial={{ opacity: 0.25 }}
              animate={reduce ? { opacity: 0.6 } : { opacity: [0.2, 1, 0.2] }}
              transition={reduce ? { duration: 0 } : { duration: 1.2, repeat: Infinity, delay: d.delay, ease: 'easeInOut' }}
            />
          ))}
        </g>
      )}
    </svg>
  );
}
