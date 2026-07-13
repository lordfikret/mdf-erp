import { NextResponse } from 'next/server';
import { listDriveFolders } from '@/lib/google-drive';
import { db } from "@/lib/firebase/config";
import { doc, getDoc } from "firebase/firestore";

async function getRootFolderId(): Promise<string> {
  try {
    const docRef = doc(db, "qcSettings", "googleDrive");
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data().rootFolderId || "";
    }
  } catch (e) {
    console.error("Root folder reading error:", e);
  }
  return "";
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  let parentId = searchParams.get('parentId');

  try {
    if (!parentId) {
      parentId = await getRootFolderId();
    }

    if (!parentId) {
      return NextResponse.json({ 
        error: "Google Drive Root Klasör Kimliği (rootFolderId) tanımlanmamış. Lütfen ayarlardan tanımlayın.",
        folders: [] 
      }, { status: 400 });
    }

    const folders = await listDriveFolders(parentId);
    return NextResponse.json({ folders });
  } catch (error: any) {
    console.error("GDrive klasör listeleme API hatası:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
