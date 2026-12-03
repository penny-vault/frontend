import {
  getPortfolioHoldingsImpact,
  type GetHoldingsImpactParams,
  type HoldingsImpactResponse
} from '@/api/endpoints/portfolios'
import { computed, type Ref } from 'vue'
import { useRecalculatingQuery } from './useRecalculatingQuery'

export function usePortfolioHoldingsImpact(
  portfolioId: Ref<string | null>,
  params: GetHoldingsImpactParams = {}
) {
  return useRecalculatingQuery<HoldingsImpactResponse>({
    queryKey: computed(() => ['portfolio-holdings-impact', portfolioId.value, params.top ?? null]),
    queryFn: () => {
      if (!portfolioId.value) throw new Error('portfolioId is required')
      return getPortfolioHoldingsImpact(portfolioId.value, params)
    },
    enabled: computed(() => !!portfolioId.value)
  })
}
