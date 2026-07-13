import { NextResponse } from 'next/server';
import { createDriveFolder } from '@/lib/google-drive';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, parentId } = body;

    if (!name || !parentId) {
      return NextResponse.json({ 
        error: "name ve parentId alanları zorunludur." 
      }, { status: 400 });
    }

    const folder = await createDriveFolder(name, parentId);
    return NextResponse.json({ success: true, folder });
  } catch (error: any) {
    console.error("GDrive klasör oluşturma API hatası:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
