// Multer/busboy giải mã trường `filename` của multipart theo latin1 (binary),
// nên tên file tiếng Việt (UTF-8) bị biến thành mojibake (vd: "Báo cáo" → "BÃ¡o cÃ¡o").
// Hàm này giải mã lại latin1 → utf8 để khôi phục tên gốc.
//
// An toàn 2 chiều: nếu chuỗi đã chứa ký tự Unicode "thật" (code point > 255) thì
// nó đã được giải mã đúng → trả nguyên trạng, tránh giải mã 2 lần gây hỏng.
export function decodeMultipartFilename(name: string): string {
  if (!name) return name;
  // Đã có ký tự ngoài dải latin1 ⇒ không phải chuỗi latin1 thô, giữ nguyên.
  for (let i = 0; i < name.length; i++) {
    if (name.charCodeAt(i) > 0xff) return name;
  }
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  // Nếu giải mã ra ký tự thay thế (U+FFFD) thì bytes không phải UTF-8 hợp lệ
  // (vd tên thuần ASCII hoặc latin1 thật) ⇒ giữ nguyên tên gốc cho an toàn.
  return decoded.includes('�') ? name : decoded;
}
