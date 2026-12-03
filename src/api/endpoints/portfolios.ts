import { apiClient, type ApiFetchOptions } from '../client'
import type { components, operations } from '../types'

export type Portfolio = components['schemas']['Portfolio']
export type PortfolioCreated = components['schemas']['PortfolioCreated']
export type PortfolioSummary = components['schemas']['PortfolioSummary']
export type Drawdown = components['schemas']['Drawdown']
export type PortfolioStatistic = components['schemas']['PortfolioStatistic']
export type TrailingReturnRow = components['schemas']['TrailingReturnRow']
// selectedValue and selectedMarketValue are hand-added until pv-api publishes
// them (see the securities filter on /performance); drop the extension after
// `npm run types:generate`.
export type PerformancePoint = components['schemas']['PerformancePoint'] & {
  /** Starting portfolio value plus the selected securities' cumulative profit. */
  selectedValue?: number | null
  /** Market value of the selected securities at the close. */
  selectedMarketValue?: number | null
}
export type PortfolioPerformance = Omit<components['schemas']['PortfolioPerformance'], 'points'> & {
  points: PerformancePoint[]
}
export type Holding = components['schemas']['Holding']
export type HoldingsResponse = components['schemas']['HoldingsResponse']
export type HistoricalHolding = components['schemas']['HistoricalHolding']
export type HoldingsAsOfResponse = components['schemas']['HoldingsAsOfResponse']
export type HoldingsHistoryEntry = components['schemas']['HoldingsHistoryEntry']
export type HoldingsHistoryResponse = components['schemas']['HoldingsHistoryResponse']
export type Transaction = components['schemas']['Transaction']
export type TransactionsResponse = components['schemas']['TransactionsResponse']
export type TransactionType = Transaction['type']
export type BacktestRun = components['schemas']['BacktestRun']
export type PredictionResponse = components['schemas']['PredictionResponse']
export type PredictedTransaction = components['schemas']['PredictedTransaction']
export type PredictedHolding = components['schemas']['PredictedHolding']
export type PredictionAnnotation = components['schemas']['PredictionAnnotation']
export type PortfolioMetrics = components['schemas']['PortfolioMetrics']
export type MetricGroup = components['schemas']['MetricGroup']
export type RecalculatingResponse = components['schemas']['RecalculatingResponse']

export type MaybeRecalculating<T> =
  | { recalculating: false; data: T }
  | { recalculating: true; info: RecalculatingResponse }

async function getOrRecalculating<T>(
  url: string,
  options: ApiFetchOptions = {}
): Promise<MaybeRecalculating<T>> {
  const response = await apiClient.raw<T | RecalculatingResponse>(url, options)
  if (response.status === 202) {
    return { recalculating: true, info: response._data as RecalculatingResponse }
  }
  return { recalculating: false, data: response._data as T }
}

// listPortfolios returns Portfolio[]; the KPI fields the dashboard needs
// (currentValue, ytdReturn, maxDrawdown, inceptionDate) live on Portfolio itself.
export type PortfolioListItem = Portfolio

export type PortfolioCreateRequest = components['schemas']['PortfolioCreateRequest']

export function listPortfolios(): Promise<PortfolioListItem[]> {
  return apiClient<PortfolioListItem[]>('/portfolios')
}

export function createPortfolio(body: PortfolioCreateRequest): Promise<PortfolioCreated> {
  return apiClient<PortfolioCreated>('/portfolios', { method: 'POST', body })
}

export function getPortfolio(slug: string): Promise<Portfolio> {
  return apiClient<Portfolio>(`/portfolios/${slug}`)
}

export type PortfolioUpdateRequest = components['schemas']['PortfolioUpdateRequest']

export function updatePortfolio(slug: string, body: PortfolioUpdateRequest): Promise<Portfolio> {
  return apiClient<Portfolio>(`/portfolios/${slug}`, { method: 'PATCH', body })
}

export function deletePortfolio(slug: string): Promise<void> {
  return apiClient<void>(`/portfolios/${slug}`, { method: 'DELETE' })
}

export function triggerPortfolioRun(slug: string): Promise<BacktestRun> {
  return apiClient<BacktestRun>(`/portfolios/${slug}/run`, { method: 'POST' })
}

export type UpgradePortfolioRequest = NonNullable<
  operations['upgradePortfolioStrategy']['requestBody']
>['content']['application/json']

export type UpgradePortfolioResponse =
  operations['upgradePortfolioStrategy']['responses'][200]['content']['application/json']

export function upgradePortfolio(
  slug: string,
  body: UpgradePortfolioRequest = {}
): Promise<UpgradePortfolioResponse> {
  return apiClient<UpgradePortfolioResponse>(`/portfolios/${slug}/upgrade`, {
    method: 'POST',
    body
  })
}

export function getPortfolioRun(slug: string, runId: string): Promise<BacktestRun> {
  return apiClient<BacktestRun>(`/portfolios/${slug}/runs/${runId}`)
}

export function getPortfolioSummary(slug: string): Promise<MaybeRecalculating<PortfolioSummary>> {
  return getOrRecalculating<PortfolioSummary>(`/portfolios/${slug}/summary`)
}

export interface GetDrawdownsParams {
  /** Security ids from getPortfolioSecurities; empty or omitted means unfiltered. */
  securities?: string[]
  /**
   * With securities: 'return' (default) finds drawdowns of the selection held
   * on its own; 'contribution' finds drops in its share of the portfolio.
   */
  measure?: 'return' | 'contribution'
}

export function getPortfolioDrawdowns(
  slug: string,
  params: GetDrawdownsParams = {}
): Promise<MaybeRecalculating<Drawdown[]>> {
  const queryParams: Record<string, string> = {}
  if (params.securities?.length) {
    queryParams.securities = params.securities.join(',')
    if (params.measure) queryParams.measure = params.measure
  }
  return getOrRecalculating<Drawdown[]>(`/portfolios/${slug}/drawdowns`, { params: queryParams })
}

export function getPortfolioStatistics(
  slug: string
): Promise<MaybeRecalculating<PortfolioStatistic[]>> {
  return getOrRecalculating<PortfolioStatistic[]>(`/portfolios/${slug}/statistics`)
}

export interface GetMetricsParams {
  window?: string
  metric?: string
}

export function getPortfolioMetrics(
  slug: string,
  params: GetMetricsParams = {}
): Promise<MaybeRecalculating<PortfolioMetrics>> {
  return getOrRecalculating<PortfolioMetrics>(`/portfolios/${slug}/metrics`, { params })
}

export function getPortfolioTrailingReturns(
  slug: string
): Promise<MaybeRecalculating<TrailingReturnRow[]>> {
  return getOrRecalculating<TrailingReturnRow[]>(`/portfolios/${slug}/trailing-returns`)
}

export interface GetPerformanceParams {
  from?: string
  to?: string
  resolution?: 'daily' | 'weekly' | 'monthly'
  /**
   * Security ids from getPortfolioSecurities. When set, each point also has
   * selectedValue and selectedMarketValue for these securities. Empty or
   * omitted means unfiltered.
   */
  securities?: string[]
}

export function getPortfolioPerformance(
  slug: string,
  params: GetPerformanceParams = {}
): Promise<MaybeRecalculating<PortfolioPerformance>> {
  const { securities, ...rest } = params
  const queryParams: Record<string, string> = {}
  for (const [k, v] of Object.entries(rest)) if (v !== undefined) queryParams[k] = v
  if (securities?.length) queryParams.securities = securities.join(',')
  return getOrRecalculating<PortfolioPerformance>(`/portfolios/${slug}/performance`, {
    params: queryParams
  })
}

// Hand-written until pv-api publishes GET /portfolios/{slug}/securities in
// openapi.yaml; switch to components['schemas'] after `npm run types:generate`.
export interface PortfolioSecurity {
  /** Composite FIGI, or "$CASH" for the cash bucket. */
  id: string
  ticker: string
  figi?: string | null
  holdingDays: number
  avgWeightHeld: number
  firstHeld: string
  lastHeld: string
}

export interface PortfolioSecuritiesResponse {
  portfolioSlug: string
  asOf: string
  securities: PortfolioSecurity[]
}

export function getPortfolioSecurities(
  slug: string
): Promise<MaybeRecalculating<PortfolioSecuritiesResponse>> {
  return getOrRecalculating<PortfolioSecuritiesResponse>(`/portfolios/${slug}/securities`)
}

export function getPortfolioHoldings(slug: string): Promise<MaybeRecalculating<HoldingsResponse>> {
  return getOrRecalculating<HoldingsResponse>(`/portfolios/${slug}/holdings`)
}

// 404 means the portfolio's snapshot predates trade predictions; callers
// should treat it as "not available" rather than an error.
export function getPortfolioPrediction(
  slug: string
): Promise<MaybeRecalculating<PredictionResponse>> {
  return getOrRecalculating<PredictionResponse>(`/portfolios/${slug}/prediction`)
}

export function getPortfolioHoldingsHistory(
  slug: string
): Promise<MaybeRecalculating<HoldingsHistoryResponse>> {
  return getOrRecalculating<HoldingsHistoryResponse>(`/portfolios/${slug}/holdings/history`)
}

export interface GetTransactionsParams {
  from?: string
  to?: string
  types?: TransactionType[]
}

export function getPortfolioTransactions(
  slug: string,
  params: GetTransactionsParams = {}
): Promise<MaybeRecalculating<TransactionsResponse>> {
  const queryParams: Record<string, string> = {}
  if (params.from) queryParams.from = params.from
  if (params.to) queryParams.to = params.to
  if (params.types?.length) queryParams.type = params.types.join(',')
  return getOrRecalculating<TransactionsResponse>(`/portfolios/${slug}/transactions`, {
    params: queryParams
  })
}

// holdingReturn is hand-added until pv-api publishes it; drop the extensions
// after `npm run types:generate`.
export type HoldingsImpactItem = components['schemas']['HoldingsImpactItem'] & {
  /** The security's own time-weighted return over the days it was held in the period. */
  holdingReturn?: number | null
}
export type HoldingsImpactPeriod = Omit<components['schemas']['HoldingsImpactPeriod'], 'items'> & {
  items: HoldingsImpactItem[]
}
export type HoldingsImpactResponse = Omit<
  components['schemas']['HoldingsImpactResponse'],
  'periods'
> & {
  periods: HoldingsImpactPeriod[]
}
export type HoldingsImpactRest = components['schemas']['HoldingsImpactRest']
export type HoldingsImpactPeriodKey = HoldingsImpactPeriod['period']

export interface GetHoldingsImpactParams {
  /** Named items per period; 'all' returns every holding with an empty rest. */
  top?: number | 'all'
}

export function getPortfolioHoldingsImpact(
  slug: string,
  params: GetHoldingsImpactParams = {}
): Promise<MaybeRecalculating<HoldingsImpactResponse>> {
  const queryParams: Record<string, string> = {}
  if (params.top !== undefined) queryParams.top = String(params.top)
  return getOrRecalculating<HoldingsImpactResponse>(`/portfolios/${slug}/holdings-impact`, {
    params: queryParams
  })
}

export type EmailSummaryRequest = components['schemas']['EmailSummaryRequest']

export function sendPortfolioEmailSummary(slug: string, body: EmailSummaryRequest): Promise<void> {
  return apiClient<void>(`/portfolios/${slug}/email-summary`, {
    method: 'POST',
    body
  })
}

// Factor analysis — hand-typed, not yet in the backend OpenAPI spec
export type FactorKey = 'market' | 'size' | 'value' | 'momentum' | 'quality' | 'lowvol'
export type FactorPeriodKey = '1y' | '3y' | '5y' | 'inception'

export interface FactorDriver {
  ticker: string
  contribution: number
}

export interface FactorTimePoint {
  date: string
  exposure: number
}

export interface FactorLoading {
  factor: FactorKey
  portfolio: number
  benchmark: number
  active: number
  returnContribution: number
  varianceShare: number
  tStat: number
  timeSeries: FactorTimePoint[]
  positiveDrivers: FactorDriver[]
  negativeDrivers: FactorDriver[]
}

export interface FactorPeriod {
  period: FactorPeriodKey
  label: string
  startDate: string
  endDate: string
  years: number
  totalReturn: number
  alpha: number
  rSquared: number
  idiosyncraticShare: number
  factors: FactorLoading[]
}

export interface PortfolioFactorAnalysis {
  periods: FactorPeriod[]
}

export function getPortfolioFactors(slug: string): Promise<PortfolioFactorAnalysis> {
  return apiClient<PortfolioFactorAnalysis>(`/portfolios/${slug}/factors`)
}
