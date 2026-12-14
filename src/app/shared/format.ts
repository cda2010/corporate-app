export function formatAmount(n: number, currency = 'XOF'): string {
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString('fr-FR', { maximumFractionDigits: 0 });
  const sign = n < 0 ? '−' : '';
  if (currency === 'XOF') return `${sign}${formatted} F`;
  return `${sign}${formatted} ${currency}`;
}

export function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}
