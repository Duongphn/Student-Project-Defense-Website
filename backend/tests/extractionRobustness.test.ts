import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { DocumentTextExtractor } from '../src/services/documentTextExtractor.service';
import { AIService } from '../src/services/ai.service';
import { ApiError } from '../src/utils/ApiError';
import { getUploadDir } from '../src/utils/uploadPaths';

// Known-good one-page PDF carrying a text string (same fixture style as pdfExtractor.test).
const VALID_PDF = `%PDF-1.4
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

async function testEmptyResultNotCached() {
  // REGRESSION (cache poisoning): a transient parse failure used to be cached for
  // 30 min, so a doc returned empty for every later analysis/Q&A/defense/English.
  // We force an identical cache key (same path + size + mtime) across a corrupt → valid
  // swap. The OLD code returns the cached empty (FAIL); the fix re-extracts (PASS).
  const dir = getUploadDir();
  const fileName = `__robust_cache_${Date.now()}.pdf`;
  const filePath = path.join(dir, fileName);
  const fixedTime = new Date('2020-01-01T00:00:00Z');

  // Corrupt content padded to the SAME byte length as the valid PDF so the cache
  // key (path:mtime:size) is identical after the swap.
  const validBytes = Buffer.byteLength(VALID_PDF);
  const corrupt = 'GARBAGE'.padEnd(validBytes, ' ');
  assert.equal(Buffer.byteLength(corrupt), validBytes, 'corrupt must match valid size');

  try {
    fs.writeFileSync(filePath, corrupt);
    fs.utimesSync(filePath, fixedTime, fixedTime);
    const bad = await DocumentTextExtractor.extract(`/uploads/${fileName}`, 'pdf');
    assert.equal(bad.plainText, '', `corrupt PDF should extract empty, got ${bad.plainText.length} chars`);

    // Same path, same size, same mtime → identical cache key.
    fs.writeFileSync(filePath, VALID_PDF);
    fs.utimesSync(filePath, fixedTime, fixedTime);
    const good = await DocumentTextExtractor.extract(`/uploads/${fileName}`, 'pdf');
    assert.ok(
      good.plainText.includes('Hello Slide Defense Test'),
      `empty result must NOT be cached — expected re-extracted text, got: ${JSON.stringify(good.plainText.slice(0, 80))}`,
    );
  } finally {
    try { fs.unlinkSync(filePath); } catch { /* ignore */ }
  }
}

async function testExtractionWarnings() {
  // The user-facing "why was my file rejected" reasons come from these warnings.
  const missing = await DocumentTextExtractor.extract('/uploads/__does_not_exist__.pptx', 'ppt');
  assert.equal(missing.plainText, '');
  assert.ok(missing.warnings.some((w) => w.includes('Không tìm thấy file')), `got: ${missing.warnings.join('|')}`);

  const video = await DocumentTextExtractor.extract('/uploads/__x__.mp4', 'video');
  assert.equal(video.plainText, '');
  assert.ok(video.warnings.length > 0, 'video should carry a warning');
}

async function testGenerateQuestionsGuardsEmptyDoc() {
  // generateQuestions must throw a 400 BEFORE any AI call when the doc has no text,
  // so defense/Q&A surface a clear error instead of "no content" questions (and no credit charge).
  let threw: any;
  try {
    await AIService.generateQuestions(
      { fileUrl: '/uploads/__missing_for_guard__.pdf', type: 'pdf' },
      3,
      'mixed',
      'thesis_defense',
    );
  } catch (e) {
    threw = e;
  }
  assert.ok(threw instanceof ApiError, 'expected ApiError');
  assert.equal(threw.statusCode, 400, `expected 400, got ${threw?.statusCode}`);
  assert.ok(/không/i.test(threw.message), `expected a reason message, got: ${threw?.message}`);
}

async function main() {
  await testEmptyResultNotCached();
  await testExtractionWarnings();
  await testGenerateQuestionsGuardsEmptyDoc();
  console.log('extraction robustness tests passed');
}

main().catch((e) => { console.error(e); process.exit(1); });
