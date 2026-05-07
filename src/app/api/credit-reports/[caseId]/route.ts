import { NextResponse } from 'next/server';

// Deprecated route. The 6-page paste-back report flow was replaced by the
// downloadable FI Pack (.docx) at /api/cases/[id]/fi-pack. This endpoint is
// kept around to return a clear deprecation notice.
export async function POST(_req: Request) {
  return NextResponse.json(
    { error: 'This endpoint is deprecated. Use /api/cases/{id}/fi-pack to download the FI Pack .docx.' },
    { status: 410 },
  );
}
