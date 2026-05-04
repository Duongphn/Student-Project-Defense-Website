export interface VocabWord {
  word: string;
  phonetic: string;
  meaning: string;
  example: string;
  category: string;
  level: 'basic' | 'intermediate' | 'advanced';
}

export const vocabularyData: VocabWord[] = [
  // Academic General
  { word: 'thesis', phonetic: '/ˈθiːsɪs/', meaning: 'luận văn', example: 'I am writing my thesis on international trade.', category: 'academic', level: 'basic' },
  { word: 'hypothesis', phonetic: '/haɪˈpɒθəsɪs/', meaning: 'giả thuyết', example: 'The hypothesis was tested using quantitative methods.', category: 'academic', level: 'intermediate' },
  { word: 'methodology', phonetic: '/ˌmeθəˈdɒlədʒi/', meaning: 'phương pháp luận', example: 'The research methodology includes both surveys and interviews.', category: 'academic', level: 'intermediate' },
  { word: 'literature review', phonetic: '/ˈlɪtrətʃər rɪˈvjuː/', meaning: 'tổng quan tài liệu', example: 'The literature review covers 50 recent publications.', category: 'academic', level: 'basic' },
  { word: 'abstract', phonetic: '/ˈæbstrækt/', meaning: 'tóm tắt', example: 'The abstract summarizes the key findings of the study.', category: 'academic', level: 'basic' },
  { word: 'citation', phonetic: '/saɪˈteɪʃn/', meaning: 'trích dẫn', example: 'All citations follow APA format.', category: 'academic', level: 'basic' },
  { word: 'peer review', phonetic: '/pɪər rɪˈvjuː/', meaning: 'bình duyệt', example: 'The paper underwent a rigorous peer review process.', category: 'academic', level: 'intermediate' },
  { word: 'empirical', phonetic: '/ɪmˈpɪrɪkl/', meaning: 'thực nghiệm', example: 'This is an empirical study based on real data.', category: 'academic', level: 'advanced' },
  { word: 'qualitative', phonetic: '/ˈkwɒlɪtətɪv/', meaning: 'định tính', example: 'We used qualitative methods to explore user experiences.', category: 'academic', level: 'intermediate' },
  { word: 'quantitative', phonetic: '/ˈkwɒntɪtətɪv/', meaning: 'định lượng', example: 'Quantitative analysis was performed using SPSS.', category: 'academic', level: 'intermediate' },
  { word: 'dissertation', phonetic: '/ˌdɪsəˈteɪʃn/', meaning: 'luận án', example: 'She defended her dissertation successfully.', category: 'academic', level: 'basic' },
  { word: 'plagiarism', phonetic: '/ˈpleɪdʒərɪzəm/', meaning: 'đạo văn', example: 'Plagiarism is a serious academic offense.', category: 'academic', level: 'basic' },
  { word: 'bibliography', phonetic: '/ˌbɪbliˈɒɡrəfi/', meaning: 'thư mục tham khảo', example: 'The bibliography lists all referenced works.', category: 'academic', level: 'basic' },

  // Research
  { word: 'variable', phonetic: '/ˈveəriəbl/', meaning: 'biến số', example: 'The independent variable was measured weekly.', category: 'research', level: 'basic' },
  { word: 'sample size', phonetic: '/ˈsɑːmpl saɪz/', meaning: 'cỡ mẫu', example: 'The sample size of 200 participants is statistically significant.', category: 'research', level: 'intermediate' },
  { word: 'correlation', phonetic: '/ˌkɒrəˈleɪʃn/', meaning: 'tương quan', example: 'There is a strong correlation between education and income.', category: 'research', level: 'intermediate' },
  { word: 'validity', phonetic: '/vəˈlɪdəti/', meaning: 'tính giá trị', example: 'The validity of the survey was confirmed through pilot testing.', category: 'research', level: 'advanced' },
  { word: 'reliability', phonetic: '/rɪˌlaɪəˈbɪləti/', meaning: 'độ tin cậy', example: "The instrument's reliability was assessed using Cronbach's alpha.", category: 'research', level: 'advanced' },
  { word: 'significance', phonetic: '/sɪɡˈnɪfɪkəns/', meaning: 'ý nghĩa (thống kê)', example: 'The results showed statistical significance at p < 0.05.', category: 'research', level: 'intermediate' },
  { word: 'bias', phonetic: '/baɪəs/', meaning: 'thiên kiến', example: 'Selection bias was minimized through random sampling.', category: 'research', level: 'intermediate' },
  { word: 'framework', phonetic: '/ˈfreɪmwɜːk/', meaning: 'khung lý thuyết', example: 'The theoretical framework is based on Porter\'s Five Forces.', category: 'research', level: 'intermediate' },

  // Presentation
  { word: 'defense', phonetic: '/dɪˈfens/', meaning: 'bảo vệ (luận văn)', example: 'The thesis defense is scheduled for next Friday.', category: 'presentation', level: 'basic' },
  { word: 'panel', phonetic: '/ˈpænl/', meaning: 'hội đồng', example: 'The panel consists of three experienced professors.', category: 'presentation', level: 'basic' },
  { word: 'rebuttal', phonetic: '/rɪˈbʌtl/', meaning: 'phản biện', example: 'She prepared a strong rebuttal for each expected question.', category: 'presentation', level: 'advanced' },
  { word: 'slide deck', phonetic: '/slaɪd dek/', meaning: 'bộ slide', example: 'The slide deck contains 25 well-designed slides.', category: 'presentation', level: 'basic' },
  { word: 'key findings', phonetic: '/kiː ˈfaɪndɪŋz/', meaning: 'phát hiện chính', example: 'The key findings are summarized in chapter 5.', category: 'presentation', level: 'basic' },
  { word: 'conclusion', phonetic: '/kənˈkluːʒn/', meaning: 'kết luận', example: 'In conclusion, the study confirms the initial hypothesis.', category: 'presentation', level: 'basic' },
  { word: 'recommendation', phonetic: '/ˌrekəmenˈdeɪʃn/', meaning: 'khuyến nghị', example: 'Based on our findings, we offer three recommendations.', category: 'presentation', level: 'intermediate' },
  { word: 'implication', phonetic: '/ˌɪmplɪˈkeɪʃn/', meaning: 'hàm ý', example: 'The implications of this research extend to policy-making.', category: 'presentation', level: 'advanced' },

  // Business / International Trade
  { word: 'charter party', phonetic: '/ˈtʃɑːtər ˈpɑːti/', meaning: 'hợp đồng thuê tàu', example: 'The charter party specifies the freight rate and voyage details.', category: 'business', level: 'advanced' },
  { word: 'bill of lading', phonetic: '/bɪl əv ˈleɪdɪŋ/', meaning: 'vận đơn', example: 'A bill of lading is a crucial document in international shipping.', category: 'business', level: 'advanced' },
  { word: 'logistics', phonetic: '/ləˈdʒɪstɪks/', meaning: 'hậu cần', example: 'The logistics department handles all shipping arrangements.', category: 'business', level: 'intermediate' },
  { word: 'supply chain', phonetic: '/səˈplaɪ tʃeɪn/', meaning: 'chuỗi cung ứng', example: 'Supply chain disruptions affected delivery times.', category: 'business', level: 'intermediate' },
  { word: 'tariff', phonetic: '/ˈtærɪf/', meaning: 'thuế quan', example: 'New tariffs were imposed on imported goods.', category: 'business', level: 'intermediate' },
  { word: 'export', phonetic: '/ˈekspɔːt/', meaning: 'xuất khẩu', example: 'Vietnam is a major exporter of rice and coffee.', category: 'business', level: 'basic' },
  { word: 'import', phonetic: '/ˈɪmpɔːt/', meaning: 'nhập khẩu', example: 'The country relies on imports for electronic components.', category: 'business', level: 'basic' },
  { word: 'freight', phonetic: '/freɪt/', meaning: 'hàng hóa vận chuyển', example: 'Freight costs have increased due to fuel prices.', category: 'business', level: 'intermediate' },
  { word: 'customs', phonetic: '/ˈkʌstəmz/', meaning: 'hải quan', example: 'All goods must pass through customs inspection.', category: 'business', level: 'basic' },
  { word: 'trade deficit', phonetic: '/treɪd ˈdefɪsɪt/', meaning: 'thâm hụt thương mại', example: 'The trade deficit widened in the last quarter.', category: 'business', level: 'advanced' },
];

export interface Phrase {
  english: string;
  vietnamese: string;
  situation: string;
}

export const phrasesData: Phrase[] = [
  // Opening
  { english: 'Good morning, members of the panel. My name is...', vietnamese: 'Xin chào hội đồng. Tôi tên là...', situation: 'opening' },
  { english: 'I would like to present my thesis on the topic of...', vietnamese: 'Tôi xin trình bày luận văn về chủ đề...', situation: 'opening' },
  { english: 'The purpose of my research is to...', vietnamese: 'Mục đích nghiên cứu của tôi là...', situation: 'opening' },

  // Methodology
  { english: 'The research methodology employed in this study includes...', vietnamese: 'Phương pháp nghiên cứu sử dụng trong nghiên cứu này bao gồm...', situation: 'methodology' },
  { english: 'Data was collected through surveys and interviews.', vietnamese: 'Dữ liệu được thu thập thông qua khảo sát và phỏng vấn.', situation: 'methodology' },

  // Results
  { english: 'The results indicate that...', vietnamese: 'Kết quả cho thấy rằng...', situation: 'results' },
  { english: 'As you can see from this chart...', vietnamese: 'Như bạn có thể thấy từ biểu đồ này...', situation: 'results' },
  { english: 'The data reveals a significant correlation between...', vietnamese: 'Dữ liệu cho thấy mối tương quan đáng kể giữa...', situation: 'results' },

  // Q&A Defense
  { english: 'That is an excellent question. Let me explain...', vietnamese: 'Đó là một câu hỏi tuyệt vời. Cho phép tôi giải thích...', situation: 'qa' },
  { english: 'I appreciate your feedback. In response to your question...', vietnamese: 'Tôi đánh giá cao phản hồi của thầy/cô. Để trả lời câu hỏi...', situation: 'qa' },
  { english: 'To address your concern about...', vietnamese: 'Để giải đáp thắc mắc của thầy/cô về...', situation: 'qa' },
  { english: 'That is a limitation I acknowledge, and I would suggest...', vietnamese: 'Đó là hạn chế tôi nhận thức được, và tôi đề xuất...', situation: 'qa' },

  // Closing
  { english: 'In conclusion, my research demonstrates that...', vietnamese: 'Tóm lại, nghiên cứu của tôi chứng minh rằng...', situation: 'closing' },
  { english: 'Thank you for your time and valuable feedback.', vietnamese: 'Cảm ơn thầy/cô đã dành thời gian và phản hồi quý báu.', situation: 'closing' },
  { english: 'I welcome any further questions or suggestions.', vietnamese: 'Tôi sẵn sàng tiếp nhận thêm câu hỏi hoặc góp ý.', situation: 'closing' },
];
