/**
 * Mock AI Service — trả về dữ liệu giả lập cho phân tích AI.
 * Sau này sẽ thay bằng OpenAI/Gemini API thực.
 */
export class AIService {
  /** Generate mock analysis result for a document */
  static generateAnalysis(documentType: string) {
    const reportScore = this.randomScore(6.5, 9.0);
    const contentScore = this.randomScore(6.0, 8.5);
    const performanceScore = this.randomScore(5.5, 8.0);
    const qaScore = this.randomScore(6.0, 9.0);

    const overallScore = parseFloat(
      (reportScore * 0.4 + contentScore * 0.25 + performanceScore * 0.2 + qaScore * 0.15).toFixed(1)
    );

    return {
      overallScore,
      report: {
        score: reportScore,
        criteria: [
          { name: 'Research problem', score: this.randomScore(6, 9), sublabel: 'Vấn đề nghiên cứu rõ ràng' },
          { name: 'Literature review', score: this.randomScore(5, 8), sublabel: 'Tổng quan tài liệu đầy đủ' },
          { name: 'Methodology', score: this.randomScore(6, 9), sublabel: 'Phương pháp phù hợp' },
          { name: 'Data analysis', score: this.randomScore(6, 8), sublabel: 'Phân tích dữ liệu chính xác' },
          { name: 'Results', score: this.randomScore(6, 9), sublabel: 'Kết quả rõ ràng' },
          { name: 'Discussion', score: this.randomScore(5, 8), sublabel: 'Bàn luận sâu sắc' },
          { name: 'Conclusion', score: this.randomScore(6, 9), sublabel: 'Kết luận logic' },
          { name: 'References', score: this.randomScore(7, 9), sublabel: 'Trích dẫn đúng chuẩn' },
          { name: 'Format', score: this.randomScore(7, 9), sublabel: 'Trình bày chuyên nghiệp' },
        ],
        strengths: [
          'Vấn đề nghiên cứu được xác định rõ ràng và có tính thực tiễn cao',
          'Phương pháp nghiên cứu phù hợp với mục tiêu đề tài',
          'Trình bày slide chuyên nghiệp, có hình ảnh minh hoạ',
        ],
        improvements: [
          'Phần Literature review cần mở rộng thêm nguồn quốc tế',
          'Cần bổ sung thêm phân tích dữ liệu định lượng',
        ],
        suggestions: [
          'Thêm biểu đồ so sánh kết quả với các nghiên cứu trước',
          'Bổ sung phần hạn chế của nghiên cứu và hướng phát triển',
        ],
      },
      content: {
        score: contentScore,
        criteria: [
          { name: 'Academic vocabulary', score: this.randomScore(6, 9), level: 'Intermediate', note: 'Phù hợp với trình độ' },
          { name: 'Grammar accuracy', score: this.randomScore(6, 8), level: 'Good', note: 'Một vài lỗi nhỏ' },
          { name: 'Coherence', score: this.randomScore(6, 9), level: 'Good', note: 'Logic mạch lạc' },
          { name: 'Argument strength', score: this.randomScore(5, 8), level: 'Fair', note: 'Cần bổ sung dẫn chứng' },
          { name: 'Clarity', score: this.randomScore(7, 9), level: 'Good', note: 'Rõ ràng, dễ hiểu' },
          { name: 'Technical terms', score: this.randomScore(6, 8), level: 'Good', note: 'Sử dụng đúng thuật ngữ' },
        ],
        strengths: [
          'Sử dụng từ vựng học thuật phong phú',
          'Cấu trúc câu đa dạng và chính xác',
        ],
        suggestions: [
          'Tăng cường sử dụng các cụm từ liên kết (transition words)',
          'Bổ sung thêm các thuật ngữ chuyên ngành tiếng Anh',
        ],
      },
      performance: {
        score: performanceScore,
        criteria: [
          { name: 'Pronunciation', score: this.randomScore(5, 8), sublabel: 'Phát âm tương đối rõ ràng' },
          { name: 'Fluency', score: this.randomScore(5, 8), sublabel: 'Nói tương đối trôi chảy' },
          { name: 'Pace', score: this.randomScore(6, 8), sublabel: 'Tốc độ vừa phải' },
          { name: 'Eye contact', score: this.randomScore(5, 7), sublabel: 'Cần cải thiện giao tiếp bằng mắt' },
          { name: 'Body language', score: this.randomScore(5, 8), sublabel: 'Ngôn ngữ cơ thể tự nhiên' },
          { name: 'Voice variation', score: this.randomScore(5, 7), sublabel: 'Cần thay đổi ngữ điệu đa dạng hơn' },
        ],
        metrics: {
          speakingSpeed: `${Math.floor(Math.random() * 30 + 130)} wpm`,
          pauseRate: `${Math.floor(Math.random() * 10 + 8)}%`,
          fillerWords: `${Math.floor(Math.random() * 5 + 2)} lần/phút`,
          pronunciation: `${Math.floor(Math.random() * 15 + 75)}%`,
          bodyLanguage: `${Math.floor(Math.random() * 15 + 65)}%`,
          voiceVariation: `${Math.floor(Math.random() * 20 + 60)}%`,
        },
        strengths: [
          'Tốc độ nói phù hợp với bài thuyết trình',
          'Giọng nói tự tin và rõ ràng',
        ],
        suggestions: [
          'Luyện tập phát âm các thuật ngữ chuyên ngành',
          'Sử dụng ngữ điệu đa dạng hơn để thu hút người nghe',
          'Tăng cường giao tiếp bằng mắt với hội đồng',
        ],
        overallComment: 'Bạn đã thể hiện khá tốt phần thuyết trình. Cần cải thiện thêm phát âm và ngữ điệu để tạo ấn tượng mạnh hơn.',
      },
      qaScore,
    };
  }

  /** Generate mock Q&A questions for a document */
  static generateQuestions(count: number, difficulty: string) {
    const allQuestions: Array<{ question: string; difficulty: 'easy' | 'medium' | 'hard'; category: string }> = [
      { question: 'What is the main research problem that your thesis addresses?', difficulty: 'easy', category: 'Research Problem' },
      { question: 'How did you conduct your literature review? What key sources did you rely on?', difficulty: 'easy', category: 'Literature Review' },
      { question: 'Can you explain your research methodology and why you chose this approach?', difficulty: 'medium', category: 'Methodology' },
      { question: 'What are the limitations of your study and how might they affect your results?', difficulty: 'medium', category: 'Limitations' },
      { question: 'How do your findings compare with previous research in this area?', difficulty: 'medium', category: 'Discussion' },
      { question: 'What practical implications does your research have for the industry?', difficulty: 'hard', category: 'Implications' },
      { question: 'If you could redo your research, what would you change and why?', difficulty: 'hard', category: 'Critical Thinking' },
      { question: 'How does your research contribute to the existing body of knowledge?', difficulty: 'medium', category: 'Contribution' },
      { question: 'Can you describe the data collection process in detail?', difficulty: 'easy', category: 'Data Collection' },
      { question: 'What ethical considerations did you take into account during your research?', difficulty: 'hard', category: 'Ethics' },
    ];

    let filtered = allQuestions;
    if (difficulty !== 'mixed') {
      filtered = allQuestions.filter(q => q.difficulty === difficulty);
    }

    // Shuffle and pick
    const shuffled = [...filtered].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length)).map(q => ({
      ...q,
      userAnswer: '',
      aiScore: 0,
      criteria: [],
      aiFeedback: '',
      betterAnswer: '',
    }));
  }

  /** Grade a user's answer (mock) */
  static gradeAnswer(question: string, answer: string) {
    const relevanceScore = Math.floor(Math.random() * 25 + 65);
    const depthScore = Math.floor(Math.random() * 30 + 55);
    const clarityScore = Math.floor(Math.random() * 20 + 70);
    const evidenceScore = Math.floor(Math.random() * 30 + 50);

    const avgScore = parseFloat(((relevanceScore + depthScore + clarityScore + evidenceScore) / 4 / 10).toFixed(1));

    return {
      aiScore: avgScore,
      criteria: [
        { key: 'relevance', label: 'Độ liên quan', sublabel: 'Câu trả lời đúng trọng tâm câu hỏi', score: relevanceScore },
        { key: 'depth', label: 'Chiều sâu', sublabel: 'Phân tích chi tiết, có dẫn chứng', score: depthScore },
        { key: 'clarity', label: 'Rõ ràng', sublabel: 'Trình bày mạch lạc, dễ hiểu', score: clarityScore },
        { key: 'evidence', label: 'Dẫn chứng', sublabel: 'Có số liệu hoặc ví dụ cụ thể', score: evidenceScore },
      ],
      aiFeedback: `Câu trả lời của bạn thể hiện sự hiểu biết về vấn đề. Điểm mạnh: trình bày rõ ràng và logic. Cần cải thiện: bổ sung thêm dẫn chứng cụ thể và số liệu để tăng tính thuyết phục.`,
      betterAnswer: `A comprehensive answer should include: 1) A clear definition of the concept, 2) Specific examples from your research, 3) Data or statistics to support your claims, 4) Connection to the broader research context, and 5) Acknowledgment of alternative perspectives.`,
    };
  }

  private static randomScore(min: number, max: number): number {
    return parseFloat((Math.random() * (max - min) + min).toFixed(1));
  }
}
