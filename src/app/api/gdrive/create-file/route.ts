import { NextResponse } from 'next/server';
import { copyTemplateSpreadsheet } from '@/lib/google-drive';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { templateId, newFileName, destinationFolderId } = body;

    if (!templateId || !newFileName || !destinationFolderId) {
      return NextResponse.json({ 
        error: "templateId, newFileName ve destinationFolderId alanları zorunludur." 
      }, { status: 400 });
    }

    const copiedFile = await copyTemplateSpreadsheet(templateId, newFileName, destinationFolderId);
    return NextResponse.json({ success: true, file: copiedFile });
  } catch (error: any) {
    console.error("GDrive şablon kopyalama API hatası:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
