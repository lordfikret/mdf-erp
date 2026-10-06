import { google } from 'googleapis';
import path from 'path';
import fs from 'fs';
import { Readable } from 'stream';

export function getBackupGoogleAuth() {
  return new google.auth.GoogleAuth({
    ...(process.env.GOOGLE_SERVICE_ACCOUNT_JSON ? { credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON) } : { keyFile: path.join(process.cwd(), 'google-service-account.json') }),
    scopes: ['https://www.googleapis.com/auth/datastore'],
  });
}

function getDriveClient() {
  let credentials;

  // 1. Ortam değişkeninden oku (Canlı sunucu ortamı için güvenli yöntem)
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    try {
      credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    } catch (err) {
      console.error('GOOGLE_SERVICE_ACCOUNT_JSON parse hatası:', err);
    }
  }

  // 2. Ortam değişkeni yoksa yerel dosyadan oku (Localhost için)
  if (!credentials) {
    const keyPath = path.join(process.cwd(), 'google-service-account.json');
    if (!fs.existsSync(keyPath)) {
      throw new Error('google-service-account.json dosyası veya GOOGLE_SERVICE_ACCOUNT_JSON ortam değişkeni bulunamadı. Lütfen Google Cloud Service Account anahtarınızı ekleyin.');
    }

    const auth = new google.auth.GoogleAuth({
      keyFile: keyPath,
      scopes: ['https://www.googleapis.com/auth/drive', 'https://www.googleapis.com/auth/spreadsheets'],
    });

    return google.drive({ version: 'v3', auth });
  }

  // 3. Ortam değişkenindeki kimlik bilgileriyle yetkilendir
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/drive', 'https://www.googleapis.com/auth/spreadsheets'],
  });

  return google.drive({ version: 'v3', auth });
}

/** Private backup files inherit the destination folder's sharing; never publish them. */
export async function uploadDriveBackup(parentId: string, name: string, mimeType: string, content: Buffer) {
  const drive = getDriveClient();
  const escaped = name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const existing = await drive.files.list({ q: `'${parentId}' in parents and name = '${escaped}' and trashed = false`, fields: 'files(id)', supportsAllDrives: true, includeItemsFromAllDrives: true });
  const media = { mimeType, body: Readable.from(content) };
  if (existing.data.files?.[0]?.id) {
    return (await drive.files.update({ fileId: existing.data.files[0].id, supportsAllDrives: true, media, fields: 'id,webViewLink' })).data;
  }
  return (await drive.files.create({ supportsAllDrives: true, requestBody: { name, mimeType, parents: [parentId] }, media, fields: 'id,webViewLink' })).data;
}

export async function hasDriveBackupFile(parentId: string, name: string) {
  const drive = getDriveClient();
  const escaped = name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const result = await drive.files.list({ q: `'${parentId}' in parents and name = '${escaped}' and trashed = false`, fields: 'files(id,size)', supportsAllDrives: true, includeItemsFromAllDrives: true });
  return result.data.files?.some(file => Number(file.size) > 0) || false;
}

/**
 * Belirtilen üst klasörün (parent) altındaki klasörleri listeler
 */
export async function listDriveFolders(parentId: string) {
  const drive = getDriveClient();
  try {
    const response = await drive.files.list({
      q: `'${parentId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
      fields: 'files(id, name, createdTime)',
      orderBy: 'name',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    return response.data.files || [];
  } catch (error: any) {
    console.error('Google Drive Klasör Listeleme Hatası:', error);
    throw error;
  }
}

/**
 * Belirtilen üst klasörün altındaki e-tablo (Google Sheets) dosyalarını listeler
 */
export async function listDriveSpreadsheets(parentId: string) {
  const drive = getDriveClient();
  try {
    const response = await drive.files.list({
      q: `'${parentId}' in parents and (mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType = 'application/vnd.ms-excel') and trashed = false`,
      fields: 'files(id, name, createdTime, webViewLink)',
      orderBy: 'createdTime desc',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    return response.data.files || [];
  } catch (error: any) {
    console.error('Google Drive Dosya Listeleme Hatası:', error);
    throw error;
  }
}

/**
 * Şablon e-tablosunu kopyalar ve hedef klasörün içine koyar
 */
export async function copyTemplateSpreadsheet(
  templateId: string,
  newFileName: string,
  destinationFolderId: string
) {
  const drive = getDriveClient();
  try {
    // 1. Dosyayı kopyala
    const copyResponse = await drive.files.copy({
      fileId: templateId,
      supportsAllDrives: true,
      requestBody: {
        name: newFileName,
        parents: [destinationFolderId],
      },
      fields: 'id, name, webViewLink',
    });

    const newFileId = copyResponse.data.id;
    
    // 2. Paylaşım izinlerini ayarla (iframe içinde açılabilmesi ve düzenlenebilmesi için)
    // "Anyone with link can edit" (Bağlantıya sahip herkes düzenleyebilir)
    if (newFileId) {
      await drive.permissions.create({
        fileId: newFileId,
        supportsAllDrives: true,
        requestBody: {
          role: 'writer',
          type: 'anyone',
        },
      });
    }

    return {
      fileId: newFileId,
      name: copyResponse.data.name,
      webViewLink: copyResponse.data.webViewLink,
    };
  } catch (error: any) {
    console.error('Google Drive Şablon Kopyalama Hatası:', error);
    throw error;
  }
}

/**
 * Yeni bir klasör oluşturur
 */
export async function createDriveFolder(name: string, parentId: string) {
  const drive = getDriveClient();
  try {
    const response = await drive.files.create({
      supportsAllDrives: true,
      requestBody: {
        name: name,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentId],
      },
      fields: 'id, name',
    });
    return response.data;
  } catch (error: any) {
    console.error('Google Drive Klasör Oluşturma Hatası:', error);
    throw error;
  }
}

/**
 * Google Drive'da belirli bir arama terimine göre dosyaları arar
 */
export async function searchDriveFiles(searchTerm: string) {
  const drive = getDriveClient();
  try {
    const response = await drive.files.list({
      q: `(mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType = 'application/vnd.ms-excel') and name contains '${searchTerm.replace(/'/g, "\\'")}' and trashed = false`,
      fields: 'files(id, name, createdTime, webViewLink)',
      orderBy: 'createdTime desc',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    return response.data.files || [];
  } catch (error: any) {
    console.error('Google Drive Arama Hatası:', error);
    throw error;
  }
}
