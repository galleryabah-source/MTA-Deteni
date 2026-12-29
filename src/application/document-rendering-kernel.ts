import { createHash } from "node:crypto";

export type DocumentOutputFormat = "DOCX" | "PDF";
export type DocumentTemplateAsset = Readonly<{
  templateId: string;
  version: string;
  effectiveFrom: string;
  sha256: string;
  bytes: Uint8Array;
  format: DocumentOutputFormat;
}>;
export type DocumentRenderRequest = Readonly<{
  documentId: string;
  sourceSnapshotSha256: string;
  template: DocumentTemplateAsset;
  data: Readonly<Record<string, unknown>>;
}>;
export type DocumentRendererPort = Readonly<{
  name: string;
  version: string;
  imageDigest: string;
  render: (request: DocumentRenderRequest) => Promise<Uint8Array>;
}>;
export type RenderedDocumentArtifact = Readonly<{
  documentId: string;
  templateId: string;
  templateVersion: string;
  templateSha256: string;
  sourceSnapshotSha256: string;
  rendererName: string;
  rendererVersion: string;
  rendererImageDigest: string;
  format: DocumentOutputFormat;
  contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | "application/pdf";
  sizeBytes: number;
  sha256: string;
  bytes: Uint8Array;
  deterministic: true;
}>;

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const HEX_256 = /^[a-f0-9]{64}$/;

export async function renderCertifiedDocument(input: Readonly<{
  request: DocumentRenderRequest;
  renderer: DocumentRendererPort;
  maxOutputBytes: number;
}>): Promise<RenderedDocumentArtifact> {
  const { request, renderer, maxOutputBytes } = input;
  if (!request.documentId.trim() || !request.template.templateId.trim() || !request.template.version.trim()) {
    throw new Error("DOCUMENT_RENDER_IDENTITY_REQUIRED");
  }
  if (!HEX_256.test(request.template.sha256) || sha256(request.template.bytes) !== request.template.sha256) {
    throw new Error("DOCUMENT_TEMPLATE_CHECKSUM_MISMATCH");
  }
  if (!HEX_256.test(request.sourceSnapshotSha256)) throw new Error("DOCUMENT_SOURCE_SNAPSHOT_HASH_INVALID");
  if (!renderer.name.trim() || !renderer.version.trim() || !/^sha256:[a-f0-9]{64}$/.test(renderer.imageDigest)) {
    throw new Error("DOCUMENT_RENDERER_IDENTITY_INVALID");
  }
  if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes <= 0) throw new Error("DOCUMENT_OUTPUT_LIMIT_INVALID");

  const first = await renderer.render(request);
  if (!(first instanceof Uint8Array) || first.byteLength === 0 || first.byteLength > maxOutputBytes) {
    throw new Error("DOCUMENT_RENDER_OUTPUT_SIZE_INVALID");
  }
  const signature = Array.from(first.slice(0, 4));
  const hasValidSignature = request.template.format === "PDF"
    ? new TextDecoder().decode(first.slice(0, 5)) === "%PDF-"
    : signature[0] === 0x50 && signature[1] === 0x4b && signature[2] === 0x03 && signature[3] === 0x04;
  if (!hasValidSignature) throw new Error("DOCUMENT_RENDER_FORMAT_SIGNATURE_INVALID");
  const second = await renderer.render(request);
  if (!(second instanceof Uint8Array) || sha256(first) !== sha256(second)) {
    throw new Error("DOCUMENT_RENDER_NONDETERMINISTIC");
  }
  const bytes = new Uint8Array(first);
  return Object.freeze({
    documentId: request.documentId,
    templateId: request.template.templateId,
    templateVersion: request.template.version,
    templateSha256: request.template.sha256,
    sourceSnapshotSha256: request.sourceSnapshotSha256,
    rendererName: renderer.name,
    rendererVersion: renderer.version,
    rendererImageDigest: renderer.imageDigest,
    format: request.template.format,
    contentType: request.template.format === "PDF"
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    sizeBytes: bytes.byteLength,
    sha256: sha256(bytes),
    bytes,
    deterministic: true,
  });
}

export function assertRenderedDocumentArtifact(artifact: RenderedDocumentArtifact): void {
  if (!artifact.documentId.trim() || !artifact.templateId.trim() || !artifact.templateVersion.trim()) {
    throw new Error("DOCUMENT_ARTIFACT_IDENTITY_INVALID");
  }
  if (artifact.bytes.byteLength !== artifact.sizeBytes || sha256(artifact.bytes) !== artifact.sha256) {
    throw new Error("DOCUMENT_ARTIFACT_CHECKSUM_MISMATCH");
  }
  if (!artifact.deterministic || !HEX_256.test(artifact.templateSha256) || !HEX_256.test(artifact.sourceSnapshotSha256)) {
    throw new Error("DOCUMENT_ARTIFACT_CERTIFICATION_INVALID");
  }
}
