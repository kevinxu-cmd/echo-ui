/**
 * Build the run `input` payload for a file_upload trigger from a picked File.
 * Text files stay utf-8; binary becomes base64 (`encoding: "base64"`).
 */

import type { DataroomSelection } from "~/lib/dataroom-selection";

export const WORKFLOW_FILE_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

export type WorkflowFileRunInput = {
  filename: string;
  content_type: string;
  content: string;
  encoding: "utf-8" | "base64";
};

export type WorkflowStepSaveTo =
  | { kind: "local" }
  | { kind: "dataroom"; folder_id: string | null }
  | { kind: "cloud"; connection_id: string; folder_id: string | null };

export type WorkflowDataroomScope = {
  whole: boolean;
  folder_ids: string[];
  document_ids: string[];
  excluded_document_ids: string[];
};

export function dataroomScopeFields(selection: DataroomSelection): WorkflowDataroomScope {
  return {
    whole: selection.whole,
    folder_ids: selection.includedFolderIds,
    document_ids: selection.includedFileIds,
    excluded_document_ids: selection.excludedFileIds,
  };
}

export type WorkflowAgentInputs = {
  variables: Record<string, string>;
  required_info?: Record<string, string>;
  dataroom_scope?: WorkflowDataroomScope;
};

export type WorkflowStepUpload =
  | WorkflowFileRunInput
  | { document_id: string }
  | { save_to: WorkflowStepSaveTo }
  | { agent_inputs: WorkflowAgentInputs };

export function setStepUploadFields(fd: FormData, upload: WorkflowStepUpload): void {
  if ("document_id" in upload) fd.set("documentId", upload.document_id);
  else if ("save_to" in upload) fd.set("saveTo", JSON.stringify(upload.save_to));
  else if ("agent_inputs" in upload) fd.set("agentInputs", JSON.stringify(upload.agent_inputs));
  else fd.set("file", JSON.stringify(upload));
}

type StepUploadBody =
  | { file: WorkflowFileRunInput }
  | { document_id: string }
  | { save_to: WorkflowStepSaveTo }
  | { agent_inputs: WorkflowAgentInputs }
  | { edited_input: string }
  | Record<string, never>;

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw);
    return value != null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const isOptionalId = (value: unknown): value is string | null => value === null || typeof value === "string";

function toSaveTo(value: Record<string, unknown>): WorkflowStepSaveTo | null {
  if (value.kind === "local") return { kind: "local" };
  if (value.kind === "dataroom" && isOptionalId(value.folder_id ?? null)) {
    return { kind: "dataroom", folder_id: (value.folder_id ?? null) as string | null };
  }
  if (
    value.kind === "cloud" &&
    typeof value.connection_id === "string" &&
    value.connection_id.trim() !== "" &&
    isOptionalId(value.folder_id ?? null)
  ) {
    return { kind: "cloud", connection_id: value.connection_id, folder_id: (value.folder_id ?? null) as string | null };
  }
  return null;
}

const isIdList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === "string");

function toDataroomScope(value: Record<string, unknown>): WorkflowDataroomScope | null {
  const { whole, folder_ids = [], document_ids = [], excluded_document_ids = [] } = value;
  if (typeof whole !== "boolean" || !isIdList(folder_ids) || !isIdList(document_ids) || !isIdList(excluded_document_ids)) {
    return null;
  }
  return { whole, folder_ids, document_ids, excluded_document_ids };
}

const isTextMap = (value: unknown): value is Record<string, string> =>
  value != null && typeof value === "object" && !Array.isArray(value) && Object.values(value).every((v) => typeof v === "string");

function toAgentInputs(value: Record<string, unknown>): WorkflowAgentInputs | null {
  const { variables = {}, required_info = {}, dataroom_scope } = value;
  if (!isTextMap(variables) || !isTextMap(required_info)) return null;
  if (dataroom_scope == null) return { variables, required_info };
  const scope = typeof dataroom_scope === "object" ? toDataroomScope(dataroom_scope as Record<string, unknown>) : null;
  return scope ? { variables, required_info, dataroom_scope: scope } : null;
}

function toFileRunInput(value: Record<string, unknown>): WorkflowFileRunInput | null {
  const { filename, content_type, content, encoding } = value;
  if (typeof filename !== "string" || typeof content_type !== "string" || typeof content !== "string") return null;
  if (encoding !== "utf-8" && encoding !== "base64") return null;
  return { filename, content_type, content, encoding };
}

export function stepUploadBody(formData: FormData): StepUploadBody | null {
  const editedInput = formData.get("editedInput");
  if (typeof editedInput === "string") return { edited_input: editedInput };
  const documentId = String(formData.get("documentId") ?? "").trim();
  if (documentId) return { document_id: documentId };
  const saveToJson = String(formData.get("saveTo") ?? "").trim();
  if (saveToJson) {
    const parsed = parseJsonObject(saveToJson);
    const saveTo = parsed && toSaveTo(parsed);
    return saveTo ? { save_to: saveTo } : null;
  }
  const inputsJson = String(formData.get("agentInputs") ?? "").trim();
  if (inputsJson) {
    const parsed = parseJsonObject(inputsJson);
    const inputs = parsed && toAgentInputs(parsed);
    return inputs ? { agent_inputs: inputs } : null;
  }
  const fileJson = String(formData.get("file") ?? "").trim();
  if (!fileJson) return {};
  const parsed = parseJsonObject(fileJson);
  const file = parsed && toFileRunInput(parsed);
  return file ? { file } : null;
}

function looksLikeText(file: File, sample: Uint8Array): boolean {
  const type = (file.type || "").toLowerCase();
  const name = file.name.toLowerCase();
  if (
    type === "application/octet-stream" ||
    /\.(bin|png|jpe?g|gif|webp|pdf|zip|gz|tar|exe|dmg|woff2?)$/.test(name)
  ) {
    return false;
  }
  if (type.startsWith("text/") || type === "application/json" || type === "application/xml") {
    return true;
  }
  if (
    type.includes("javascript") ||
    type.includes("typescript") ||
    type.endsWith("+json") ||
    type.endsWith("+xml")
  ) {
    return true;
  }
  if (/\.(txt|md|csv|json|xml|html|htm|css|js|ts|tsx|py|yml|yaml|toml|log)$/.test(name)) {
    return true;
  }
  // Null bytes ⇒ binary.
  for (let i = 0; i < sample.length; i += 1) {
    if (sample[i] === 0) return false;
  }
  return sample.length > 0;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Pure builder used by tests and the file picker. */
export async function buildWorkflowFileRunInput(file: File): Promise<WorkflowFileRunInput> {
  if (file.size > WORKFLOW_FILE_UPLOAD_MAX_BYTES) {
    throw new Error(
      `File is too large (max ${Math.round(WORKFLOW_FILE_UPLOAD_MAX_BYTES / (1024 * 1024))} MB).`,
    );
  }
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const sample = bytes.subarray(0, Math.min(bytes.length, 512));
  const contentType = file.type?.trim() || "application/octet-stream";
  if (looksLikeText(file, sample)) {
    const content = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return {
      filename: file.name,
      content_type: contentType.startsWith("text/") ? contentType : "text/plain",
      content,
      encoding: "utf-8",
    };
  }
  return {
    filename: file.name,
    content_type: contentType,
    content: bytesToBase64(bytes),
    encoding: "base64",
  };
}

/** Open a native file picker; resolves null if the user cancels. */
export function pickWorkflowRunFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "*/*";
    input.style.display = "none";
    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener("change", () => {
      finish(input.files?.[0] ?? null);
    });
    // Cancel path: window regains focus without a selection.
    window.addEventListener(
      "focus",
      () => {
        window.setTimeout(() => {
          if (!settled) finish(null);
        }, 400);
      },
      { once: true },
    );
    document.body.appendChild(input);
    input.click();
  });
}

function looksLikeTextByMime(contentType: string, bytes: Uint8Array): boolean {
  const t = contentType.toLowerCase();
  if (t.startsWith("text/") || t === "application/json" || t === "application/xml") return true;
  if (t.includes("javascript") || t.includes("typescript") || t.endsWith("+json") || t.endsWith("+xml")) return true;
  for (let i = 0; i < Math.min(bytes.length, 512); i += 1) {
    if (bytes[i] === 0) return false;
  }
  return bytes.length > 0;
}

export async function buildWorkflowFileRunInputFromBlob(
  blob: Blob,
  filename: string,
  contentType: string,
): Promise<WorkflowFileRunInput> {
  if (blob.size > WORKFLOW_FILE_UPLOAD_MAX_BYTES) {
    throw new Error(
      `File is too large (max ${Math.round(WORKFLOW_FILE_UPLOAD_MAX_BYTES / (1024 * 1024))} MB).`,
    );
  }
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const ct = contentType?.trim() || "application/octet-stream";
  if (looksLikeTextByMime(ct, bytes)) {
    const content = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return {
      filename,
      content_type: ct.startsWith("text/") ? ct : "text/plain",
      content,
      encoding: "utf-8",
    };
  }
  return {
    filename,
    content_type: ct,
    content: bytesToBase64(bytes),
    encoding: "base64",
  };
}

export async function pickAndBuildWorkflowFileRunInput(): Promise<WorkflowFileRunInput | null> {
  const file = await pickWorkflowRunFile();
  if (file == null) return null;
  return buildWorkflowFileRunInput(file);
}
