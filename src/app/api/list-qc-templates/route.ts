import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET() {
  try {
    const workspaceRoot = process.cwd();
    const templatesDir = path.join(workspaceRoot, "Kalite Kontrol Formları");

    if (!fs.existsSync(templatesDir)) {
      return NextResponse.json({ files: [] });
    }

    const files = fs.readdirSync(templatesDir)
      .filter(file => (file.endsWith('.xlsx') || file.endsWith('.xls')) && !file.startsWith('~$'));

    return NextResponse.json({ files });
  } catch (error: any) {
    console.error("Şablonlar listelenirken hata:", error);
    return new NextResponse(`Hata: ${error.message}`, { status: 500 });
  }
}
