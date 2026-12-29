import assert from "node:assert/strict";
import fs from "node:fs";

const proposal = fs.readFileSync("docs/03-implementation/D5.9-DOCUMENT-DIRECT-DML-REVOCATION-PROPOSAL.md","utf8");
const edge = fs.readFileSync("supabase/functions/mta-api/index.ts","utf8");
assert.match(proposal,/SECURITY FINDING \/ CHANGE PROPOSED \/ NOT APPLIED/);
assert.match(proposal,/revoke insert, update, delete, truncate\s+on table public\.mta_documents/i);
assert.match(proposal,/grant select on table public\.mta_documents to authenticated/i);
assert.match(proposal,/Production remains NO-GO/);
assert.match(edge,/DOCUMENT_CANONICAL_COMMAND_REQUIRED/);
console.log("D5.9 PASS: direct document DML gap is recorded and revocation remains an unapplied proposal");
