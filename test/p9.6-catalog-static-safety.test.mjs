import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const directory = new URL('../p9.6/catalog/', import.meta.url);
const root = directory.pathname;
const files = readdirSync(root).filter((name) => /^q\d{2}-.*\.sql$/.test(name)).sort();

function stripCommentsAndQuotedText(sql) {
  return sql
    .replace(/--[^\r\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:''|[^'])*'/g, "''")
    .replace(/"(?:\"|[^"])*"/g, '""');
}

test('P9.6 catalog query suite exists and is non-empty', () => {
  assert.ok(files.length >= 4, 'expected at least Q01–Q04');
  for (const file of files) {
    assert.ok(readFileSync(join(root, file), 'utf8').trim().length > 0, file);
  }
});

for (const file of files) {
  test(`${file} passes static read-only source guard`, () => {
    const source = readFileSync(join(root, file), 'utf8');
    assert.doesNotMatch(source, /^\s*\\/m, 'psql meta-commands are prohibited');
    const scan = stripCommentsAndQuotedText(source);
    const tokens = scan.match(/[A-Za-z_][A-Za-z_0-9$]*/g) ?? [];
    assert.ok(tokens.length > 0, 'query must contain SQL tokens');
    assert.ok(['SELECT', 'WITH'].includes(tokens[0].toUpperCase()), 'query must start with SELECT or WITH');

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
    assert.ok(semicolons <= 1, 'one statement only');
    assert.ok(!scan.includes('\\\\'), 'backslash commands are prohibited');
    assert.match(scan.trim(), /;?\s*$/, 'query must terminate cleanly');
  });
}
