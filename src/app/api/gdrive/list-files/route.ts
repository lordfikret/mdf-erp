import { NextResponse } from 'next/server';
import { listDriveSpreadsheets } from '@/lib/google-drive';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parentId = searchParams.get('parentId');

  if (!parentId) {
    return NextResponse.json({ error: "parentId parametresi zorunludur" }, { status: 400 });
  }

  try {
    const files = await listDriveSpreadsheets(parentId);
    return NextResponse.json({ files });
  } catch (error: any) {
    console.error("GDrive dosya listeleme API hatası:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
