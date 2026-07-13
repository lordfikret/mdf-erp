import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';

export async function GET() {
  try {
    const keyPath = path.join(process.cwd(), 'google-service-account.json');

    if (!fs.existsSync(keyPath)) {
      return NextResponse.json({ client_email: "google-service-account.json dosyası bulunamadı" });
    }

    const fileContent = fs.readFileSync(keyPath, 'utf-8');
    const creds = JSON.parse(fileContent);

    return NextResponse.json({ 
      client_email: creds.client_email || "Email bulunamadı"
    });
  } catch (error: any) {
    console.error("Servis hesabı bilgileri alınırken hata:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
