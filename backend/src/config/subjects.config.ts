// Taxonomy ngành/môn FPT + "context pack" để AI tùy biến Q&A/Analysis.
// Đây là NGUỒN SỰ THẬT cho cả prompt (BE) lẫn dropdown (FE qua GET /api/subjects).
// Khi nâng lên Hướng B (DB + admin): thay nguồn dữ liệu trong các helper bên dưới,
// KHÔNG cần đổi FE hay logic prompt.

export type SubjectContext = {
  examinerPersona: string;   // 1-2 câu: giám khảo môn này là ai, quan tâm gì
  focusKeywords: string[];   // 4-8 chủ đề AI nên đào sâu
  rubricEmphasis: string;    // 1-2 câu: tiêu chí nặng ký với môn này
  qaCategories?: string[];   // optional override; bỏ trống → dùng theo presentationMode
};

export type Subject = { id: string; label: string; context: SubjectContext };
export type Major = { id: string; label: string; subjects: Subject[] };

export const MAJORS: Major[] = [
  {
    id: 'cntt',
    label: 'Công nghệ thông tin',
    subjects: [
      {
        id: 'ktpm',
        label: 'Kỹ thuật phần mềm',
        context: {
          examinerPersona:
            'Giám khảo kỹ thuật, quan tâm kiến trúc, chất lượng code, kiểm thử và khả năng vận hành thực tế.',
          focusKeywords: [
            'kiến trúc hệ thống', 'design pattern', 'cơ sở dữ liệu', 'test/coverage',
            'bảo mật', 'hiệu năng', 'CI/CD', 'giới hạn & đánh đổi kỹ thuật',
          ],
          rubricEmphasis:
            'Ưu tiên tính đúng đắn kỹ thuật, khả năng mở rộng và bằng chứng kiểm thử hơn là hình thức trình bày.',
        },
      },
      {
        id: 'attt',
        label: 'An toàn thông tin',
        context: {
          examinerPersona:
            'Giám khảo bảo mật, quan tâm mô hình đe dọa, lỗ hổng, cơ chế phòng thủ và tuân thủ.',
          focusKeywords: [
            'mô hình đe dọa', 'lỗ hổng (OWASP)', 'mã hóa', 'xác thực & phân quyền',
            'kiểm thử xâm nhập', 'phản ứng sự cố', 'tuân thủ/quy định', 'rủi ro tồn dư',
          ],
          rubricEmphasis:
            'Ưu tiên độ chặt chẽ của phân tích rủi ro, tính đúng đắn của cơ chế phòng thủ và bằng chứng kiểm thử bảo mật.',
        },
      },
      {
        id: 'ai',
        label: 'Trí tuệ nhân tạo',
        context: {
          examinerPersona:
            'Giám khảo AI/ML, quan tâm dữ liệu, lựa chọn mô hình, đánh giá và đạo đức AI.',
          focusKeywords: [
            'chất lượng & tiền xử lý dữ liệu', 'lựa chọn mô hình', 'chỉ số đánh giá',
            'overfitting/regularization', 'baseline so sánh', 'khả năng tái lập',
            'thiên lệch & đạo đức', 'triển khai/inference',
          ],
          rubricEmphasis:
            'Ưu tiên tính chặt chẽ của thực nghiệm, chỉ số đánh giá phù hợp và khả năng tái lập kết quả.',
        },
      },
      {
        id: 'httt',
        label: 'Hệ thống thông tin',
        context: {
          examinerPersona:
            'Giám khảo hệ thống thông tin, quan tâm quy trình nghiệp vụ, tích hợp dữ liệu và giá trị cho tổ chức.',
          focusKeywords: [
            'quy trình nghiệp vụ', 'yêu cầu người dùng', 'mô hình dữ liệu', 'tích hợp hệ thống',
            'phân tích ROI/chi phí', 'quản trị dữ liệu', 'khả năng triển khai', 'quản lý thay đổi',
          ],
          rubricEmphasis:
            'Ưu tiên mức độ giải quyết bài toán nghiệp vụ, tính khả thi triển khai và giá trị thực tế cho tổ chức.',
        },
      },
      {
        id: 'design',
        label: 'Thiết kế mỹ thuật số',
        context: {
          examinerPersona:
            'Giám khảo thiết kế, quan tâm ý tưởng, trải nghiệm người dùng và chất lượng thẩm mỹ.',
          focusKeywords: [
            'concept & ý tưởng', 'nghiên cứu người dùng', 'UX/UI', 'hệ thống thị giác',
            'tính nhất quán', 'khả năng tiếp cận', 'quy trình thiết kế', 'phản hồi & lặp',
          ],
          rubricEmphasis:
            'Ưu tiên sự rõ ràng của concept, chất lượng trải nghiệm người dùng và lập luận thiết kế dựa trên nghiên cứu.',
        },
      },
    ],
  },
  {
    id: 'qtkd',
    label: 'Quản trị kinh doanh',
    subjects: [
      {
        id: 'digital-marketing',
        label: 'Digital Marketing',
        context: {
          examinerPersona:
            'Giám khảo marketing, quan tâm insight khách hàng, chỉ số chiến dịch và ROI.',
          focusKeywords: [
            'phân khúc khách hàng', 'kênh truyền thông', 'KPI/ROI', 'ngân sách',
            'định vị thương hiệu', 'đối thủ', 'dữ liệu thị trường',
          ],
          rubricEmphasis:
            'Ưu tiên tính khả thi thương mại, số liệu đo lường và hiểu biết thị trường.',
        },
      },
      {
        id: 'kdqt',
        label: 'Kinh doanh quốc tế',
        context: {
          examinerPersona:
            'Giám khảo kinh doanh quốc tế, quan tâm thị trường nước ngoài, rủi ro và chiến lược thâm nhập.',
          focusKeywords: [
            'phân tích thị trường quốc tế', 'chiến lược thâm nhập', 'rủi ro tỷ giá & chính trị',
            'chuỗi cung ứng toàn cầu', 'rào cản thương mại', 'khác biệt văn hóa', 'đối thủ quốc tế',
          ],
          rubricEmphasis:
            'Ưu tiên độ vững của phân tích thị trường quốc tế, đánh giá rủi ro và tính khả thi chiến lược.',
        },
      },
      {
        id: 'tai-chinh',
        label: 'Tài chính',
        context: {
          examinerPersona:
            'Giám khảo tài chính, quan tâm mô hình tài chính, dòng tiền và đánh giá rủi ro đầu tư.',
          focusKeywords: [
            'báo cáo tài chính', 'dòng tiền', 'định giá (NPV/IRR)', 'cấu trúc vốn',
            'phân tích rủi ro', 'giả định mô hình', 'độ nhạy', 'chỉ số sinh lời',
          ],
          rubricEmphasis:
            'Ưu tiên độ chính xác của mô hình tài chính, tính hợp lý của giả định và phân tích rủi ro.',
        },
      },
      {
        id: 'logistics',
        label: 'Logistics',
        context: {
          examinerPersona:
            'Giám khảo logistics, quan tâm tối ưu chuỗi cung ứng, chi phí và hiệu quả vận hành.',
          focusKeywords: [
            'chuỗi cung ứng', 'tối ưu tồn kho', 'chi phí vận chuyển', 'quản lý kho',
            'dự báo nhu cầu', 'KPI vận hành', 'rủi ro gián đoạn', 'tuyến đường/phân phối',
          ],
          rubricEmphasis:
            'Ưu tiên tính tối ưu của giải pháp vận hành, phân tích chi phí và bằng chứng định lượng.',
        },
      },
      {
        id: 'quan-tri-khach-san',
        label: 'Quản trị khách sạn',
        context: {
          examinerPersona:
            'Giám khảo quản trị khách sạn, quan tâm trải nghiệm khách hàng, chất lượng dịch vụ và vận hành.',
          focusKeywords: [
            'trải nghiệm khách hàng', 'chất lượng dịch vụ', 'quy trình vận hành', 'quản lý doanh thu',
            'quản trị nhân sự dịch vụ', 'tiêu chuẩn ngành', 'phản hồi khách', 'chi phí vận hành',
          ],
          rubricEmphasis:
            'Ưu tiên mức độ cải thiện trải nghiệm khách hàng, tính khả thi vận hành và hiệu quả dịch vụ.',
        },
      },
    ],
  },
];

// ── Helpers (lớp trừu tượng — đổi nguồn ở đây khi lên Hướng B) ──────────────────

export function getSubjectContext(majorId?: string, subjectId?: string): SubjectContext | undefined {
  if (!majorId || !subjectId) return undefined;
  const major = MAJORS.find((m) => m.id === majorId);
  return major?.subjects.find((s) => s.id === subjectId)?.context;
}

export function getSubjectLabel(majorId?: string, subjectId?: string): string | undefined {
  if (!majorId || !subjectId) return undefined;
  const major = MAJORS.find((m) => m.id === majorId);
  return major?.subjects.find((s) => s.id === subjectId)?.label;
}

// Taxonomy cho dropdown FE: chỉ id/label, KHÔNG lộ context pack.
export function getTaxonomy(): { id: string; label: string; subjects: { id: string; label: string }[] }[] {
  return MAJORS.map((m) => ({
    id: m.id,
    label: m.label,
    subjects: m.subjects.map((s) => ({ id: s.id, label: s.label })),
  }));
}

// Khối text chèn vào prompt AI. Trả '' nếu không có context (giữ hành vi generic).
export function buildSubjectPromptBlock(context?: SubjectContext): string {
  if (!context) return '';
  return `\nSUBJECT SPECIALIZATION CONTEXT (tailor your output to this academic field):
- Examiner persona: ${context.examinerPersona}
- Focus topics to probe / weigh more heavily: ${context.focusKeywords.join(', ')}
- Rubric emphasis: ${context.rubricEmphasis}\n`;
}
