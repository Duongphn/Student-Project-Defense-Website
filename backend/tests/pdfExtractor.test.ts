import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { DocumentTextExtractor } from '../src/services/documentTextExtractor.service';
import { getUploadDir } from '../src/utils/uploadPaths';

// Minimal one-page PDF carrying a known text string (incl. a "slide"-style line).
const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 70>>stream
BT /F1 24 Tf 72 700 Td (Hello Slide Defense Test 12345 ABCDEFG) Tj ET
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
xref
0 6
0000000000 65535 f
trailer<</Root 1 0 R/Size 6>>
startxref
0
%%EOF`;

async function main() {
  const fileName = `__pdfparse_test_${Date.now()}.pdf`;
  const filePath = path.join(getUploadDir(), fileName);
  fs.writeFileSync(filePath, PDF);

  try {
    const res = await DocumentTextExtractor.extract(`/uploads/${fileName}`, 'pdf');

    // The extractor must actually pull text out of the PDF (regression: pdf-parse v2
    // is a class, not a callable — calling it as a function threw and produced
    // empty text + the "Lỗi khi đọc file PDF." warning for every PDF).
    assert.ok(
      res.plainText.includes('Hello Slide Defense Test'),
      `expected extracted PDF text, got: ${JSON.stringify(res.plainText.slice(0, 120))}`,
    );
    assert.ok(
      !res.warnings.includes('Lỗi khi đọc file PDF.'),
      `unexpected hard-error warning: ${res.warnings.join(' | ')}`,
    );
    assert.equal(res.sourceType, 'pdf');
    assert.ok(res.pagesOrSlides >= 1, `expected pagesOrSlides>=1, got ${res.pagesOrSlides}`);

    console.log('pdf extractor tests passed');
  } finally {
    try { fs.unlinkSync(filePath); } catch { /* ignore */ }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
