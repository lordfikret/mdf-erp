import { NextResponse } from 'next/server';
import { collection, doc, getDocs, query, orderBy, limit, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { createHash } from 'crypto';

const cleanText = (value: unknown, maxLength = 5000) => String(value ?? '').trim().slice(0, maxLength);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    // Extract fields from Google Form POST body
    const { 
      customerName, 
      contactInfo = '',
      caliber = '',
      lotNumber = '',
      purchaseDate = '',
      placeOfPurchase = '',
      storageCondition = '',
      originalPackaging = '',
      oneTimeOccurrence = '',
      natureOfIssue = '',
      detail, 
      affectedRounds = '',
      totalFired = '',
      firearmBrandModel = '',
      firearmPurchaseDate = '',
      firearmTotalRounds = '',
      lastMaintenance = '',
      lastService = '',
      recoilSpringReplaced = '',
      roundsSinceRecoilSpring = '',
      firearmModified = '',
      modificationDetails = '',
      equipmentDamage = '',
      channel = 'Google Form', 
      timestamp,
      mediaUrls = ''
    } = body;

    const safeCustomerName = cleanText(customerName, 300);
    const safeDetail = cleanText(detail, 10000);

    if (!safeCustomerName || !safeDetail) {
      return NextResponse.json({ error: 'Müşteri adı ve şikayet detayı zorunludur.' }, { status: 400 });
    }

    const complaintsCol = collection(db, 'customerComplaints');
    const q = query(complaintsCol, orderBy('complaintNoSeq', 'desc'), limit(1));
    const querySnapshot = await getDocs(q);
    const lastKnownSequence = querySnapshot.empty
      ? 0
      : Number(querySnapshot.docs[0].data().complaintNoSeq || 0);
    const dateStr = timestamp || new Date().toLocaleString('tr-TR');
    const createdAt = new Date().toISOString();
    const sourceFingerprint = createHash('sha256')
      .update(JSON.stringify({
        timestamp: cleanText(dateStr, 200),
        customerName: safeCustomerName.toLocaleLowerCase('tr-TR'),
        detail: safeDetail,
        lotNumber: cleanText(lotNumber, 200),
        totalFired: cleanText(totalFired, 100),
        affectedRounds: cleanText(affectedRounds, 100),
      }))
      .digest('hex');
    const complaintRef = doc(complaintsCol, `google-form-${sourceFingerprint.slice(0, 40)}`);
    const counterRef = doc(db, 'systemCounters', 'customerComplaints');

    let complaintNo = '';
    let duplicate = false;

    await runTransaction(db, async transaction => {
      const existingComplaint = await transaction.get(complaintRef);
      if (existingComplaint.exists()) {
        complaintNo = cleanText(existingComplaint.data().complaintNo, 50);
        duplicate = true;
        return;
      }

      const counterSnapshot = await transaction.get(counterRef);
      const counterSequence = counterSnapshot.exists()
        ? Number(counterSnapshot.data().lastSequence || 0)
        : 0;
      const nextSeq = Math.max(counterSequence, lastKnownSequence) + 1;
      complaintNo = `MS-${String(nextSeq).padStart(4, '0')}`;

      transaction.set(counterRef, { lastSequence: nextSeq, updatedAt: createdAt }, { merge: true });
      transaction.set(complaintRef, {
        complaintNo,
        complaintNoSeq: nextSeq,
        timestamp: cleanText(dateStr, 200),
        customerName: safeCustomerName,
        contactInfo: cleanText(contactInfo, 1000),
        caliber: cleanText(caliber, 200),
        lotNumber: cleanText(lotNumber, 200),
        purchaseDate: cleanText(purchaseDate, 200),
        placeOfPurchase: cleanText(placeOfPurchase, 500),
        storageCondition: cleanText(storageCondition, 1000),
        originalPackaging: cleanText(originalPackaging, 100),
        oneTimeOccurrence: cleanText(oneTimeOccurrence, 100),
        natureOfIssue: cleanText(natureOfIssue, 1000),
        detail: safeDetail,
        affectedRounds: cleanText(affectedRounds, 100),
        totalFired: cleanText(totalFired, 100),
        firearmBrandModel: cleanText(firearmBrandModel, 500),
        firearmPurchaseDate: cleanText(firearmPurchaseDate, 200),
        firearmTotalRounds: cleanText(firearmTotalRounds, 100),
        lastMaintenance: cleanText(lastMaintenance, 500),
        lastService: cleanText(lastService, 500),
        recoilSpringReplaced: cleanText(recoilSpringReplaced, 500),
        roundsSinceRecoilSpring: cleanText(roundsSinceRecoilSpring, 100),
        firearmModified: cleanText(firearmModified, 100),
        modificationDetails: cleanText(modificationDetails, 2000),
        equipmentDamage: cleanText(equipmentDamage, 100),
        channel: cleanText(channel, 100) || 'Google Form',
        department: 'Seçilmedi',
        returnStatus: 'Değerlendiriliyor',
        rootCause: '',
        result: '',
        satisfaction: 0,
        status: 'Yeni',
        mediaUrls: cleanText(mediaUrls, 10000),
        sourceFingerprint,
        createdAt,
      });
    });

    return NextResponse.json({ success: true, complaintNo, duplicate });
  } catch (error: any) {
    console.error('Webhook error:', error);
    return NextResponse.json({ error: error.message || 'Bir hata oluştu.' }, { status: 500 });
  }
}
