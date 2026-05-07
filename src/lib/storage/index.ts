// Storage abstraction. Two providers wired:
//   - "local"      → ./uploads on disk (default for dev / on-prem)
//   - "sharepoint" → OneDrive/SharePoint via Microsoft Graph (recommended for prod)
//
// SharePoint provider is a stub today — when you set GRAPH_TENANT_ID/CLIENT_ID/SECRET,
// implement uploadToSharepoint() with @microsoft/microsoft-graph-client.

import { writeFile, mkdir, readFile, stat } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';

export type SaveInput = {
  caseFolder: string;        // "Customer Name - BRANCHCODE"
  fileName: string;
  contentType: string;
  bytes: Buffer;
};
export type SaveResult = {
  provider: 'local' | 'sharepoint';
  storagePath: string;
  url: string | null;
};

export async function saveDocument(input: SaveInput): Promise<SaveResult> {
  const provider = process.env.STORAGE_PROVIDER === 'sharepoint' ? 'sharepoint' : 'local';
  if (provider === 'sharepoint') return saveToSharepoint(input);
  return saveToLocal(input);
}

async function saveToLocal(input: SaveInput): Promise<SaveResult> {
  const root = process.env.LOCAL_UPLOAD_DIR || './uploads';
  const dir = join(root, sanitize(input.caseFolder));
  await mkdir(dir, { recursive: true });
  const path = join(dir, sanitize(input.fileName));
  await writeFile(path, input.bytes);
  return { provider: 'local', storagePath: path, url: null };
}

async function saveToSharepoint(input: SaveInput): Promise<SaveResult> {
  // STUB — fill in with Microsoft Graph upload to:
  //   site:    process.env.SHAREPOINT_SITE  ("Dhanam Legal Repository")
  //   library: process.env.SHAREPOINT_DRIVE ("Documents")
  //   path:    {SHAREPOINT_ROOT_FOLDER}/{caseFolder}/{fileName}
  //
  // Implementation outline:
  //   1. Fetch app token via client credentials grant against
  //      https://login.microsoftonline.com/{TENANT}/oauth2/v2.0/token
  //      with scope https://graph.microsoft.com/.default
  //   2. PUT bytes to /sites/{site-id}/drives/{drive-id}/root:/{path}:/content
  //   3. Capture webUrl in the response and return as url.
  //
  // For now, fall back to local so the app is fully functional.
  // Remove the throw and replace with the real implementation when GRAPH creds are set.
  return saveToLocal(input);
}

function sanitize(name: string): string {
  return name.replace(/[\/\\:*?"<>|]/g, '_').trim();
}

/** Absolute root of the local uploads dir, normalised. */
function localRoot(): string {
  return resolve(process.env.LOCAL_UPLOAD_DIR || './uploads');
}

/**
 * Read a stored file by its `storagePath`. Used by /api/files to serve back to the browser.
 * Path-traversal guard: refuses to read anything outside the configured uploads dir.
 */
export async function readStoredFile(storagePath: string): Promise<{ bytes: Buffer; size: number }> {
  const root = localRoot();
  const abs = resolve(storagePath);
  if (!abs.startsWith(root + sep) && abs !== root) {
    throw new Error('Refused: path is outside upload root');
  }
  const s = await stat(abs);
  if (!s.isFile()) throw new Error('Not a file');
  const bytes = await readFile(abs);
  return { bytes, size: s.size };
}

/** Build a URL for the case detail page to link to. */
export function publicUrlFor(storagePath: string): string {
  // For local provider we serve via our /api/files route with the path as a query param
  // (kept opaque so the FE doesn't need to know storage internals).
  const enc = encodeURIComponent(storagePath);
  return `/api/files?p=${enc}`;
}
