
"use client";

import * as React from 'react';
import { type GeneratedLot } from '@/lib/data';

type LotData = GeneratedLot & { details: ReturnType<typeof parseLotNumber> };

const parseLotNumber = (lotNumber: string) => {
    return {
        kalibre: lotNumber.substring(0, 2),
        uretimHatti: lotNumber.substring(2, 3),
        vardiya: lotNumber.substring(3, 4),
        eczaYili: lotNumber.substring(4, 5),
        eczaAyi: lotNumber.substring(5, 6),
        eczaGunu: lotNumber.substring(6, 8),
        eczaPkNo: lotNumber.substring(8, lotNumber.length - 4),
        montajAyi: lotNumber.substring(lotNumber.length - 4, lotNumber.length - 2),
        montajGunu: lotNumber.substring(lotNumber.length - 2),
    };
};

const MONTH_MAP: { [key: string]: string } = {
    A: "01-Ocak", B: "02-Şubat", C: "03-Mart", D: "04-Nisan",
    E: "05-Mayıs", F: "06-Haziran", G: "07-Temmuz", H: "08-Ağustos",
    I: "09-Eylül", J: "10-Ekim", K: "11-Kasım", L: "12-Aralık"
};

export const LotTakipSayfasi = ({ lot }: { lot: LotData }) => {
    
    const lotDetails = lot.details;

    return (
        <div className="printable-page w-[1123px] h-[794px] bg-white text-black p-4 text-xs font-sans">
            {/* Header */}
            <div className="flex justify-between items-center border-b-2 border-black pb-2 mb-2">
                <div className="flex items-center">
                    <img src="https://images.crunchbase.com/image/upload/c_pad,h_256,w_256,f_auto,q_auto:eco,dpr_1/54a422821e1b446994fa413bb11a79ac" alt="Logo" className="h-20 w-20"/>
                </div>
                <div className="text-center">
                    <h1 className="text-3xl font-bold">KAPSÜL MONTAJ HATTI LOT TAKİP SAYFASI</h1>
                </div>
                <div className="text-xs w-48 text-left border border-black p-1">
                    <p><strong>Doküman Kodu:</strong></p>
                    <p><strong>Doküman Rev. No:</strong></p>
                    <p><strong>Doküman Rev. Tarihi:</strong></p>
                    <p><strong>Doküman Yayın Tarihi:</strong></p>
                    <p><strong>Sayfa No:</strong></p>
                </div>
            </div>

            {/* Lot Info */}
            <div className="grid grid-cols-7 border border-black text-center text-sm mb-2">
                <div className="col-span-2 border-r border-black p-1"><strong>Kalibre:</strong> {lotDetails.kalibre}</div>
                <div className="border-r border-black p-1"><strong>Üretim Hattı:</strong> {lotDetails.uretimHatti}</div>
                <div className="border-r border-black p-1"><strong>Vardiya:</strong> {lotDetails.vardiya}</div>
                <div className="border-r border-black p-1"><strong>Ecza Yılı:</strong> {lotDetails.eczaYili}</div>
                <div className="border-r border-black p-1"><strong>Ecza Ayı-Günü:</strong> {lotDetails.eczaAyi}-{lotDetails.eczaGunu}</div>
                <div className="p-1"><strong>Ecza PK No:</strong> {lotDetails.eczaPkNo}</div>
                 <div className="col-span-7 border-t border-black p-2 text-xl font-bold"><strong>LOT NO:</strong> {lot.lotNumber}</div>
            </div>

            {/* Ecza Ay/Yıl Codes */}
            <div className="text-center text-[10px] border border-black p-1 mb-2">
                {Object.entries(MONTH_MAP).map(([code, name]) => <span key={code} className="mx-2">{name}({code})</span>)}
            </div>

            <table className="w-full border-collapse" cellPadding="0" cellSpacing="0">
                <tbody>
                    <tr>
                        <td className="align-top w-1/2 pr-2">
                             {/* Sabah Vardiyasi */}
                             <table className="w-full border-collapse border border-black">
                                <thead>
                                    <tr>
                                        <th colSpan={4} className="text-xl font-bold text-center p-2 bg-gray-200 border-b border-black">SABAH VARDİYASI</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <Section title="1. ECZA SÜRME">
                                        <FieldRow label1="Sürme Başlama Tarihi/ Saati" label2="Sürme Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Sürülen Tepsi Adeti" label2="İmha" />
                                    </Section>
                                    <Section title="2. ECZA TRANSFER">
                                        <FieldRow label1="Transfer Edilen Tepsi Adeti" label2="İmha" />
                                    </Section>
                                    <Section title="3. KAĞIT KESME">
                                        <FieldRow label1="Kağıt Kesme Başlama Tarihi/ Saati" label2="Kağıt Kesme Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Makinadan Geçen Tepsi Adet" label2="İmha" />
                                    </Section>
                                    <Section title="4. LAKLAMA">
                                        <FieldRow label1="Laklama Başlama Tarihi/ Saati" label2="Laklama Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Laklanan Tepsi Adet" label2="İmha" />
                                    </Section>
                                    <Section title="5. MONTAJ PRES">
                                        <FieldRow label1="Montaj Başlama Tarihi/ Saati" label2="Montaj Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Makinadan Geçen Tepsi Adet" label2="İmha" />
                                        <FieldRow label1="Tekrar Dolum İçin Dökülen Tepsi Adedi" label2="Tekrar Dolum İçin Dökülen Tepsiden Kalan Ürün Gramajı" />
                                    </Section>
                                    <Section title="6. YÜKSEKLİK OPTİK">
                                        <FieldRow label1="Yükseklik Optik Başlama Tarihi/ Saati" label2="Yükseklik Optik Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Makinadan Geçen Tepsi Adet" label2="İmha" />
                                    </Section>
                                    <Section title="7. PAKETLEME">
                                        <FieldRow label1="Paketleme Başlama Tarihi/ Saati" label2="Lotun Belirlenen Gramajı" />
                                        <FieldRow label1="Paket Tipi" label2="Paketleme Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Paketlenen Toplam Ürün" label2="Artan Ürün Gramajı" />
                                    </Section>
                                     <tr>
                                        <td colSpan={4} className="p-2 text-center text-sm border-t border-black">
                                            <strong>Teslim Eden:</strong> ___________________
                                            <strong className="ml-8">Teslim Alan:</strong> ___________________
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </td>
                        <td className="align-top w-1/2 pl-2">
                             {/* Akşam Vardiyasi */}
                            <table className="w-full border-collapse border border-black">
                                <thead>
                                    <tr>
                                        <th colSpan={4} className="text-xl font-bold text-center p-2 bg-gray-200 border-b border-black">AKŞAM VARDİYASI</th>
                                    </tr>
                                </thead>
                               <tbody>
                                    <Section title="1. ECZA SÜRME">
                                        <FieldRow label1="Sürme Başlama Tarihi/ Saati" label2="Sürme Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Sürülen Tepsi Adeti" label2="İmha" />
                                    </Section>
                                    <Section title="2. ECZA TRANSFER">
                                        <FieldRow label1="Transfer Edilen Tepsi Adeti" label2="İmha" />
                                    </Section>
                                    <Section title="3. KAĞIT KESME">
                                        <FieldRow label1="Kağıt Kesme Başlama Tarihi/ Saati" label2="Kağıt Kesme Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Makinadan Geçen Tepsi Adet" label2="İmha" />
                                    </Section>
                                    <Section title="4. LAKLAMA">
                                        <FieldRow label1="Laklama Başlama Tarihi/ Saati" label2="Laklama Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Laklanan Tepsi Adet" label2="İmha" />
                                    </Section>
                                    <Section title="5. MONTAJ PRES">
                                        <FieldRow label1="Montaj Başlama Tarihi/ Saati" label2="Montaj Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Makinadan Geçen Tepsi Adet" label2="İmha" />
                                        <FieldRow label1="Tekrar Dolum İçin Dökülen Tepsi Adedi" label2="Tekrar Dolum İçin Dökülen Tepsiden Kalan Ürün Gramajı" />
                                    </Section>
                                    <Section title="6. YÜKSEKLİK OPTİK">
                                        <FieldRow label1="Yükseklik Optik Başlama Tarihi/ Saati" label2="Yükseklik Optik Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Makinadan Geçen Tepsi Adet" label2="İmha" />
                                    </Section>
                                    <Section title="7. PAKETLEME">
                                        <FieldRow label1="Paketleme Başlama Tarihi/ Saati" label2="Lotun Belirlenen Gramajı" />
                                        <FieldRow label1="Paket Tipi" label2="Paketleme Bitiş Tarihi/ Saati" />
                                        <FieldRow label1="Paketlenen Toplam Ürün" label2="Artan Ürün Gramajı" />
                                    </Section>
                                     <tr>
                                        <td colSpan={4} className="p-2 text-center text-sm border-t border-black">
                                            <strong>Teslim Eden:</strong> ___________________
                                            <strong className="ml-8">Teslim Alan:</strong> ___________________
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    );
};

const Section = ({ title, children }: { title: string, children: React.ReactNode }) => (
    <>
        <tr>
            <th colSpan={4} className="text-center font-bold bg-gray-200 p-1 border-t border-black">{title}</th>
        </tr>
        {children}
    </>
);

const FieldRow = ({ label1, label2 }: { label1: string, label2?: string }) => (
    <tr>
        <td className="border border-black p-1 h-8 w-1/4"><strong>{label1}:</strong></td>
        <td className="border border-black p-1 h-8 w-1/4"></td>
        <td className="border border-black p-1 h-8 w-1/4">{label2 && <strong>{label2}:</strong>}</td>
        <td className="border border-black p-1 h-8 w-1/4"></td>
    </tr>
);

    