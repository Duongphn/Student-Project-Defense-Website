// backend/src/config/rubrics.config.ts
// NGUỒN SỰ THẬT cho rubric chấm điểm. AI chỉ chấm criterion 0-10 + dẫn chứng;
// code tự tính section/overall qua aggregateScores().
import { PresentationMode } from './../services/ai.schemas';
import { SubjectContext } from './subjects.config';

export type BandAnchor = { score: 0 | 3 | 5 | 7 | 9; descriptor: string };

export type RubricCriterion = {
  key: string;          // id ổn định, dùng cho weak-area mapping + validate output
  name: string;         // hiển thị tiếng Việt
  weight: number;       // trọng số TRONG section (các criterion/section cộng = 100)
  anchors: BandAnchor[];
  evidenceHint: string; // AI nên tìm gì trong tài liệu để chấm tiêu chí này
};

// Mọi mode dùng đúng 4 key này để FE (report/content/performance cards) + qaScore
// giữ tương thích. Tên hiển thị (name) và criteria thay đổi theo mode, key thì KHÔNG.
export type SectionKey = 'report' | 'content' | 'performance' | 'qa';

export type RubricSection = {
  key: SectionKey;
  name: string;
  weight: number;          // trọng số trong overall (các section cộng = 100)
  videoDependent?: boolean;// true → skip khi không có video
  criteria: RubricCriterion[];
};

export type Rubric = { mode: PresentationMode; sections: RubricSection[] };

const A = (
  d3: string, d5: string, d7: string, d9: string,
): BandAnchor[] => [
  { score: 3, descriptor: d3 },
  { score: 5, descriptor: d5 },
  { score: 7, descriptor: d7 },
  { score: 9, descriptor: d9 },
];

const thesisDefense: Rubric = {
  mode: 'thesis_defense',
  sections: [
    {
      key: 'report', name: 'Chất lượng báo cáo', weight: 40,
      criteria: [
        {
          key: 'problem', name: 'Vấn đề nghiên cứu', weight: 18,
          evidenceHint: 'Bối cảnh, khoảng trống nghiên cứu, mục tiêu, câu hỏi nghiên cứu.',
          anchors: A(
            'Vấn đề mơ hồ, không nêu rõ mục tiêu hay lý do nghiên cứu.',
            'Có nêu vấn đề nhưng thiếu bối cảnh hoặc khoảng trống nghiên cứu chưa rõ.',
            'Vấn đề rõ ràng, có bối cảnh và mục tiêu cụ thể.',
            'Vấn đề sắc nét, gắn khoảng trống nghiên cứu thuyết phục, mục tiêu đo lường được.'),
        },
        {
          key: 'literature', name: 'Cơ sở lý thuyết', weight: 16,
          evidenceHint: 'Tổng quan tài liệu, trích dẫn, nền tảng lý thuyết liên quan.',
          anchors: A(
            'Hầu như không có cơ sở lý thuyết hoặc trích dẫn.',
            'Có vài tham chiếu nhưng rời rạc, chưa liên hệ với bài toán.',
            'Tổng quan đủ, có liên hệ lý thuyết với vấn đề nghiên cứu.',
            'Tổng quan sâu, phê phán, định vị rõ đóng góp so với công trình trước.'),
        },
        {
          key: 'methodology', name: 'Phương pháp nghiên cứu', weight: 22,
          evidenceHint: 'Cách chọn phương pháp, mẫu/dữ liệu, công cụ, quy trình, lý do chọn.',
          anchors: A(
            'Nêu phương pháp mơ hồ, không giải thích vì sao chọn, thiếu chi tiết thực nghiệm.',
            'Có mô tả phương pháp nhưng lý giải sơ sài, thiếu một số bước/tham số quan trọng.',
            'Phương pháp rõ ràng, có lý giải lựa chọn, đủ chi tiết để tái lập phần lớn.',
            'Phương pháp chặt chẽ, lý giải thuyết phục, đủ chi tiết tái lập, có cân nhắc phương án thay thế/giới hạn.'),
        },
        {
          key: 'results', name: 'Kết quả & phân tích', weight: 24,
          evidenceHint: 'Dữ liệu kết quả, bảng/biểu, phân tích, diễn giải, so sánh.',
          anchors: A(
            'Kết quả thiếu hoặc không phân tích, chỉ liệt kê.',
            'Có kết quả nhưng phân tích nông, thiếu diễn giải ý nghĩa.',
            'Kết quả đầy đủ, phân tích hợp lý, có diễn giải ý nghĩa.',
            'Kết quả phong phú, phân tích sâu, đối chiếu kỳ vọng/baseline, bàn luận giới hạn.'),
        },
        {
          key: 'writing', name: 'Cấu trúc & văn phong học thuật', weight: 20,
          evidenceHint: 'Bố cục, mạch lập luận, trích dẫn đúng chuẩn, ngôn ngữ học thuật.',
          anchors: A(
            'Bố cục lộn xộn, văn phong thiếu học thuật, trích dẫn cẩu thả.',
            'Bố cục cơ bản ổn nhưng vài chỗ thiếu mạch lạc hoặc trích dẫn chưa chuẩn.',
            'Bố cục rõ, lập luận mạch lạc, trích dẫn đúng chuẩn.',
            'Bố cục chặt, lập luận trôi chảy, văn phong học thuật chuẩn mực, trích dẫn nhất quán.'),
        },
      ],
    },
    {
      key: 'content', name: 'Nội dung trình bày', weight: 25,
      criteria: [
        {
          key: 'clarity', name: 'Độ rõ ràng', weight: 30,
          evidenceHint: 'Cách giải thích khái niệm, mức dễ hiểu của nội dung slide/script.',
          anchors: A(
            'Giải thích rối, người nghe khó nắm ý chính.',
            'Giải thích được phần chính nhưng vài chỗ còn mơ hồ.',
            'Giải thích rõ ràng, dễ theo dõi.',
            'Giải thích mạch lạc, dùng ví dụ/so sánh giúp hiểu nhanh.'),
        },
        {
          key: 'logic', name: 'Tính logic & lập luận', weight: 35,
          evidenceHint: 'Mạch lập luận, liên kết giữa các phần, sức mạnh dẫn chứng.',
          anchors: A(
            'Lập luận thiếu liên kết, kết luận không có cơ sở.',
            'Lập luận cơ bản nhưng vài bước nhảy thiếu dẫn chứng.',
            'Lập luận chặt, có dẫn chứng cho các khẳng định chính.',
            'Lập luận sắc bén, dẫn chứng mạnh, phản biện được điểm yếu của chính mình.'),
        },
        {
          key: 'depth', name: 'Chiều sâu chuyên môn', weight: 35,
          evidenceHint: 'Mức độ am hiểu, tư duy phản biện, xử lý đánh đổi.',
          anchors: A(
            'Hời hợt, chỉ nhắc khái niệm bề mặt.',
            'Có chiều sâu nhất định nhưng chưa chạm các đánh đổi quan trọng.',
            'Hiểu sâu, phân tích được đánh đổi và lựa chọn.',
            'Rất sâu, tư duy phản biện rõ, đặt vấn đề ở tầm rộng hơn.'),
        },
      ],
    },
    {
      key: 'performance', name: 'Phong cách trình bày', weight: 20, videoDependent: true,
      criteria: [
        {
          key: 'speech', name: 'Giọng nói & tốc độ', weight: 40,
          evidenceHint: 'Tốc độ nói (WPM), ngắt nghỉ, từ đệm, phát âm, biến đổi giọng (từ media evidence).',
          anchors: A(
            'Nói quá nhanh/chậm, nhiều từ đệm, khó nghe.',
            'Tốc độ tạm ổn nhưng còn từ đệm hoặc thiếu biến đổi giọng.',
            'Tốc độ hợp lý, phát âm rõ, ít từ đệm.',
            'Giọng truyền cảm, nhịp tốt, gần như không từ đệm, nhấn nhá hiệu quả.'),
        },
        {
          key: 'bodylanguage', name: 'Ngôn ngữ cơ thể & ánh mắt', weight: 35,
          evidenceHint: 'Giao tiếp mắt, cử chỉ, tư thế, sự hiện diện khuôn mặt (từ media evidence).',
          anchors: A(
            'Né tránh ánh mắt, tư thế cứng/khép, hầu như không cử chỉ.',
            'Có giao tiếp mắt và cử chỉ nhưng chưa ổn định.',
            'Giao tiếp mắt tốt, cử chỉ tự nhiên, tư thế vững.',
            'Hiện diện cuốn hút, ánh mắt bao quát, cử chỉ hỗ trợ thông điệp.'),
        },
        {
          key: 'confidence', name: 'Sự tự tin & tương tác', weight: 25,
          evidenceHint: 'Mức tự tin, năng lượng, khả năng giữ tương tác (từ media evidence).',
          anchors: A(
            'Lúng túng, thiếu năng lượng, mất tương tác.',
            'Tự tin vừa phải, năng lượng chưa đều.',
            'Tự tin, năng lượng ổn định, giữ được sự chú ý.',
            'Rất tự tin, năng lượng cao, tương tác chủ động với người nghe.'),
        },
      ],
    },
    {
      key: 'qa', name: 'Sẵn sàng phản biện', weight: 15,
      criteria: [
        {
          key: 'defensibility', name: 'Khả năng bảo vệ', weight: 60,
          evidenceHint: 'Tài liệu có đủ chiều sâu để trả lời câu hỏi phản biện về giả định, giới hạn, lựa chọn.',
          anchors: A(
            'Tài liệu nông, dễ bị bắt bí ở mọi hướng.',
            'Bảo vệ được nội dung cơ bản nhưng yếu ở giả định/giới hạn.',
            'Đủ chiều sâu để bảo vệ phần lớn câu hỏi phản biện.',
            'Lường trước phản biện, có sẵn lập luận cho giả định, giới hạn và lựa chọn.'),
        },
        {
          key: 'limitations', name: 'Nhận thức giới hạn', weight: 40,
          evidenceHint: 'Tài liệu có nêu giới hạn, rủi ro, hướng phát triển không.',
          anchors: A(
            'Không nêu giới hạn nào.',
            'Nhắc giới hạn chung chung.',
            'Nêu giới hạn cụ thể và hợp lý.',
            'Phân tích giới hạn sâu, gắn với hướng phát triển khả thi.'),
        },
      ],
    },
  ],
};

// LƯU Ý: mọi mode dùng đúng 4 section key report/content/performance/qa (FE-compatible).
// Tên hiển thị (name) đổi theo mode; weights khớp SECTION_WEIGHTS gốc.
const classPresentation: Rubric = {
  mode: 'class_presentation',
  sections: [
    {
      key: 'report', name: 'Nội dung', weight: 35,
      criteria: [
        { key: 'cp_accuracy', name: 'Độ chính xác', weight: 40,
          evidenceHint: 'Tính đúng đắn của thông tin, khái niệm, số liệu trong tài liệu.',
          anchors: A('Nhiều chỗ sai hoặc thiếu căn cứ.', 'Cơ bản đúng nhưng vài điểm chưa chắc chắn.',
            'Chính xác, có căn cứ rõ.', 'Chính xác cao, dẫn nguồn/ví dụ thuyết phục.') },
        { key: 'cp_depth', name: 'Chiều sâu & dẫn chứng', weight: 35,
          evidenceHint: 'Mức đào sâu chủ đề, ví dụ, bằng chứng minh hoạ.',
          anchors: A('Chỉ bề mặt, không ví dụ.', 'Có ví dụ nhưng chưa đủ sâu.',
            'Đào sâu hợp lý, ví dụ rõ.', 'Rất sâu, ví dụ phong phú và sát chủ đề.') },
        { key: 'cp_relevance', name: 'Bám yêu cầu đề bài', weight: 25,
          evidenceHint: 'Mức độ đáp ứng yêu cầu bài tập/chủ đề được giao.',
          anchors: A('Lệch yêu cầu đề bài.', 'Đáp ứng một phần yêu cầu.',
            'Bám sát yêu cầu.', 'Đáp ứng đầy đủ và vượt yêu cầu cơ bản.') },
      ],
    },
    {
      key: 'content', name: 'Cấu trúc & Slide', weight: 25,
      criteria: [
        { key: 'cp_flow', name: 'Mạch & bố cục', weight: 50,
          evidenceHint: 'Mở-thân-kết, chuyển ý, trình tự logic.',
          anchors: A('Bố cục lộn xộn, thiếu mở/kết.', 'Có bố cục nhưng chuyển ý vụng.',
            'Mở-thân-kết rõ, chuyển ý mượt.', 'Bố cục chặt, dẫn dắt cuốn hút.') },
        { key: 'cp_design', name: 'Thiết kế slide & trực quan', weight: 50,
          evidenceHint: 'Bố cục, lượng chữ, biểu đồ/minh hoạ (suy từ cấu trúc slide).',
          anchors: A('Slide dày chữ, rối, không minh hoạ.', 'Tạm ổn nhưng nhiều chữ/ít minh hoạ.',
            'Sạch, dễ đọc, có minh hoạ hỗ trợ.', 'Trực quan ấn tượng, minh hoạ đắt giá.') },
      ],
    },
    {
      key: 'performance', name: 'Phong cách trình bày', weight: 20, videoDependent: true,
      criteria: [
        { key: 'cp_clarity', name: 'Rõ ràng & tự tin', weight: 60,
          evidenceHint: 'Độ rõ giọng nói, tự tin, ít từ đệm (từ media evidence).',
          anchors: A('Khó nghe, thiếu tự tin.', 'Tạm rõ nhưng chưa tự tin.',
            'Rõ ràng, tự tin.', 'Rõ, cuốn hút, làm chủ sân khấu.') },
        { key: 'cp_interaction', name: 'Tương tác', weight: 40,
          evidenceHint: 'Giao tiếp mắt, tương tác với lớp (từ media evidence).',
          anchors: A('Không tương tác.', 'Tương tác hạn chế.',
            'Tương tác tốt với người nghe.', 'Tương tác chủ động, lôi cuốn lớp.') },
      ],
    },
    {
      key: 'qa', name: 'Hỏi đáp & phản biện', weight: 20,
      criteria: [
        { key: 'cp_defensibility', name: 'Khả năng bảo vệ', weight: 60,
          evidenceHint: 'Tài liệu đủ sâu để trả lời câu hỏi của giảng viên/lớp về lựa chọn, ví dụ, nguồn dữ liệu.',
          anchors: A('Nông, dễ bị hỏi khó.', 'Bảo vệ được phần cơ bản.',
            'Đủ sâu để bảo vệ phần lớn câu hỏi.', 'Lường trước câu hỏi, lập luận sẵn sàng.') },
        { key: 'cp_examples', name: 'Liên hệ & ví dụ thực tế', weight: 40,
          evidenceHint: 'Có ví dụ/liên hệ thực tế để minh hoạ khi bị hỏi không.',
          anchors: A('Không có liên hệ thực tế.', 'Liên hệ mờ nhạt.',
            'Có liên hệ thực tế rõ.', 'Liên hệ phong phú, thuyết phục.') },
      ],
    },
  ],
};

const competition: Rubric = {
  mode: 'competition',
  sections: [
    {
      key: 'report', name: 'Ý tưởng & giải pháp', weight: 30,
      criteria: [
        { key: 'co_creativity', name: 'Sáng tạo', weight: 35,
          evidenceHint: 'Tính mới, khác biệt của ý tưởng.',
          anchors: A('Ý tưởng cũ, không khác biệt.', 'Có điểm mới nhỏ.',
            'Sáng tạo rõ rệt.', 'Đột phá, khác biệt mạnh so với hiện có.') },
        { key: 'co_feasibility', name: 'Khả thi', weight: 35,
          evidenceHint: 'Tính khả thi kỹ thuật/nguồn lực để triển khai.',
          anchors: A('Phi thực tế.', 'Khả thi nhưng nhiều rủi ro chưa xử lý.',
            'Khả thi, có kế hoạch hợp lý.', 'Rất khả thi, đã chứng minh bằng demo/dữ liệu.') },
        { key: 'co_impact', name: 'Tác động', weight: 30,
          evidenceHint: 'Quy mô vấn đề giải quyết, giá trị mang lại.',
          anchors: A('Tác động không rõ.', 'Tác động nhỏ/cục bộ.',
            'Tác động rõ và đo được.', 'Tác động lớn, có tiềm năng mở rộng.') },
      ],
    },
    {
      key: 'content', name: 'Thuyết phục & Demo', weight: 25,
      criteria: [
        { key: 'co_storytelling', name: 'Kể chuyện & hook', weight: 35,
          evidenceHint: 'Mở đầu cuốn hút, mạch kể, điểm nhấn.',
          anchors: A('Nhạt, không hook.', 'Có mạch nhưng thiếu điểm nhấn.',
            'Kể cuốn, hook rõ.', 'Rất cuốn, hook mạnh, để lại ấn tượng.') },
        { key: 'co_differentiation', name: 'Khác biệt & CTA', weight: 30,
          evidenceHint: 'Định vị khác đối thủ, lời kêu gọi hành động.',
          anchors: A('Không nêu khác biệt/CTA.', 'Có nhưng mờ nhạt.',
            'Khác biệt rõ, CTA cụ thể.', 'Khác biệt sắc, CTA thuyết phục.') },
        { key: 'co_demo', name: 'Bằng chứng demo/prototype', weight: 35,
          evidenceHint: 'Có demo/prototype/số liệu chứng minh không.',
          anchors: A('Không có bằng chứng.', 'Nhắc tới nhưng không cụ thể.',
            'Có demo/số liệu cụ thể.', 'Demo mạnh, số liệu thuyết phục.') },
      ],
    },
    {
      key: 'performance', name: 'Trình bày & năng lượng', weight: 20, videoDependent: true,
      criteria: [
        { key: 'co_energy', name: 'Năng lượng & tự tin', weight: 60,
          evidenceHint: 'Năng lượng, tự tin khi pitch (từ media evidence).',
          anchors: A('Thiếu năng lượng.', 'Năng lượng chưa đều.',
            'Tự tin, năng lượng tốt.', 'Bùng nổ, cuốn hút ban giám khảo.') },
        { key: 'co_visualimpact', name: 'Ấn tượng thị giác', weight: 40,
          evidenceHint: 'Sức hút thị giác của slide/pitch.',
          anchors: A('Rối, kém ấn tượng.', 'Tạm ổn.',
            'Ấn tượng, chuyên nghiệp.', 'Rất ấn tượng, đẳng cấp.') },
      ],
    },
    {
      key: 'qa', name: 'Phản biện', weight: 25,
      criteria: [
        { key: 'co_objection', name: 'Xử lý phản biện', weight: 60,
          evidenceHint: 'Khả năng trả lời câu hỏi về khả thi, đối thủ, rủi ro (suy từ chiều sâu tài liệu).',
          anchors: A('Dễ bị bắt bí.', 'Trả lời được phần cơ bản.',
            'Xử lý tốt phần lớn phản biện.', 'Lường trước và phản biện sắc bén.') },
        { key: 'co_risk', name: 'Nhận thức rủi ro & đối thủ', weight: 40,
          evidenceHint: 'Tài liệu có phân tích rủi ro, đối thủ, hướng phát triển không.',
          anchors: A('Không nhắc rủi ro/đối thủ.', 'Nhắc chung chung.',
            'Phân tích rủi ro/đối thủ cụ thể.', 'Phân tích sâu, có phương án ứng phó.') },
      ],
    },
  ],
};

// Q&A-answer rubric: chấm câu trả lời của sinh viên (4 tiêu chí, thang 0-10).
export type QaAnswerCriterion = { key: string; label: string; sublabel: string; weight: number; anchors: BandAnchor[] };

export const QA_ANSWER_RUBRIC: QaAnswerCriterion[] = [
  { key: 'relevance', label: 'Độ liên quan', sublabel: 'Đúng trọng tâm câu hỏi', weight: 25,
    anchors: A('Lạc đề.', 'Liên quan một phần.', 'Đúng trọng tâm.', 'Trúng đích, không thừa.') },
  { key: 'depth', label: 'Chiều sâu', sublabel: 'Phân tích chi tiết, có dẫn chứng', weight: 30,
    anchors: A('Trả lời hời hợt.', 'Có phân tích nhưng nông.', 'Phân tích sâu, có dẫn chứng.', 'Rất sâu, lập luận chặt.') },
  { key: 'clarity', label: 'Rõ ràng', sublabel: 'Trình bày mạch lạc, dễ hiểu', weight: 20,
    anchors: A('Khó hiểu, lộn xộn.', 'Tạm rõ.', 'Mạch lạc, dễ theo.', 'Rất rõ, súc tích.') },
  { key: 'evidence', label: 'Dẫn chứng', sublabel: 'Bám tài liệu và ví dụ cụ thể', weight: 25,
    anchors: A('Không dẫn chứng.', 'Dẫn chứng yếu.', 'Bám tài liệu, có ví dụ.', 'Dẫn chứng mạnh, sát tài liệu.') },
];

export const RUBRICS: Partial<Record<PresentationMode, Rubric>> = {
  thesis_defense: thesisDefense,
  class_presentation: classPresentation,
  competition,
};

export function getRubric(mode: PresentationMode): Rubric {
  return RUBRICS[mode] || thesisDefense;
}

export function scoreToLevel(score0to10: number): 'Excellent' | 'Good' | 'Average' | 'Weak' {
  if (score0to10 >= 8.5) return 'Excellent';
  if (score0to10 >= 7) return 'Good';
  if (score0to10 >= 5) return 'Average';
  return 'Weak';
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export type CriterionScoreInput = { key: string; score: number }; // score 0-10

export type AggregatedSection = {
  key: SectionKey;
  name: string;
  score: number | null;  // 0-100, null nếu skipped
  skipped: boolean;
  weight: number;
};

export type AggregateResult = {
  overallScore: number;            // 0-10, 1 decimal
  sections: AggregatedSection[];
  qaScore: number;                 // 0-100, từ section 'qa' nếu có, else 0
};

/**
 * Tính xác định: per-criterion 0-10 → section 0-100 → overall 0-10.
 * - scoresByKey: map criterion.key → score 0-10 (thiếu key nào coi như 0).
 * - noVideo: skip mọi section videoDependent, tái phân bổ trọng số cho phần còn lại.
 */
export function aggregateScores(
  rubric: Rubric,
  scoresByKey: Record<string, number>,
  opts: { noVideo: boolean },
): AggregateResult {
  const sections: AggregatedSection[] = rubric.sections.map((sec) => {
    const skipped = !!sec.videoDependent && opts.noVideo;
    if (skipped) {
      return { key: sec.key, name: sec.name, score: null, skipped: true, weight: sec.weight };
    }
    const critWeightTotal = sec.criteria.reduce((s, c) => s + c.weight, 0) || 1;
    // criterion 0-10 → *10 thành 0-100, weighted theo criterion.weight.
    const weighted = sec.criteria.reduce((sum, c) => {
      const raw = clamp(Number(scoresByKey[c.key]) || 0, 0, 10);
      return sum + raw * 10 * c.weight;
    }, 0);
    const sectionScore = Math.round(clamp(weighted / critWeightTotal, 0, 100));
    return { key: sec.key, name: sec.name, score: sectionScore, skipped: false, weight: sec.weight };
  });

  const usable = sections.filter((s) => !s.skipped && s.score !== null);
  const totalWeight = usable.reduce((s, x) => s + x.weight, 0);
  const overallScore = totalWeight === 0
    ? 0
    : Math.round(
        clamp(usable.reduce((s, x) => s + ((x.score as number) / 10) * x.weight, 0) / totalWeight, 0, 10) * 10,
      ) / 10;

  const qaSection = sections.find((s) => s.key === 'qa');
  const qaScore = qaSection && qaSection.score !== null ? qaSection.score : 0;

  return { overallScore, sections, qaScore };
}

/**
 * Sinh khối text rubric để chèn vào prompt: mỗi criterion + anchors + evidence hint.
 * Nếu có subjectCtx, chèn emphasis + focus keywords vào đầu khối.
 */
export function renderRubricForPrompt(mode: PresentationMode, subjectCtx?: SubjectContext): string {
  const rubric = getRubric(mode);
  const lines: string[] = [];

  lines.push('SCORING RUBRIC (score EACH criterion 0-10 against the closest descriptor):');
  for (const sec of rubric.sections) {
    const skipNote = sec.videoDependent
      ? ' [video-dependent: if no video evidence, still provide criteria notes but the section will be skipped by the system]'
      : '';
    lines.push(`\n## Section "${sec.key}" — ${sec.name} (overall weight ${sec.weight}%)${skipNote}`);
    for (const c of sec.criteria) {
      lines.push(`- key="${c.key}" — ${c.name} (intra-section weight ${c.weight}%)`);
      lines.push(`  Look for: ${c.evidenceHint}`);
      const anchorText = c.anchors.map((a) => `${a.score}=${a.descriptor}`).join('  ');
      lines.push(`  Anchors: ${anchorText}`);
    }
  }

  if (subjectCtx) {
    lines.unshift(
      `SUBJECT SPECIALIZATION (weigh these more heavily):\n` +
      `- Examiner persona: ${subjectCtx.examinerPersona}\n` +
      `- Focus topics: ${subjectCtx.focusKeywords.join(', ')}\n` +
      `- Rubric emphasis: ${subjectCtx.rubricEmphasis}\n`,
    );
  }

  return lines.join('\n');
}
