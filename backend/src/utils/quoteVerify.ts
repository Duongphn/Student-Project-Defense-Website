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

export function verifyQuote(documentText: string, quote: string | undefined | null): boolean {
  if (!quote || typeof quote !== 'string') return false;

  const normDoc = normalize(documentText);
  const normQuote = normalize(quote);

  if (normQuote.length === 0) return false;
  if (normDoc.includes(normQuote)) return true;

  if (normQuote.length <= MIN_OVERLAP) return false;

  // Quote dài: chấp nhận nếu có 1 đoạn liên tiếp >= MIN_OVERLAP ký tự khớp.
  for (let i = 0; i + MIN_OVERLAP <= normQuote.length; i++) {
    const slice = normQuote.slice(i, i + MIN_OVERLAP);
    if (normDoc.includes(slice)) return true;
  }
  return false;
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
