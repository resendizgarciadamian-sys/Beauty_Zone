/**
 * Strict client-side numeric & domain sanitizers for BEAUTY ZONE.
 * Prevents typing letters, spaces, scientific notation ("e"), or invalid symbols live.
 */

export function digitsOnly(value: string, maxLength?: number): string {
  const cleaned = value.replace(/\D/g, '');
  return typeof maxLength === 'number' ? cleaned.slice(0, maxLength) : cleaned;
}

export function decimalOnly(value: string, maxDecimals = 2, maxDigitsBeforeDot = 7): string {
  const cleaned = value.replace(/[^\d.]/g, '');
  const firstDotIdx = cleaned.indexOf('.');
  if (firstDotIdx === -1) {
    return cleaned.slice(0, maxDigitsBeforeDot);
  }
  const intPart = cleaned.slice(0, firstDotIdx).slice(0, maxDigitsBeforeDot);
  const decPart = cleaned
    .slice(firstDotIdx + 1)
    .replace(/\./g, '')
    .slice(0, maxDecimals);
  return `${intPart || '0'}.${decPart}`;
}

export function signedDecimalOnly(value: string, maxDecimals = 6): string {
  const trimmed = value.replace(/[^\d.-]/g, '');
  const hasLeadingMinus = trimmed.startsWith('-');
  const unsigned = trimmed.replace(/-/g, '');
  const firstDotIdx = unsigned.indexOf('.');
  let formatted = unsigned;
  if (firstDotIdx !== -1) {
    const intPart = unsigned.slice(0, firstDotIdx).slice(0, 3);
    const decPart = unsigned
      .slice(firstDotIdx + 1)
      .replace(/\./g, '')
      .slice(0, maxDecimals);
    formatted = `${intPart}.${decPart}`;
  } else {
    formatted = unsigned.slice(0, 3);
  }
  return `${hasLeadingMinus ? '-' : ''}${formatted}`;
}

export function isExactTenDigits(phone: string): boolean {
  return /^\d{10}$/.test(phone.trim());
}

export function getTenDigitPhoneWarning(phone: string): string | null {
  if (!phone) return null;
  if (phone.length < 10) {
    return `El número telefónico debe tener exactamente 10 dígitos (llevas ${phone.length}/10).`;
  }
  if (!/^\d{10}$/.test(phone)) {
    return 'El número telefónico debe contener únicamente 10 dígitos numéricos.';
  }
  return null;
}
