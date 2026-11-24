import { useState } from 'react';

import { useSettings } from '@/context/settings';
import { decimalsFor, fromDisplay, roundTo, toDisplay, unitLabel, type Quantity } from '@/lib/units';

import { TextField } from './ui';

function parseNumber(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '' || trimmed === '-' || trimmed === '.') return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function format(value: number | null, quantity: Quantity | undefined, units: 'imperial' | 'metric') {
  if (value == null) return '';
  if (!quantity) return String(value);
  return String(roundTo(toDisplay(quantity, value, units), decimalsFor(quantity, units) + 1));
}

/**
 * Numeric input. When `quantity` is given, `value` is metric and the field shows
 * and accepts the user's preferred unit.
 */
export function NumberField({
  label,
  value,
  onChange,
  quantity,
  suffix,
  integer,
  allowNegative,
  placeholder,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  quantity?: Quantity;
  suffix?: string;
  integer?: boolean;
  allowNegative?: boolean;
  placeholder?: string;
}) {
  const { units } = useSettings();
  const [text, setText] = useState(() => format(value, quantity, units));
  const [lastValue, setLastValue] = useState(value);
  const [lastUnits, setLastUnits] = useState(units);

  // Re-sync when the value changes from outside (e.g. a conditions fetch) or units change.
  if (value !== lastValue || units !== lastUnits) {
    setLastValue(value);
    setLastUnits(units);
    const typed = parseNumber(text);
    const typedMetric =
      typed == null ? null : quantity ? fromDisplay(quantity, typed, units) : typed;
    if (units !== lastUnits || typedMetric !== value) setText(format(value, quantity, units));
  }

  const handleChange = (next: string) => {
    setText(next);
    let n = parseNumber(next);
    if (n != null && integer) n = Math.round(n);
    const metric = n == null ? null : quantity ? fromDisplay(quantity, n, units) : n;
    setLastValue(metric);
    onChange(metric);
  };

  return (
    <TextField
      label={label}
      value={text}
      onChangeText={handleChange}
      keyboardType={
        integer ? 'number-pad' : allowNegative ? 'numbers-and-punctuation' : 'decimal-pad'
      }
      suffix={quantity ? unitLabel(quantity, units) : suffix}
      placeholder={placeholder}
      inputMode={allowNegative ? undefined : integer ? 'numeric' : 'decimal'}
    />
  );
}
