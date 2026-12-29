import assert from 'node:assert/strict';
import fs from 'node:fs';

const runtime = fs.readFileSync('web/mta-app-runtime-full.js', 'utf8');
const adapter = fs.readFileSync('web/mta-production-state-adapter-v1.js', 'utf8');
const retrieval = fs.readFileSync('web/daily-guard-report-d57.js', 'utf8');

assert.match(runtime, /function productionDocumentLocked\(\)/);
assert.match(runtime, /function assertProductionDocumentCapability\(action\)/);
assert.match(runtime, /PRODUCTION_DOCUMENT_WORKFLOW_LOCKED/);
assert.match(runtime, /Dokumen operasional belum diaktifkan/);
assert.match(runtime, /Tidak ada data sintetis yang akan disimpan sebagai laporan operasional/);

for (const [name, source] of [
  ['CREATE_DRAFT', 'async function generateReport()'],
  ['VALIDATE', 'async function validateReport(id)'],
  ['GENERATE', 'async function generateValidatedReport(id)'],
  ['START_REVIEW', 'async function startReview(id)'],
  ['APPROVE', 'async function approveReport(id)'],
  ['REQUEST_CHANGES', 'async function requestReportChanges(id)'],
  ['CREATE_REVISION', 'async function reviseReport(id)'],
  ['FINALIZE', 'async function finalizeReport(id)'],
  ['DOWNLOAD_PDF', 'function downloadReport(id)'],
  ['PREVIEW', 'function previewReport(id)'],
  ['REVISION_HISTORY', 'function showRevisionHistory(id)'],
  ['BULK_DOWNLOAD', 'function prepareBulkDownloadManifest()'],
]) {
  const start = runtime.indexOf(source);
  assert.notEqual(start, -1, `missing function: ${source}`);
  const next = runtime.slice(start, start + 700);
  assert.match(next, new RegExp(`assertProductionDocumentCapability\\('${name}'\\)`), `missing production guard: ${name}`);
}

assert.match(adapter, /const PRODUCTION_MUTATIONS_ENABLED=false/);
assert.match(adapter, /const isProductionPersistenceEnabled=\(\)=>isProduction\(\)&&PRODUCTION_MUTATIONS_ENABLED/);
assert.match(retrieval, /disabledInProduction:true/);
assert.doesNotMatch(retrieval, /global\.mtaDailyGuardD57=Object\.freeze\(\{[^}]*createBulkManifest/s);

console.log('D5.8 PASS: production document lifecycle fails closed while canonical persistence/render/storage gates are unavailable');
