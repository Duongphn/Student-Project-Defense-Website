import assert from 'assert';
import { decodeMultipartFilename } from '../src/utils/decodeFilename';

// Mô phỏng đúng cách multer/busboy đưa filename ra: bytes UTF-8 bị đọc như latin1.
const asLatin1 = (s: string) => Buffer.from(s, 'utf8').toString('latin1');

// 1) Tên tiếng Việt có dấu ngoài dải latin1 (ă, ơ, ề, ố, Đ) — case hỏng kinh điển.
assert.equal(decodeMultipartFilename(asLatin1('Báo cáo tốt nghiệp.docx')), 'Báo cáo tốt nghiệp.docx');
assert.equal(decodeMultipartFilename(asLatin1('Đề tài nghiên cứu.pdf')), 'Đề tài nghiên cứu.pdf');
assert.equal(decodeMultipartFilename(asLatin1('Kế hoạch kinh doanh.pptx')), 'Kế hoạch kinh doanh.pptx');

// 2) Tên tiếng Việt chỉ gồm ký tự trong dải latin1 (á, ô) nhưng đã ĐÚNG sẵn:
//    không được phá (bytes không tạo thành UTF-8 hợp lệ → giữ nguyên).
assert.equal(decodeMultipartFilename('Báo.docx'), 'Báo.docx');
assert.equal(decodeMultipartFilename('café.txt'), 'café.txt');

// 3) ASCII thuần — no-op.
assert.equal(decodeMultipartFilename('report-final_v2.PDF'), 'report-final_v2.PDF');

// 4) Đã chứa ký tự Unicode thật (code point > 255) ⇒ giữ nguyên, tránh giải mã 2 lần.
assert.equal(decodeMultipartFilename('Đồ án.docx'), 'Đồ án.docx');

// 5) Rỗng / biên.
assert.equal(decodeMultipartFilename(''), '');

console.log('decodeFilename tests passed');
