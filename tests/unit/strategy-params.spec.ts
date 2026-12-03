import { describe, it, expect } from 'vitest'
import {
  defaultPresetLabel,
  defaultValues,
  formatWeights,
  isOptional,
  paramRange,
  paramError,
  paramKind,
  paramText,
  paramValue,
  parseWeights,
  presetValues,
  weightsError
} from '@/util/strategyParams'
import type { StrategyParameter } from '@/api/endpoints/strategies'

// A default by default, so only the optional tests are optional.
const p = (type: string, extra: Partial<StrategyParameter> = {}): StrategyParameter => ({
  name: 'x',
  type,
  default: 'd',
  ...extra
})

describe('paramKind', () => {
  it('maps pvbt Go type names', () => {
    expect(paramKind(p('int'))).toBe('int')
    expect(paramKind(p('float64'))).toBe('float')
    expect(paramKind(p('bool'))).toBe('bool')
    expect(paramKind(p('asset.Asset'))).toBe('asset')
    expect(paramKind(p('universe.Universe'))).toBe('universe')
    expect(paramKind(p('portfolio.WeightedAssetList'))).toBe('weights')
    expect(paramKind(p('string'))).toBe('text')
    expect(paramKind(p('string', { choices: ['A', 'B'] }))).toBe('choice')
    expect(paramKind(p('[]string', { choices: ['A', 'B'] }))).toBe('multi')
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

  it('allows rounding up to pvbt’s 1.0001 limit', () => {
    expect(weightsError(parseWeights('A:0.3334,B:0.3333,C:0.3334'))).toBeNull()
    expect(weightsError(parseWeights('A:0.5,B:0.5001'))).toBeNull()
    expect(weightsError(parseWeights('A:0.5,B:0.5002'))).toMatch(/Bring them down/)
  })
})

describe('paramValue and paramError', () => {
  it('sends numbers and booleans typed, the rest as pvbt text', () => {
    expect(paramValue(p('int'), '12')).toBe(12)
    expect(paramValue(p('float64'), '0.05')).toBe(0.05)
    expect(paramValue(p('bool'), 'true')).toBe(true)
    expect(paramValue(p('universe.Universe'), 'vti, vea')).toBe('VTI,VEA')
    expect(paramValue(p('portfolio.WeightedAssetList'), 'spy:0.60')).toBe('SPY:0.6')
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

describe('multiple choice', () => {
  const factors = p('[]string', {
    choices: ['Value', 'Momentum', 'Quality'],
    default: 'Value,Momentum'
  })

  it('sends the picks in the strategy’s order', () => {
    expect(paramValue(factors, 'Momentum,Value')).toBe('Value,Momentum')
  })

  it('allows picking none, which sends ""', () => {
    expect(paramError(factors, '')).toBeNull()
    expect(paramValue(factors, '')).toBe('')
  })

  it('rejects a value that is not an option', () => {
    expect(paramError(factors, 'Value,Size')).toMatch(/Size/)
  })

  it('still requires exactly one choice for a string parameter', () => {
    const one = p('string', { choices: ['Weekly', 'Monthly'], default: 'Weekly' })
    expect(paramError(one, '')).not.toBeNull()
    expect(paramError(one, 'Weekly,Monthly')).not.toBeNull()
  })
})

describe('limits', () => {
  it('checks min and max inclusively, including a limit of 0', () => {
    const n = p('int', { min: 0, max: 9 })
    expect(paramError(n, '0')).toBeNull()
    expect(paramError(n, '9')).toBeNull()
    expect(paramError(n, '-1')).toMatch(/from 0 to 9/)
    expect(paramError(n, '10')).toMatch(/from 0 to 9/)
    const f = p('float64', { max: 0 })
    expect(paramError(f, '0.5')).toMatch(/at most 0/)
    expect(paramError(f, '-0.5')).toBeNull()
  })

  it('describes the range', () => {
    expect(paramRange(p('int', { min: 1, max: 24 }))).toBe('1 to 24')
    expect(paramRange(p('float64', { min: 0 }))).toBe('at least 0')
    expect(paramRange(p('float64', { max: 1 }))).toBe('at most 1')
    expect(paramRange(p('int'))).toBeNull()
    expect(paramRange(p('string', { min: 1 }))).toBeNull()
  })
})

describe('optional parameters', () => {
  it('treats a missing or empty default as optional', () => {
    expect(isOptional(p('int', { default: undefined }))).toBe(true)
    expect(isOptional(p('int', { default: '' }))).toBe(true)
    expect(isOptional(p('int', { default: 0 }))).toBe(false)
  })

  it('may be left blank and sends "" for every kind, numbers included', () => {
    for (const type of [
      'int',
      'float64',
      'asset.Asset',
      'universe.Universe',
      'portfolio.WeightedAssetList',
      'string'
    ]) {
      const opt = p(type, { default: '' })
      expect(paramError(opt, '')).toBeNull()
      expect(paramValue(opt, '')).toBe('')
    }
    const pick = p('string', { choices: ['SMA', 'EMA'], default: undefined })
    expect(paramError(pick, '')).toBeNull()
    expect(paramValue(pick, '')).toBe('')
  })

  it('still checks a value when one is entered', () => {
    expect(paramError(p('int', { default: '', min: 0 }), '-1')).not.toBeNull()
  })

  it('requires a value when there is a default', () => {
    expect(paramError(p('int'), '')).not.toBeNull()
    expect(paramError(p('asset.Asset'), '')).not.toBeNull()
  })
})

describe('presets', () => {
  const params = [
    p('int', { name: 'lookback', default: 12 }),
    p('string', { name: 'period', default: 'Monthly' }),
    p('[]string', { name: 'factors', default: 'Value', choices: ['Value', 'Momentum'] })
  ]
  const presets = [
    { name: 'aggressive', parameters: { lookback: 6, period: 'Weekly' } },
    { name: 'momentum', parameters: { factors: 'Momentum' } }
  ]

  it('starts from the defaults', () => {
    expect(defaultValues(params)).toEqual({ lookback: '12', period: 'Monthly', factors: 'Value' })
  })

  it('applies a preset on top of the defaults, not on top of the previous preset', () => {
    expect(presetValues(params, presets, 'momentum')).toEqual({
      lookback: '12',
      period: 'Monthly',
      factors: 'Momentum'
    })
    expect(presetValues(params, presets, '')).toEqual(defaultValues(params))
  })

  it('labels the defaults so they do not clash with a preset named Default', () => {
    expect(defaultPresetLabel(presets)).toBe('Default')
    expect(defaultPresetLabel([{ name: 'Default', parameters: {} }])).toBe('Strategy defaults')
  })
})
