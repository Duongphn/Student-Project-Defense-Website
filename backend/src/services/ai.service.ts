import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import path from 'path';
import { env } from '../config/env';
const pdfParse = require('pdf-parse');

// Use the API key from environment variables
const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

export class AIService {
  /**
   * Helper function to extract text from an uploaded file
   */
  static async extractTextFromFile(fileUrl: string, type: string): Promise<string> {
    const filePath = path.resolve(fileUrl.replace('/uploads/', 'uploads/'));
    
    if (!fs.existsSync(filePath)) {
      return 'Nội dung tài liệu không khả dụng do không tìm thấy file.';
    }
    
    if (type === 'pdf') {
      try {
        const dataBuffer = fs.readFileSync(filePath);
        const data = await pdfParse(dataBuffer);
        return data.text;
      } catch (err) {
        console.error('Error parsing PDF', err);
        return 'Lỗi khi đọc file PDF.';
      }
    }
    
    // For PPT or video, we could implement other parsers, but for now we return a placeholder.
    return `Nội dung văn bản không khả dụng cho định dạng ${type}.`;
  }

  /**
   * Generate an analysis result for a document using Gemini AI.
   * This uses STRICT MODE prompt to prevent hallucination.
   */
  static async generateAnalysis(document: any) {
    const textContent = await this.extractTextFromFile(document.fileUrl, document.type);
    
    const prompt = `YÊU CẦU TỐI THƯỢNG (CRITICAL SYSTEM INSTRUCTION):
1. BẠN CHỈ ĐƯỢC PHÉP sử dụng thông tin có trong tài liệu được đính kèm.
2. TUYỆT ĐỐI KHÔNG sử dụng kiến thức bên ngoài, KHÔNG tự bịa ra số liệu, thuật ngữ hay lý thuyết nếu nó không xuất hiện trong tài liệu.
3. Nếu tài liệu thiếu thông tin (ví dụ: thiếu mô tả thuật toán), hãy chỉ rõ "Tài liệu không đề cập" và cho điểm phù hợp.

Tài liệu đồ án:
"""
${textContent.substring(0, 150000)}
"""

Hãy đánh giá đồ án này. Trả về đúng định dạng JSON sau, không có markdown formatting hay text khác:
{
  "overallScore": number (0-10, 1 chữ số thập phân),
  "report": {
    "score": number,
    "criteria": [
      { "name": "Research problem", "score": number, "sublabel": "Mô tả ngắn" },
      { "name": "Literature review", "score": number, "sublabel": "Mô tả ngắn" },
      { "name": "Methodology", "score": number, "sublabel": "Mô tả ngắn" },
      { "name": "Data analysis", "score": number, "sublabel": "Mô tả ngắn" },
      { "name": "Results", "score": number, "sublabel": "Mô tả ngắn" },
      { "name": "Conclusion", "score": number, "sublabel": "Mô tả ngắn" }
    ],
    "strengths": [string],
    "improvements": [string],
    "suggestions": [string]
  },
  "content": {
    "score": number,
    "criteria": [
      { "name": "Academic vocabulary", "score": number, "level": "Mức độ (ví dụ: Good, Intermediate)", "note": "Nhận xét" },
      { "name": "Grammar accuracy", "score": number, "level": "Mức độ", "note": "Nhận xét" },
      { "name": "Coherence", "score": number, "level": "Mức độ", "note": "Nhận xét" },
      { "name": "Clarity", "score": number, "level": "Mức độ", "note": "Nhận xét" }
    ],
    "strengths": [string],
    "suggestions": [string]
  },
  "performance": {
    "score": number,
    "criteria": [
      { "name": "Structure", "score": number, "sublabel": "Mô tả" },
      { "name": "Depth of detail", "score": number, "sublabel": "Mô tả" }
    ],
    "metrics": {
      "speakingSpeed": "N/A",
      "pauseRate": "N/A",
      "fillerWords": "N/A",
      "pronunciation": "N/A",
      "bodyLanguage": "N/A",
      "voiceVariation": "N/A"
    },
    "strengths": ["Dựa trên cấu trúc văn bản", "Cách tổ chức thông tin"],
    "suggestions": ["Cần làm rõ thêm ở phần ..."],
    "overallComment": "Nhận xét tổng quan về chất lượng tài liệu và sự chuẩn bị."
  },
  "qaScore": number (0)
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      }
    });

    const resultText = response.text || '';
    try {
      return JSON.parse(resultText);
    } catch (e) {
      console.error('Parse JSON failed for generateAnalysis:', e, resultText);
      throw new Error('AI analysis failed to produce valid JSON');
    }
  }

  /**
   * Generate Q&A questions for a document using Gemini AI.
   * Enforces quoting the document.
   */
  static async generateQuestions(document: any, count: number, difficulty: string) {
    const textContent = document ? await this.extractTextFromFile(document.fileUrl, document.type) : 'Không có nội dung.';
    
    const prompt = `SYSTEM: Bạn là hội đồng phản biện. Đọc kỹ đồ án đính kèm.
Nhiệm vụ: Tạo ra ${count} câu hỏi phản biện, mức độ khó (dựa trên thang đo tư duy): ${difficulty}.

LUẬT QUAN TRỌNG:
1. TẤT CẢ câu hỏi phải được bắt nguồn từ một "Trích dẫn cụ thể" (Quote) có trong đồ án.
2. Không hỏi lý thuyết suông. Hãy hỏi về những giới hạn, sai số, lý do lựa chọn công nghệ, hoặc quyết định cụ thể mà sinh viên đã viết trong báo cáo.

Tài liệu:
"""
${textContent.substring(0, 150000)}
"""

Hãy trả về định dạng JSON array với format sau, không có markdown formatting hay text khác:
[
  {
    "quote": "Câu trích dẫn chính xác từ bài làm của sinh viên",
    "question": "Câu hỏi phản biện",
    "difficulty": "${difficulty}",
    "category": "Danh mục (ví dụ: Methodology, Results, Limitations)"
  }
]`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      }
    });

    try {
      const qList = JSON.parse(response.text || '[]');
      return qList.map((q: any) => ({
        ...q,
        userAnswer: '',
        aiScore: 0,
        criteria: [],
        aiFeedback: '',
        betterAnswer: '',
      }));
    } catch (e) {
      console.error('Parse JSON failed for generateQuestions:', e, response.text);
      throw new Error('AI question generation failed to produce valid JSON');
    }
  }

  /**
   * Grade a user's answer using Gemini AI and Google Search Grounding to verify external facts.
   */
  static async gradeAnswer(questionObj: any, answer: string, document?: any) {
    const textContent = document ? await this.extractTextFromFile(document.fileUrl, document.type) : '';

    const prompt = `Bạn là hội đồng phản biện chấm điểm câu trả lời của sinh viên.
Tài liệu của sinh viên:
"""
${textContent.substring(0, 50000)}
"""

Câu trích dẫn từ đồ án: "${questionObj.quote}"
Câu hỏi: "${questionObj.question}"
Câu trả lời của sinh viên: "${answer}"

Hãy đánh giá câu trả lời của sinh viên dựa trên độ chính xác thực tế, kiến thức trong tài liệu và các nguồn thông tin uy tín.
Trả về kết quả dưới định dạng JSON sau, không có markdown formatting hay text khác:
{
  "aiScore": number (0-10, có 1 chữ số thập phân),
  "criteria": [
    { "key": "relevance", "label": "Độ liên quan", "sublabel": "Đúng trọng tâm câu hỏi", "score": number },
    { "key": "depth", "label": "Chiều sâu", "sublabel": "Phân tích chi tiết, có dẫn chứng", "score": number },
    { "key": "clarity", "label": "Rõ ràng", "sublabel": "Trình bày mạch lạc, dễ hiểu", "score": number },
    { "key": "evidence", "label": "Dẫn chứng thực tế", "sublabel": "Độ chính xác của kiến thức chuyên môn", "score": number }
  ],
  "aiFeedback": "Nhận xét chi tiết về điểm mạnh, điểm yếu, và tính chính xác của các luận điểm sinh viên đưa ra.",
  "betterAnswer": "Câu trả lời mẫu gợi ý"
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        // Enable Google Search Grounding
        tools: [{ googleSearch: {} }],
      }
    });

    try {
      return JSON.parse(response.text || '{}');
    } catch (e) {
      console.error('Parse JSON failed for gradeAnswer:', e, response.text);
      throw new Error('AI grading failed to produce valid JSON');
    }
  }
}
