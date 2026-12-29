import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../p9.6/catalog/', import.meta.url).pathname;
const files = readdirSync(root).filter((name) => /^q\d{2}-.*\.sql$/.test(name)).sort();

function stripCommentsAndQuotedText(sql) {
  // Deliberately reject dollar quoting rather than attempting to parse procedural bodies.
  assert.doesNotMatch(sql, /\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/, 'dollar-quoted bodies are outside the catalog query subset');
  let out = '';
  let i = 0;
  let blockDepth = 0;
  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (blockDepth > 0) {
      if (ch === '/' && next === '*') { blockDepth++; i += 2; continue; }
      if (ch === '*' && next === '/') { blockDepth--; i += 2; continue; }
      i++; continue;
    }
    if (ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (ch === '/' && next === '*') { blockDepth = 1; i += 2; continue; }
    if (ch === "'" || ch === '"') {
      const quote = ch;
      out += ' ';
      i++;
      let closed = false;
      while (i < sql.length) {
        if (sql[i] === quote && sql[i + 1] === quote) { i += 2; continue; }
        if (sql[i] === quote) { i++; closed = true; break; }
        i++;
      }
      assert.equal(closed, true, 'unterminated quoted text');
      continue;
    }
    out += ch;
    i++;
  }
  assert.equal(blockDepth, 0, 'unterminated block comment');
  return out;
}

test('P9.6 catalog query suite exists and is non-empty', () => {
  assert.equal(files.length, 13, 'expected exactly Q01–Q13');
  for (const file of files) assert.ok(readFileSync(join(root, file), 'utf8').trim().length > 0, file);
});

for (const file of files) {
  test(`${file} passes static read-only source guard`, () => {
    const source = readFileSync(join(root, file), 'utf8');
    assert.doesNotMatch(source, /^\s*\\/m, 'psql meta-commands are prohibited');
    const scan = stripCommentsAndQuotedText(source);
    const tokens = scan.match(/[A-Za-z_][A-Za-z_0-9$]*/g) ?? [];
    assert.ok(tokens.length > 0, 'query must contain SQL tokens');
    assert.ok(['SELECT', 'WITH'].includes(tokens[0].toUpperCase()), 'catalog query must start with SELECT or WITH');

    const forbidden = new Set([
      'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'UPSERT', 'TRUNCATE',
      'CREATE', 'ALTER', 'DROP', 'GRANT', 'REVOKE', 'COMMENT',
      'DO', 'CALL', 'COPY', 'VACUUM', 'ANALYZE', 'REFRESH',
      'CLUSTER', 'REINDEX', 'DISCARD', 'RESET', 'SET', 'PREPARE',
      'EXECUTE', 'DEALLOCATE', 'LISTEN', 'NOTIFY', 'LOAD'
    ]);
    const found = tokens.map((token) => token.toUpperCase()).filter((token) => forbidden.has(token));
    assert.deepEqual(found, [], `forbidden SQL keywords: ${found.join(', ')}`);

    const semicolons = (scan.match(/;/g) ?? []).length;
    assert.equal(semicolons, 1, 'exactly one statement terminator is required');
    assert.match(scan.trim(), /;$/, 'statement must end with semicolon');
    assert.doesNotMatch(scan, /\\\\/, 'backslash commands are prohibited');
  });
}


test('Q08 decodes PostgreSQL trigger type and enablement metadata', () => {
  const source = readFileSync(join(root, 'q08-trigger-bindings.sql'), 'utf8');
  for (const fragment of [
    "WHEN 'O' THEN 'origin_or_local'",
    "WHEN 'D' THEN 'disabled'",
    "WHEN 'R' THEN 'replica'",
    "WHEN 'A' THEN 'always'",
    "(trigger.tgtype & 1) = 1",
    "(trigger.tgtype & 2) = 2",
    "(trigger.tgtype & 4) = 4",
    "(trigger.tgtype & 8) = 8",
    "(trigger.tgtype & 16) = 16",
    "(trigger.tgtype & 32) = 32",
    "(trigger.tgtype & 64) = 64",
    "trigger.tgdeferrable",
    "trigger.tginitdeferred",
    "trigger.tgnargs"
  ]) assert.ok(source.includes(fragment), `Q08 missing decoder fragment: ${fragment}`);
});

test('Q09 preserves generic descriptions for dependency object classes', () => {
  const source = readFileSync(join(root, 'q09-dependency-graph.sql'), 'utf8');
  assert.match(source, /pg_catalog\\.pg_describe_object\\(dependency\\.classid/);
  assert.match(source, /pg_catalog\\.pg_describe_object\\(dependency\\.refclassid/);
  assert.match(source, /dependent_proc_ns\\.nspname/);
  assert.match(source, /referenced_proc_ns\\.nspname/);
});


test('static guard handles doubled quote delimiters without exposing quoted keywords', () => {
  const scan = stripCommentsAndQuotedText("SELECT 'it''s UPDATE' AS label, \"a\"\"b\" FROM pg_catalog.pg_class;");
  assert.match(scan, /^SELECT .* FROM pg_catalog\\.pg_class;$/);
  assert.doesNotMatch(scan, /UPDATE/);
});

test('static guard limitation: PostgreSQL E-string escaped quote is not fully modeled', () => {
  assert.throws(() => stripCommentsAndQuotedText('SELECT "broken;'), /unterminated quoted text/);
  const escaped = String.raw`SELECT E'it\\'s UPDATE';`;
  const scan = stripCommentsAndQuotedText(escaped);
  assert.match(scan, /UPDATE/, 'lexical scanner exposes text after E-string escaped quote; parser validation remains required');
});

test('static guard accepts ordinary WITH query and hides quoted CTE text', () => {
  const scan = stripCommentsAndQuotedText("WITH sample AS (SELECT 'DROP TABLE' AS note) SELECT note FROM sample;");
  assert.match(scan, /^WITH sample AS \\(SELECT .*\\) SELECT note FROM sample;$/);
  assert.doesNotMatch(scan, /DROP/);
});

test('static guard documents function-call tokens as lexical input, not safety proof', () => {
  const scan = stripCommentsAndQuotedText("SELECT pg_catalog.current_database(), pg_catalog.current_setting('server_version');");
  assert.match(scan, /current_database/);
  assert.match(scan, /current_setting/);
});

test('static guard rejects common lexical bypass shapes', () => {
  assert.throws(() => stripCommentsAndQuotedText("SELECT 1; /* unterminated"), /unterminated block comment/);
  assert.throws(() => stripCommentsAndQuotedText("SELECT $$; DROP TABLE x;$$;"), /dollar-quoted bodies/);
  assert.throws(() => stripCommentsAndQuotedText("SELECT 'unterminated;"), /unterminated quoted text/);
  const hidden = stripCommentsAndQuotedText("SELECT 1 /* outer /* nested */ */; -- DROP TABLE x");
  assert.match(hidden, /^SELECT\s+1\s+\s*;\s*$/);
});
