import { apiClient } from '../client'
import type { components } from '../types'

// Strategy registry. Strategy itself is still hand-typed against the pv-api
// openapi; the describe, parameter and preset types are generated.

export type StrategyInstallState = 'pending' | 'installing' | 'ready' | 'failed'

// Generated from pv-api's openapi.yaml. A parameter's `type` is pvbt's Go type
// name; `choices`, `min` and `max` come from the strategy's struct tags.
export type StrategyParameter = components['schemas']['StrategyParameter']
export type StrategyPreset = components['schemas']['StrategyPreset']
export type StrategyDescribe = components['schemas']['StrategyDescribe']

export interface Strategy {
  shortCode: string
  repoOwner: string
  repoName: string
  cloneUrl?: string
  isOfficial: boolean
  ownerSub?: string | null
  description?: string | null
  categories?: string[]
  stars?: number | null
  installState: StrategyInstallState
  installedVer?: string | null
  lastAttemptedVer?: string | null
  installError?: string | null
  installedAt?: string | null
  describe?: StrategyDescribe | null
  cagr?: number | null
  maxDrawDown?: number | null
  sharpe?: number | null
  sortino?: number | null
  ulcerIndex?: number | null
  beta?: number | null
  alpha?: number | null
  stdDev?: number | null
  taxCostRatio?: number | null
  oneYearReturn?: number | null
  ytdReturn?: number | null
  benchmarkYtdReturn?: number | null
}

export function listStrategies(): Promise<Strategy[]> {
  return apiClient<Strategy[]>('/strategies')
}

export function getStrategy(shortCode: string): Promise<Strategy> {
  return apiClient<Strategy>(`/strategies/${shortCode}`)
}
