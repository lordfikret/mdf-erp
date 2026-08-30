"use client";

import * as React from 'react';

import { Input } from '@/components/ui/input';

export const normalizeCountInput = (value: string) => {
  const digits = value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return digits;
};

export const parseCountInput = (value: string) => {
  const normalized = normalizeCountInput(value);
  return normalized ? Number(normalized) : 0;
};

export const formatCountInput = (value: string) => {
  const parsed = parseCountInput(value);
  return value && Number.isFinite(parsed) ? parsed.toLocaleString('tr-TR') : '';
};

type CountInputProps = Omit<React.ComponentProps<typeof Input>, 'type' | 'inputMode' | 'value' | 'onChange'> & {
  value: string;
  onValueChange: (value: string) => void;
};

export function CountInput({ value, onValueChange, ...props }: CountInputProps) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      value={formatCountInput(value)}
      onChange={event => onValueChange(normalizeCountInput(event.target.value))}
    />
  );
}
