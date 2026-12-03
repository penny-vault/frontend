import type { PortfolioSecurity } from '@/api/endpoints/portfolios'

export const CASH_SECURITY_ID = '$CASH'

/** Display label for a security; the cash bucket reads as "Cash". */
export function securityLabel(s: Pick<PortfolioSecurity, 'id' | 'ticker'>): string {
  return s.id === CASH_SECURITY_ID ? 'Cash' : s.ticker
}
