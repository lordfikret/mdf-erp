"use client";

import * as React from 'react';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';

export function WitnessCollectedCheckbox({ shipmentId, palletId, lotId, lotNumber, checked, canEdit }: {
  shipmentId: string; palletId: string; lotId: string; lotNumber: string; checked: boolean; canEdit: boolean;
}) {
  const { updateShipmentPallet } = useStore();
  const { toast } = useToast();
  const [pending, setPending] = React.useState<boolean | null>(null);
  const displayed = pending ?? checked;
  return (
    <label className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded px-1 text-xs">
      <input
        type="checkbox"
        className="h-4 w-4 shrink-0 accent-primary"
        aria-label={`${lotNumber} lotu: Şahit numune alındı`}
        checked={displayed}
        disabled={!canEdit || pending !== null}
        onChange={async event => {
          const next = event.target.checked;
          setPending(next);
          try {
            await updateShipmentPallet(shipmentId, palletId, { witnessSamplesCollectedByLot: { [lotId]: next } });
          } catch (error) {
            toast({ title: 'Numune durumu kaydedilemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' });
          } finally {
            setPending(null);
          }
        }}
      />
      <span>Numune alındı</span>
    </label>
  );
}
