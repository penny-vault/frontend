import { describe, it, expect } from 'vitest'
import {
  formatWeights,
  paramError,
  paramKind,
  paramText,
  paramValue,
  parseWeights,
  weightsError
} from '@/util/strategyParams'
import type { StrategyParameter } from '@/api/endpoints/strategies'

const p = (type: string, extra: Partial<StrategyParameter> = {}): StrategyParameter => ({
  name: 'x',
  type,
  ...extra
})

describe('paramKind', () => {
  it('maps pvbt Go type names', () => {
    expect(paramKind(p('int'))).toBe('int')
    expect(paramKind(p('float64'))).toBe('float')
    expect(paramKind(p('bool'))).toBe('bool')
    expect(paramKind(p('asset.Asset'))).toBe('asset')
    expect(paramKind(p('universe.Universe'))).toBe('universe')
    expect(paramKind(p('portfolio.TargetWeights'))).toBe('weights')
    expect(paramKind(p('string'))).toBe('text')
    expect(paramKind(p('string', { choices: ['A', 'B'] }))).toBe('choice')
  })
})

describe('target weights', () => {
  it('parses pvbt text in order and normalises tickers', () => {
    expect(parseWeights(' spy:0.6, IEF:0.4 ')).toEqual([
      { ticker: 'SPY', weight: 0.6 },
      { ticker: 'IEF', weight: 0.4 }
    ])
  })

  it('round-trips without floating-point noise', () => {
    const rows = [
      { ticker: 'A', weight: 0.1 + 0.2 },
      { ticker: 'B', weight: 0.7 }
    ]
    expect(formatWeights(rows)).toBe('A:0.3,B:0.7')
    expect(parseWeights(formatWeights(rows))).toEqual([
      { ticker: 'A', weight: 0.3 },
      { ticker: 'B', weight: 0.7 }
    ])
  })

  it('accepts a total of exactly 100% or less', () => {
    expect(weightsError(parseWeights('SPY:0.6,IEF:0.4'))).toBeNull()
    expect(weightsError(parseWeights('SPY:0.5'))).toBeNull()
  })

  it('rejects what pvbt rejects', () => {
    expect(weightsError(parseWeights(''))).toMatch(/at least one/)
    expect(weightsError(parseWeights(':0.5'))).toMatch(/ticker for holding 1/)
    expect(weightsError(parseWeights('SPY:'))).toMatch(/weight for SPY/)
    expect(weightsError(parseWeights('SPY:abc'))).toMatch(/weight for SPY/)
    expect(weightsError(parseWeights('SPY:-0.1'))).toMatch(/negative/)
    expect(weightsError(parseWeights('SPY:0.3,spy:0.3'))).toMatch(/more than once/)
    expect(weightsError(parseWeights('SPY:0.7,IEF:0.4'))).toMatch(/110%/)
  })
})

describe('paramValue and paramError', () => {
  it('sends numbers and booleans typed, the rest as pvbt text', () => {
    expect(paramValue(p('int'), '12')).toBe(12)
    expect(paramValue(p('float64'), '0.05')).toBe(0.05)
    expect(paramValue(p('bool'), 'true')).toBe(true)
    expect(paramValue(p('universe.Universe'), 'vti, vea')).toBe('VTI,VEA')
    expect(paramValue(p('portfolio.TargetWeights'), 'spy:0.60')).toBe('SPY:0.6')
  })

  it('validates by kind', () => {
    expect(paramError(p('int'), '1.5')).not.toBeNull()
    expect(paramError(p('float64'), 'abc')).not.toBeNull()
    expect(paramError(p('asset.Asset'), '')).not.toBeNull()
    expect(paramError(p('universe.Universe'), '')).not.toBeNull()
    expect(paramError(p('string', { choices: ['Weekly', 'Monthly'] }), 'Daily')).toMatch(
      /Weekly, Monthly/
    )
    expect(paramError(p('string'), '')).toBeNull()
  })

  it('reads defaults and presets as text', () => {
    expect(paramText(12)).toBe('12')
    expect(paramText(['SPY', 'QQQ'])).toBe('SPY,QQQ')
    expect(paramText(null)).toBe('')
  })
})
