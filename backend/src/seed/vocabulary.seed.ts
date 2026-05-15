export type VocabularyLevel = 'basic' | 'intermediate' | 'advanced';

export interface VocabWord {
  word: string;
  phonetic: string;
  type: string;
  meaning: string;
  example: string;
  category: string;
  level: VocabularyLevel;
}

export interface Phrase {
  english: string;
  vietnamese: string;
  usage: string;
  situation: string;
}

export interface PracticeTopic {
  title: string;
  duration: string;
  level: string;
}

export interface EnglishSpecialization {
  id: string;
  label: string;
  description: string;
  vocabulary: VocabWord[];
  phrases: Phrase[];
  practiceTopics: PracticeTopic[];
}

export const GENERAL_SPECIALIZATION_ID = 'general';
export const DEFAULT_SPECIALIZATION_ID = 'software-engineering';

const generalVocabulary: VocabWord[] = [
  { word: 'thesis', phonetic: '/ˈθiːsɪs/', type: 'noun', meaning: 'luận văn, đề tài tốt nghiệp', example: 'My thesis focuses on improving student project defense preparation.', category: GENERAL_SPECIALIZATION_ID, level: 'basic' },
  { word: 'methodology', phonetic: '/ˌmeθəˈdɒlədʒi/', type: 'noun', meaning: 'phương pháp luận', example: 'The methodology combines interviews, surveys, and prototype evaluation.', category: GENERAL_SPECIALIZATION_ID, level: 'intermediate' },
  { word: 'literature review', phonetic: '/ˈlɪtərətʃər rɪˈvjuː/', type: 'noun', meaning: 'tổng quan tài liệu', example: 'The literature review summarizes prior studies in the same field.', category: GENERAL_SPECIALIZATION_ID, level: 'basic' },
  { word: 'finding', phonetic: '/ˈfaɪndɪŋ/', type: 'noun', meaning: 'phát hiện, kết quả nghiên cứu', example: 'The key finding is that structured practice improves defense confidence.', category: GENERAL_SPECIALIZATION_ID, level: 'basic' },
  { word: 'limitation', phonetic: '/ˌlɪmɪˈteɪʃn/', type: 'noun', meaning: 'hạn chế', example: 'One limitation of this project is the small sample size.', category: GENERAL_SPECIALIZATION_ID, level: 'intermediate' },
  { word: 'contribution', phonetic: '/ˌkɒntrɪˈbjuːʃn/', type: 'noun', meaning: 'đóng góp', example: 'The main contribution is a practical tool for defense preparation.', category: GENERAL_SPECIALIZATION_ID, level: 'intermediate' },
  { word: 'evaluate', phonetic: '/ɪˈvæljueɪt/', type: 'verb', meaning: 'đánh giá', example: 'We evaluate the system using usability testing and expert feedback.', category: GENERAL_SPECIALIZATION_ID, level: 'intermediate' },
  { word: 'evidence', phonetic: '/ˈevɪdəns/', type: 'noun', meaning: 'bằng chứng', example: 'The survey results provide evidence for the effectiveness of the solution.', category: GENERAL_SPECIALIZATION_ID, level: 'basic' },
];

const generalPhrases: Phrase[] = [
  { english: 'Good morning, members of the committee.', vietnamese: 'Kính chào quý thầy cô trong hội đồng.', usage: 'Mở đầu phần bảo vệ', situation: 'opening' },
  { english: 'The purpose of my project is to...', vietnamese: 'Mục đích của đề tài của em là...', usage: 'Nêu mục tiêu đề tài', situation: 'opening' },
  { english: 'The results indicate that...', vietnamese: 'Kết quả cho thấy rằng...', usage: 'Trình bày kết quả', situation: 'results' },
  { english: 'That is an excellent question. Let me clarify...', vietnamese: 'Đó là một câu hỏi rất hay. Em xin làm rõ...', usage: 'Trả lời phản biện', situation: 'qa' },
  { english: 'One limitation of this work is...', vietnamese: 'Một hạn chế của đề tài này là...', usage: 'Thừa nhận hạn chế', situation: 'qa' },
  { english: 'Thank you for your time and valuable feedback.', vietnamese: 'Em cảm ơn thầy cô đã dành thời gian và góp ý quý báu.', usage: 'Kết thúc bảo vệ', situation: 'closing' },
];

const generalPracticeTopics: PracticeTopic[] = [
  { title: 'Introduce the project topic', duration: '3 minutes', level: 'Basic' },
  { title: 'Explain research methodology', duration: '4 minutes', level: 'Intermediate' },
  { title: 'Summarize key findings', duration: '4 minutes', level: 'Intermediate' },
  { title: 'Answer committee questions', duration: '8 minutes', level: 'Advanced' },
];

const createWord = (
  category: string,
  word: string,
  phonetic: string,
  type: string,
  meaning: string,
  example: string,
  level: VocabularyLevel
): VocabWord => ({ category, word, phonetic, type, meaning, example, level });

export const specializations: EnglishSpecialization[] = [
  {
    id: 'presentation-general',
    label: 'Thuyết trình chung',
    description: 'Từ vựng và mẫu câu cho mở đầu, chuyển ý, trình bày số liệu, kết luận và xử lý Q&A.',
    vocabulary: [
      createWord('presentation-general', 'hook', '/hʊk/', 'noun', 'câu mở đầu thu hút', 'Start with a hook to capture the audience attention.', 'basic'),
      createWord('presentation-general', 'outline', '/ˈaʊtlaɪn/', 'noun', 'dàn ý', 'The outline helps the audience follow the presentation.', 'basic'),
      createWord('presentation-general', 'agenda', '/əˈdʒendə/', 'noun', 'chương trình nội dung', 'Let me briefly introduce today agenda.', 'basic'),
      createWord('presentation-general', 'transition', '/trænˈzɪʃən/', 'noun', 'chuyển ý', 'A clear transition connects one point to the next.', 'intermediate'),
      createWord('presentation-general', 'trend', '/trend/', 'noun', 'xu hướng', 'This chart shows an upward trend over three years.', 'intermediate'),
      createWord('presentation-general', 'key takeaway', '/kiː ˈteɪkəweɪ/', 'noun', 'ý chính cần nhớ', 'The key takeaway is that preparation improves confidence.', 'intermediate'),
    ],
    phrases: [
      { english: "Today I'd like to walk you through...", vietnamese: 'Hôm nay em muốn trình bày với mọi người về...', usage: 'Mở đầu thuyết trình', situation: 'opening' },
      { english: 'Let me now turn to the next point.', vietnamese: 'Bây giờ em xin chuyển sang ý tiếp theo.', usage: 'Chuyển ý', situation: 'transition' },
      { english: 'As you can see from this graph...', vietnamese: 'Như mọi người có thể thấy từ biểu đồ này...', usage: 'Trình bày số liệu', situation: 'data' },
      { english: 'The main takeaway from today is...', vietnamese: 'Điểm chính cần nhớ hôm nay là...', usage: 'Kết luận', situation: 'closing' },
      { english: 'I appreciate that question. Let me explain...', vietnamese: 'Em cảm ơn câu hỏi đó. Em xin giải thích...', usage: 'Xử lý Q&A', situation: 'qa' },
    ],
    practiceTopics: [
      { title: 'Mở đầu bài thuyết trình ấn tượng', duration: '3 minutes', level: 'Basic' },
      { title: 'Trình bày và phân tích biểu đồ', duration: '5 minutes', level: 'Intermediate' },
      { title: 'Trả lời câu hỏi từ giảng viên', duration: '6 minutes', level: 'Intermediate' },
      { title: 'Kết thúc bài thuyết trình với Call-to-Action', duration: '3 minutes', level: 'Advanced' },
    ],
  },
  {
    id: 'competition-pitch',
    label: 'Cuộc thi / Pitch',
    description: 'Từ vựng cho hackathon, case study, khởi nghiệp sinh viên và phần hỏi đáp với ban giám khảo.',
    vocabulary: [
      createWord('competition-pitch', 'innovation', '/ˌɪnəˈveɪʃən/', 'noun', 'đổi mới sáng tạo', 'The innovation lies in how the solution reduces manual work.', 'intermediate'),
      createWord('competition-pitch', 'scalability', '/ˌskeɪləˈbɪləti/', 'noun', 'khả năng mở rộng', 'Scalability is critical for a startup solution.', 'advanced'),
      createWord('competition-pitch', 'market fit', '/ˈmɑːrkɪt fɪt/', 'noun', 'mức độ phù hợp thị trường', 'The survey helps validate market fit.', 'advanced'),
      createWord('competition-pitch', 'impact', '/ˈɪmpækt/', 'noun', 'tác động', 'The expected impact is lower cost for small businesses.', 'intermediate'),
      createWord('competition-pitch', 'competitive advantage', '/kəmˈpetətɪv ədˈvæntɪdʒ/', 'noun', 'lợi thế cạnh tranh', 'Our competitive advantage is the localized dataset.', 'advanced'),
      createWord('competition-pitch', 'prototype', '/ˈproʊtətaɪp/', 'noun', 'bản mẫu', 'The prototype demonstrates the core user journey.', 'basic'),
    ],
    phrases: [
      { english: 'Our solution addresses a high-impact problem for...', vietnamese: 'Giải pháp của chúng em xử lý một vấn đề có tác động lớn đối với...', usage: 'Nêu vấn đề', situation: 'problem' },
      { english: 'What makes our approach different is...', vietnamese: 'Điểm khác biệt trong cách tiếp cận của chúng em là...', usage: 'Nêu lợi thế', situation: 'differentiation' },
      { english: 'The prototype is designed to validate...', vietnamese: 'Bản mẫu được thiết kế để kiểm chứng...', usage: 'Giới thiệu demo', situation: 'demo' },
      { english: 'Our next milestone is to...', vietnamese: 'Cột mốc tiếp theo của chúng em là...', usage: 'Kế hoạch triển khai', situation: 'roadmap' },
    ],
    practiceTopics: [
      { title: 'Trình bày problem-solution fit', duration: '4 minutes', level: 'Intermediate' },
      { title: 'Pitch demo/prototype trong 2 phút', duration: '2 minutes', level: 'Intermediate' },
      { title: 'Trả lời câu hỏi từ ban giám khảo', duration: '8 minutes', level: 'Advanced' },
      { title: 'Kết thúc pitch bằng Call-to-Action', duration: '3 minutes', level: 'Advanced' },
    ],
  },
  {
    id: 'software-engineering',
    label: 'Kỹ thuật phần mềm',
    description: 'Từ vựng cho phân tích yêu cầu, thiết kế, kiểm thử và triển khai phần mềm.',
    vocabulary: [
      createWord('software-engineering', 'requirement', '/rɪˈkwaɪəmənt/', 'noun', 'yêu cầu phần mềm', 'Each requirement must be clear, testable, and traceable.', 'basic'),
      createWord('software-engineering', 'architecture', '/ˈɑːkɪtektʃə/', 'noun', 'kiến trúc hệ thống', 'The architecture separates the frontend, backend, and database layers.', 'intermediate'),
      createWord('software-engineering', 'prototype', '/ˈprəʊtətaɪp/', 'noun', 'bản mẫu', 'The prototype helps users validate the main workflow early.', 'basic'),
      createWord('software-engineering', 'test case', '/test keɪs/', 'noun', 'ca kiểm thử', 'A test case verifies one expected behavior of the system.', 'intermediate'),
      createWord('software-engineering', 'deployment', '/dɪˈplɔɪmənt/', 'noun', 'triển khai', 'Deployment is automated to reduce release errors.', 'intermediate'),
      createWord('software-engineering', 'maintainability', '/meɪnˌteɪnəˈbɪləti/', 'noun', 'khả năng bảo trì', 'Clean module boundaries improve maintainability.', 'advanced'),
    ],
    phrases: [
      { english: 'The system is divided into three main modules.', vietnamese: 'Hệ thống được chia thành ba module chính.', usage: 'Mô tả kiến trúc', situation: 'architecture' },
      { english: 'This feature was implemented to address the user requirement for...', vietnamese: 'Tính năng này được triển khai để đáp ứng yêu cầu người dùng về...', usage: 'Giải thích chức năng', situation: 'implementation' },
      { english: 'We validated the system through functional test cases.', vietnamese: 'Chúng em xác thực hệ thống thông qua các ca kiểm thử chức năng.', usage: 'Trình bày kiểm thử', situation: 'testing' },
    ],
    practiceTopics: [
      { title: 'Explain the system architecture', duration: '5 minutes', level: 'Intermediate' },
      { title: 'Describe the testing strategy', duration: '4 minutes', level: 'Intermediate' },
      { title: 'Defend a design decision', duration: '7 minutes', level: 'Advanced' },
    ],
  },
  {
    id: 'information-technology',
    label: 'Công nghệ thông tin',
    description: 'Từ vựng về hệ thống thông tin, mạng, dữ liệu, bảo mật và vận hành IT.',
    vocabulary: [
      createWord('information-technology', 'infrastructure', '/ˈɪnfrəstrʌktʃə/', 'noun', 'hạ tầng công nghệ', 'The IT infrastructure supports secure access for all users.', 'intermediate'),
      createWord('information-technology', 'database', '/ˈdeɪtəbeɪs/', 'noun', 'cơ sở dữ liệu', 'The database stores user profiles and project records.', 'basic'),
      createWord('information-technology', 'network latency', '/ˈnetwɜːk ˈleɪtənsi/', 'noun', 'độ trễ mạng', 'High network latency can reduce application performance.', 'advanced'),
      createWord('information-technology', 'authentication', '/ɔːˌθentɪˈkeɪʃn/', 'noun', 'xác thực', 'Authentication ensures that only registered users can access the system.', 'intermediate'),
      createWord('information-technology', 'backup', '/ˈbækʌp/', 'noun', 'sao lưu', 'Daily backup reduces the risk of data loss.', 'basic'),
      createWord('information-technology', 'scalability', '/ˌskeɪləˈbɪləti/', 'noun', 'khả năng mở rộng', 'Scalability is important when the number of users increases.', 'advanced'),
    ],
    phrases: [
      { english: 'The database schema was designed to reduce data duplication.', vietnamese: 'Lược đồ cơ sở dữ liệu được thiết kế để giảm trùng lặp dữ liệu.', usage: 'Mô tả dữ liệu', situation: 'database' },
      { english: 'User authentication protects sensitive information.', vietnamese: 'Xác thực người dùng bảo vệ thông tin nhạy cảm.', usage: 'Giải thích bảo mật', situation: 'security' },
      { english: 'The infrastructure can be scaled when demand increases.', vietnamese: 'Hạ tầng có thể được mở rộng khi nhu cầu tăng.', usage: 'Nói về vận hành', situation: 'operations' },
    ],
    practiceTopics: [
      { title: 'Explain database design', duration: '4 minutes', level: 'Intermediate' },
      { title: 'Discuss system security', duration: '5 minutes', level: 'Intermediate' },
      { title: 'Analyze scalability risks', duration: '6 minutes', level: 'Advanced' },
    ],
  },
  {
    id: 'international-business',
    label: 'Kinh doanh quốc tế',
    description: 'Từ vựng cho thương mại quốc tế, đàm phán, hợp đồng và thị trường toàn cầu.',
    vocabulary: [
      createWord('business', 'export', '/ˈekspɔːt/', 'noun/verb', 'xuất khẩu', 'Vietnam exports coffee to many international markets.', 'basic'),
      createWord('business', 'import', '/ˈɪmpɔːt/', 'noun/verb', 'nhập khẩu', 'The company imports raw materials from Japan.', 'basic'),
      createWord('business', 'trade agreement', '/treɪd əˈɡriːmənt/', 'noun', 'hiệp định thương mại', 'A trade agreement can reduce import duties.', 'intermediate'),
      createWord('business', 'market entry', '/ˈmɑːkɪt ˈentri/', 'noun', 'gia nhập thị trường', 'The firm selected a joint venture as its market entry strategy.', 'advanced'),
      createWord('business', 'negotiation', '/nɪˌɡəʊʃiˈeɪʃn/', 'noun', 'đàm phán', 'Successful negotiation requires clear objectives and cultural awareness.', 'intermediate'),
      createWord('business', 'compliance', '/kəmˈplaɪəns/', 'noun', 'tuân thủ', 'Trade compliance reduces legal and financial risks.', 'advanced'),
    ],
    phrases: [
      { english: 'Our analysis focuses on the company’s market entry strategy.', vietnamese: 'Phân tích của chúng em tập trung vào chiến lược gia nhập thị trường của doanh nghiệp.', usage: 'Giới thiệu phạm vi', situation: 'opening' },
      { english: 'The trade agreement creates both opportunities and challenges.', vietnamese: 'Hiệp định thương mại tạo ra cả cơ hội và thách thức.', usage: 'Phân tích bối cảnh', situation: 'analysis' },
      { english: 'Compliance is a key factor in cross-border transactions.', vietnamese: 'Tuân thủ là yếu tố quan trọng trong giao dịch xuyên biên giới.', usage: 'Nêu yếu tố rủi ro', situation: 'risk' },
    ],
    practiceTopics: [
      { title: 'Present a market entry strategy', duration: '5 minutes', level: 'Intermediate' },
      { title: 'Explain international trade risks', duration: '5 minutes', level: 'Advanced' },
      { title: 'Answer negotiation scenario questions', duration: '8 minutes', level: 'Advanced' },
    ],
  },
  {
    id: 'logistics-import-export',
    label: 'Logistics/XNK',
    description: 'Từ vựng cho vận tải, hải quan, chứng từ và quản trị chuỗi cung ứng.',
    vocabulary: [
      createWord('logistics-import-export', 'shipment', '/ˈʃɪpmənt/', 'noun', 'lô hàng', 'The shipment arrived at the port on schedule.', 'basic'),
      createWord('logistics-import-export', 'customs declaration', '/ˈkʌstəmz ˌdekləˈreɪʃn/', 'noun', 'tờ khai hải quan', 'The customs declaration must match the commercial invoice.', 'intermediate'),
      createWord('logistics-import-export', 'bill of lading', '/bɪl əv ˈleɪdɪŋ/', 'noun', 'vận đơn', 'The bill of lading confirms cargo ownership and shipment details.', 'intermediate'),
      createWord('logistics-import-export', 'freight forwarder', '/freɪt ˈfɔːwədə/', 'noun', 'công ty giao nhận', 'The freight forwarder arranged the sea freight booking.', 'intermediate'),
      createWord('logistics-import-export', 'incoterms', '/ˈɪŋkəʊtɜːmz/', 'noun', 'điều kiện thương mại quốc tế', 'Incoterms define the responsibilities of buyers and sellers.', 'advanced'),
      createWord('logistics-import-export', 'lead time', '/liːd taɪm/', 'noun', 'thời gian hoàn tất đơn hàng', 'Shorter lead time improves supply chain responsiveness.', 'advanced'),
    ],
    phrases: [
      { english: 'The shipment process starts with booking and document preparation.', vietnamese: 'Quy trình giao hàng bắt đầu bằng đặt chỗ và chuẩn bị chứng từ.', usage: 'Mô tả quy trình', situation: 'process' },
      { english: 'Customs clearance is a critical step in import operations.', vietnamese: 'Thông quan là bước quan trọng trong hoạt động nhập khẩu.', usage: 'Nêu bước trọng yếu', situation: 'customs' },
      { english: 'Delays may increase storage and demurrage costs.', vietnamese: 'Sự chậm trễ có thể làm tăng chi phí lưu kho và lưu container.', usage: 'Phân tích rủi ro', situation: 'risk' },
    ],
    practiceTopics: [
      { title: 'Explain an import shipment process', duration: '5 minutes', level: 'Intermediate' },
      { title: 'Describe customs documents', duration: '4 minutes', level: 'Intermediate' },
      { title: 'Handle a delayed shipment scenario', duration: '7 minutes', level: 'Advanced' },
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    description: 'Từ vựng cho nghiên cứu thị trường, thương hiệu, chiến dịch và khách hàng.',
    vocabulary: [
      createWord('marketing', 'target audience', '/ˈtɑːɡɪt ˈɔːdiəns/', 'noun', 'đối tượng mục tiêu', 'The campaign targets university students aged 18 to 24.', 'basic'),
      createWord('marketing', 'brand awareness', '/brænd əˈweənəs/', 'noun', 'nhận biết thương hiệu', 'Social media content increased brand awareness significantly.', 'intermediate'),
      createWord('marketing', 'customer insight', '/ˈkʌstəmə ˈɪnsaɪt/', 'noun', 'thấu hiểu khách hàng', 'Customer insight helps marketers design relevant messages.', 'intermediate'),
      createWord('marketing', 'conversion rate', '/kənˈvɜːʃn reɪt/', 'noun', 'tỷ lệ chuyển đổi', 'The new landing page improved the conversion rate.', 'advanced'),
      createWord('marketing', 'positioning', '/pəˈzɪʃənɪŋ/', 'noun', 'định vị', 'The brand positioning emphasizes reliability and affordability.', 'advanced'),
      createWord('marketing', 'campaign', '/kæmˈpeɪn/', 'noun', 'chiến dịch', 'The campaign uses both online and offline channels.', 'basic'),
    ],
    phrases: [
      { english: 'The campaign was designed for a clearly defined target audience.', vietnamese: 'Chiến dịch được thiết kế cho một nhóm đối tượng mục tiêu rõ ràng.', usage: 'Mô tả chiến dịch', situation: 'campaign' },
      { english: 'Customer insight guided the messaging strategy.', vietnamese: 'Thấu hiểu khách hàng định hướng chiến lược thông điệp.', usage: 'Giải thích chiến lược', situation: 'strategy' },
      { english: 'We measured effectiveness through conversion rate and engagement.', vietnamese: 'Chúng em đo hiệu quả thông qua tỷ lệ chuyển đổi và mức độ tương tác.', usage: 'Trình bày đo lường', situation: 'metrics' },
    ],
    practiceTopics: [
      { title: 'Present a marketing campaign', duration: '5 minutes', level: 'Intermediate' },
      { title: 'Explain customer segmentation', duration: '4 minutes', level: 'Intermediate' },
      { title: 'Defend campaign metrics', duration: '7 minutes', level: 'Advanced' },
    ],
  },
  {
    id: 'finance',
    label: 'Tài chính',
    description: 'Từ vựng về phân tích tài chính, rủi ro, dòng tiền và đầu tư.',
    vocabulary: [
      createWord('finance', 'cash flow', '/kæʃ fləʊ/', 'noun', 'dòng tiền', 'Positive cash flow is essential for business sustainability.', 'basic'),
      createWord('finance', 'liquidity', '/lɪˈkwɪdəti/', 'noun', 'tính thanh khoản', 'Liquidity shows how quickly assets can be converted into cash.', 'intermediate'),
      createWord('finance', 'return on investment', '/rɪˈtɜːn ɒn ɪnˈvestmənt/', 'noun', 'tỷ suất hoàn vốn', 'Return on investment is used to evaluate project efficiency.', 'intermediate'),
      createWord('finance', 'risk exposure', '/rɪsk ɪkˈspəʊʒə/', 'noun', 'mức độ phơi nhiễm rủi ro', 'Currency risk exposure increases when revenue is in foreign currency.', 'advanced'),
      createWord('finance', 'capital structure', '/ˈkæpɪtl ˈstrʌktʃə/', 'noun', 'cơ cấu vốn', 'Capital structure affects both risk and profitability.', 'advanced'),
      createWord('finance', 'valuation', '/ˌvæljuˈeɪʃn/', 'noun', 'định giá', 'The valuation is based on discounted cash flow analysis.', 'advanced'),
    ],
    phrases: [
      { english: 'The financial analysis focuses on cash flow and profitability.', vietnamese: 'Phân tích tài chính tập trung vào dòng tiền và khả năng sinh lời.', usage: 'Giới thiệu phân tích', situation: 'analysis' },
      { english: 'The project is financially feasible under the base-case scenario.', vietnamese: 'Dự án khả thi về tài chính trong kịch bản cơ sở.', usage: 'Nêu kết luận', situation: 'conclusion' },
      { english: 'Sensitivity analysis was conducted to assess risk exposure.', vietnamese: 'Phân tích độ nhạy được thực hiện để đánh giá mức độ rủi ro.', usage: 'Nói về rủi ro', situation: 'risk' },
    ],
    practiceTopics: [
      { title: 'Explain financial feasibility', duration: '5 minutes', level: 'Intermediate' },
      { title: 'Present cash-flow assumptions', duration: '4 minutes', level: 'Intermediate' },
      { title: 'Defend investment risk analysis', duration: '7 minutes', level: 'Advanced' },
    ],
  },
  {
    id: 'accounting',
    label: 'Kế toán',
    description: 'Từ vựng về báo cáo tài chính, kiểm soát nội bộ, chi phí và kiểm toán.',
    vocabulary: [
      createWord('accounting', 'financial statement', '/faɪˈnænʃl ˈsteɪtmənt/', 'noun', 'báo cáo tài chính', 'Financial statements provide information about business performance.', 'basic'),
      createWord('accounting', 'asset', '/ˈæset/', 'noun', 'tài sản', 'An asset is a resource controlled by the company.', 'basic'),
      createWord('accounting', 'liability', '/ˌlaɪəˈbɪləti/', 'noun', 'nợ phải trả', 'A liability represents an obligation to pay in the future.', 'basic'),
      createWord('accounting', 'internal control', '/ɪnˈtɜːnl kənˈtrəʊl/', 'noun', 'kiểm soát nội bộ', 'Internal control helps prevent errors and fraud.', 'intermediate'),
      createWord('accounting', 'accrual basis', '/əˈkruːəl ˈbeɪsɪs/', 'noun', 'cơ sở dồn tích', 'Accrual basis accounting recognizes revenue when it is earned.', 'advanced'),
      createWord('accounting', 'audit evidence', '/ˈɔːdɪt ˈevɪdəns/', 'noun', 'bằng chứng kiểm toán', 'Audit evidence supports the auditor’s opinion.', 'advanced'),
    ],
    phrases: [
      { english: 'The analysis is based on the company’s financial statements.', vietnamese: 'Phân tích dựa trên báo cáo tài chính của doanh nghiệp.', usage: 'Giới thiệu dữ liệu', situation: 'analysis' },
      { english: 'Internal control reduces the risk of material misstatement.', vietnamese: 'Kiểm soát nội bộ làm giảm rủi ro sai sót trọng yếu.', usage: 'Giải thích kiểm soát', situation: 'control' },
      { english: 'Audit evidence must be sufficient and appropriate.', vietnamese: 'Bằng chứng kiểm toán phải đầy đủ và thích hợp.', usage: 'Nêu tiêu chuẩn', situation: 'audit' },
    ],
    practiceTopics: [
      { title: 'Present financial statement analysis', duration: '5 minutes', level: 'Intermediate' },
      { title: 'Explain internal control weaknesses', duration: '5 minutes', level: 'Intermediate' },
      { title: 'Defend audit evidence selection', duration: '7 minutes', level: 'Advanced' },
    ],
  },
  {
    id: 'business-administration',
    label: 'Quản trị kinh doanh',
    description: 'Từ vựng về chiến lược, vận hành, nhân sự, hiệu quả và ra quyết định.',
    vocabulary: [
      createWord('business-administration', 'business model', '/ˈbɪznəs ˈmɒdl/', 'noun', 'mô hình kinh doanh', 'The business model explains how the company creates value.', 'basic'),
      createWord('business-administration', 'stakeholder', '/ˈsteɪkhəʊldə/', 'noun', 'bên liên quan', 'Stakeholder expectations influence strategic decisions.', 'intermediate'),
      createWord('business-administration', 'operational efficiency', '/ˌɒpəˈreɪʃənl ɪˈfɪʃnsi/', 'noun', 'hiệu quả vận hành', 'Automation can improve operational efficiency.', 'intermediate'),
      createWord('business-administration', 'competitive advantage', '/kəmˈpetətɪv ədˈvɑːntɪdʒ/', 'noun', 'lợi thế cạnh tranh', 'Strong customer service can become a competitive advantage.', 'advanced'),
      createWord('business-administration', 'performance indicator', '/pəˈfɔːməns ˈɪndɪkeɪtə/', 'noun', 'chỉ số hiệu quả', 'Key performance indicators help managers monitor progress.', 'intermediate'),
      createWord('business-administration', 'strategic alignment', '/strəˈtiːdʒɪk əˈlaɪnmənt/', 'noun', 'sự phù hợp chiến lược', 'Strategic alignment ensures that departments support the same goals.', 'advanced'),
    ],
    phrases: [
      { english: 'The proposed solution improves operational efficiency.', vietnamese: 'Giải pháp đề xuất cải thiện hiệu quả vận hành.', usage: 'Nêu giá trị giải pháp', situation: 'value' },
      { english: 'Stakeholder analysis was used to identify key requirements.', vietnamese: 'Phân tích bên liên quan được dùng để xác định các yêu cầu chính.', usage: 'Mô tả phân tích', situation: 'analysis' },
      { english: 'The recommendation aligns with the organization’s strategic goals.', vietnamese: 'Khuyến nghị phù hợp với mục tiêu chiến lược của tổ chức.', usage: 'Bảo vệ khuyến nghị', situation: 'recommendation' },
    ],
    practiceTopics: [
      { title: 'Explain a business model', duration: '4 minutes', level: 'Basic' },
      { title: 'Present stakeholder analysis', duration: '5 minutes', level: 'Intermediate' },
      { title: 'Defend strategic recommendations', duration: '8 minutes', level: 'Advanced' },
    ],
  },
];

export const getSpecialization = (specialization?: string): EnglishSpecialization | undefined =>
  specializations.find((item) => item.id === specialization);

export const getVocabularyForSpecialization = (specialization?: string): VocabWord[] => {
  if (specialization === GENERAL_SPECIALIZATION_ID) return generalVocabulary;
  const selected = getSpecialization(specialization) || getSpecialization(DEFAULT_SPECIALIZATION_ID);
  if (!selected) return generalVocabulary;
  return [...generalVocabulary, ...selected.vocabulary];
};

export const getPhrasesForSpecialization = (specialization?: string): Phrase[] => {
  if (specialization === GENERAL_SPECIALIZATION_ID) return generalPhrases;
  const selected = getSpecialization(specialization) || getSpecialization(DEFAULT_SPECIALIZATION_ID);
  if (!selected) return generalPhrases;
  return [...generalPhrases, ...selected.phrases];
};

export const vocabularyData: VocabWord[] = [
  ...generalVocabulary,
  ...specializations.flatMap((specialization) => specialization.vocabulary),
];

export const phrasesData: Phrase[] = [
  ...generalPhrases,
  ...specializations.flatMap((specialization) => specialization.phrases),
];

export const practiceTopicsData: PracticeTopic[] = generalPracticeTopics;
