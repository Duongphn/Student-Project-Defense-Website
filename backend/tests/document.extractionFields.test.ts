import assert from 'assert';
import { DocumentModel } from '../src/models/Document';

assert.ok(DocumentModel.schema.path('extractedText'), 'extractedText path missing');
assert.ok(DocumentModel.schema.path('extractionMethod'), 'extractionMethod path missing');
assert.ok(DocumentModel.schema.path('extractedPages'), 'extractedPages path missing');

const methodEnum = (DocumentModel.schema.path('extractionMethod') as any).enumValues as string[];
assert.ok(methodEnum.includes('vision'), 'extractionMethod must allow vision');
assert.ok(methodEnum.includes('text-layer'), 'extractionMethod must allow text-layer');

console.log('document.extractionFields tests passed');
