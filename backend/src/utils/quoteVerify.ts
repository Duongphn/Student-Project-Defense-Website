// Kiểm tra một quote AI sinh ra có thực sự xuất hiện trong document hay không.
// Chuẩn hoá khoảng trắng và bỏ ký tự thừa trước khi so khớp.

function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

// Sliding window containment: yêu cầu ít nhất MIN_OVERLAP ký tự liên tiếp
// của quote xuất hiện trong text. Đối với quote ngắn (< 60 ký tự) yêu cầu match toàn bộ.
const MIN_OVERLAP = 60;

// Với quote dài, không chấp nhận chỉ vì 1 cửa sổ nhỏ trùng khớp: yêu cầu đoạn
// liên tục khớp dài nhất phải bao phủ ít nhất COVERAGE_RATIO phần độ dài quote.
// 0.8 cho phép ~20% sai lệch (dấu câu/khoảng trắng đã được chuẩn hoá) nhưng
// chặn trường hợp ~70% nội dung bịa đặt bọc quanh 1 đoạn thật.
const COVERAGE_RATIO = 0.8;

// Tìm độ dài của đoạn con liên tục dài nhất của `needle` xuất hiện trong `haystack`.
function longestContiguousMatch(haystack: string, needle: string): number {
  let best = 0;
  for (let i = 0; i < needle.length; i++) {
    // Bỏ qua nếu phần còn lại không thể vượt qua kết quả tốt nhất hiện tại.
    if (needle.length - i <= best) break;
    // Mở rộng đoạn bắt đầu từ i đến khi haystack không còn chứa nó.
    let len = best + 1;
    while (i + len <= needle.length && haystack.includes(needle.slice(i, i + len))) {
      best = len;
      len++;
    }
  }
  return best;
}

export function verifyQuote(documentText: string, quote: string | undefined | null): boolean {
  if (!quote || typeof quote !== 'string') return false;

  const normDoc = normalize(documentText);
  const normQuote = normalize(quote);

  if (normQuote.length === 0) return false;
  if (normDoc.includes(normQuote)) return true;

  if (normQuote.length <= MIN_OVERLAP) return false;

  // Quote dài: ngoài việc cần >= MIN_OVERLAP ký tự liên tiếp khớp, đoạn khớp
  // liên tục dài nhất còn phải bao phủ >= COVERAGE_RATIO độ dài quote. Điều này
  // ngăn việc một quote bị bịa phần lớn vẫn pass chỉ nhờ 1 đoạn thật 60 ký tự.
  const required = Math.max(MIN_OVERLAP, Math.ceil(COVERAGE_RATIO * normQuote.length));
  return longestContiguousMatch(normDoc, normQuote) >= required;
}

// Jaccard similarity giữa hai chuỗi câu hỏi (token-level). Dùng để khử trùng lặp Q&A.
export function questionSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalize(a).split(' ').filter((t) => t.length > 2));
  const tokensB = new Set(normalize(b).split(' ').filter((t) => t.length > 2));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersect = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) intersect++;
  });
  const union = tokensA.size + tokensB.size - intersect;
  return union === 0 ? 0 : intersect / union;
}
