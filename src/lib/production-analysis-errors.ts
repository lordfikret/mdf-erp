/** Never return provider messages: they can contain URLs, keys or report data. */
export function productionAnalysisFailure(error: unknown) {
  let current = error;
  const messages: string[] = [], codes: string[] = [];
  let status: number | null = null;
  for (let depth = 0; current && typeof current === 'object' && depth < 4; depth++) {
    const item = current as Record<string, unknown>;
    if (typeof item.message === 'string') messages.push(item.message);
    for (const key of ['status', 'code', 'name']) {
      if (typeof item[key] === 'string') codes.push(item[key] as string);
      if (typeof item[key] === 'number' && [400,401,403,404,408,429,500,502,503,504].includes(item[key] as number)) status = item[key] as number;
    }
    current = item.cause;
  }
  const detail = [...messages, ...codes].join(' ');
  if (status === 429 || /\b429\b|RESOURCE_EXHAUSTED|quota|rate.limit/i.test(detail)) return { code: 'QUOTA', status: 429, message: 'Yapay zekâ sağlayıcısının kullanım kotası veya istek sınırı aşıldı. Biraz sonra tekrar deneyin; devam ederse API hesabının kotasını kontrol edin.' };
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid|PERMISSION_DENIED|\b401\b|\b403\b/i.test(detail)) return { code: 'ACCESS', status: status || 403, message: 'Yapay zekâ API anahtarının bu modele erişim izni yok veya anahtar geçersiz. Sunucu API ayarını kontrol edin.' };
  if (status === 404 || /\b404\b|model.*not found/i.test(detail)) return { code: 'MODEL', status: 404, message: 'Yapay zekâ modeli bu API hesabında bulunamadı. Model erişimi kontrol edilmeli.' };
  if (/MAX_TOKENS|maximum.*tokens|token.*limit|context.*length/i.test(detail)) return { code: 'SIZE', status, message: 'Rapor veya analiz yanıtı modelin metin sınırını aştı. Daha dar bir raporla tekrar deneyin.' };
  if (/VALIDATION|INVALID_ARGUMENT|schema|JSON|parse|no output|yanıt üretmedi/i.test(detail)) return { code: 'FORMAT', status, message: 'Yapay zekâ yanıtı işlenemedi. Sorunuzu tekrar gönderebilirsiniz; teknik yanıt biçimini sizin düzenlemeniz gerekmiyor.' };
  if ([408,500,502,503,504].includes(status || 0) || /UNAVAILABLE|DEADLINE_EXCEEDED|timeout|fetch failed|ECONNRESET|AbortError/i.test(detail)) return { code: 'TEMPORARY', status, message: 'Yapay zekâ servisi geçici olarak yanıt vermedi. Biraz sonra tekrar deneyin.' };
  return { code: 'UNKNOWN', status, message: 'Yapay zekâ analizi tamamlanamadı. Hata türü sunucuya kaydedildi; lütfen tekrar deneyin.' };
}
