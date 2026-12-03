import { getPortfolioDrawdowns, type Drawdown } from '@/api/endpoints/portfolios'
import { computed, ref, type Ref } from 'vue'
import type { SelectionMeasure } from '@/util/returns'
import { useRecalculatingQuery } from './useRecalculatingQuery'

export function usePortfolioDrawdowns(
  portfolioId: Ref<string | null>,
  securities: Ref<string[]> = ref([]),
  measure: Ref<SelectionMeasure> = ref('return')
) {
  return useRecalculatingQuery<Drawdown[]>({
    queryKey: computed(() => [
      'portfolio',
      portfolioId.value,
      'drawdowns',
      securities.value,
      measure.value
    ]),
    queryFn: () => {
      if (!portfolioId.value) throw new Error('portfolioId is required')
      return getPortfolioDrawdowns(portfolioId.value, {
        securities: securities.value,
        measure: measure.value
      })
    },
    enabled: computed(() => !!portfolioId.value),
    // Same portfolio, different filter: keep the old list up until the new one lands.
    keepPreviousIf: (prev) => prev[1] === portfolioId.value
  })
}
