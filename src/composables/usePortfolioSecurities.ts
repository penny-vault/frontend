import {
  getPortfolioSecurities,
  type PortfolioSecuritiesResponse
} from '@/api/endpoints/portfolios'
import { computed, type Ref } from 'vue'
import { useRecalculatingQuery } from './useRecalculatingQuery'

export function usePortfolioSecurities(portfolioId: Ref<string | null>) {
  return useRecalculatingQuery<PortfolioSecuritiesResponse>({
    queryKey: computed(() => ['portfolio', portfolioId.value, 'securities']),
    queryFn: () => {
      if (!portfolioId.value) throw new Error('portfolioId is required')
      return getPortfolioSecurities(portfolioId.value)
    },
    enabled: computed(() => !!portfolioId.value),
    staleTime: 5 * 60_000
  })
}
