import { NextResponse } from 'next/server';
import { collection, addDoc, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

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

    if (!customerName || !detail) {
      return NextResponse.json({ error: 'Müşteri adı ve şikayet detayı zorunludur.' }, { status: 400 });
    }

    // Determine the next sequence number
    const complaintsCol = collection(db, 'customerComplaints');
    const q = query(complaintsCol, orderBy('complaintNoSeq', 'desc'), limit(1));
    const querySnapshot = await getDocs(q);
    
    let nextSeq = 1;
    if (!querySnapshot.empty) {
      const lastDoc = querySnapshot.docs[0].data();
      if (lastDoc.complaintNoSeq) {
        nextSeq = lastDoc.complaintNoSeq + 1;
      }
    }

    const complaintNo = `MS-${String(nextSeq).padStart(4, '0')}`;
    const dateStr = timestamp || new Date().toLocaleString('tr-TR');

    const newComplaint = {
      complaintNo,
      complaintNoSeq: nextSeq,
      timestamp: dateStr,
      customerName,
      contactInfo,
      caliber,
      lotNumber,
      purchaseDate,
      placeOfPurchase,
      storageCondition,
      originalPackaging,
      oneTimeOccurrence,
      natureOfIssue,
      detail,
      affectedRounds,
      totalFired,
      firearmBrandModel,
      firearmPurchaseDate,
      firearmTotalRounds,
      lastMaintenance,
      lastService,
      recoilSpringReplaced,
      roundsSinceRecoilSpring,
      firearmModified,
      modificationDetails,
      equipmentDamage,
      channel,
      department: 'Seçilmedi',
      returnStatus: 'Değerlendiriliyor',
      rootCause: '',
      result: '',
      satisfaction: 0,
      status: 'Yeni',
      mediaUrls,
      createdAt: new Date().toISOString(),
    };

    await addDoc(complaintsCol, newComplaint);

    return NextResponse.json({ success: true, complaintNo });
  } catch (error: any) {
    console.error('Webhook error:', error);
    return NextResponse.json({ error: error.message || 'Bir hata oluştu.' }, { status: 500 });
  }
}
