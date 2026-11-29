"use client";
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function ArmoryQuickScanPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/silahlik?tara=1');
  }, [router]);
  return null;
}
