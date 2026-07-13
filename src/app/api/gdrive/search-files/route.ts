import { NextResponse } from 'next/server';
import { searchDriveFiles } from '@/lib/google-drive';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q');

  if (!query || !query.trim()) {
    return NextResponse.json({ files: [] });
  }

  try {
    const files = await searchDriveFiles(query.trim());
    return NextResponse.json({ success: true, files });
  } catch (error: any) {
    console.error("GDrive arama API hatası:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
