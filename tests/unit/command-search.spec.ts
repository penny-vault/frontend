import { describe, it, expect } from 'vitest'
import { scoreItem, scorePair, tokenize } from '@/util/commandSearch'
import { keyCaps } from '@/util/shortcuts'

const growth = { label: 'Adaptive Momentum — Growth Sleeve', keywords: 'SPY adm' }
const risk = { label: 'Risk' }

const score = (q: string, item = growth) => scoreItem(tokenize(q), item)

describe('scoreItem', () => {
  it('needs every word to match, in any order', () => {
    expect(score('sleeve growth')).toBeGreaterThan(0)
    expect(score('growth bond')).toBe(0)
  })
  it('matches initials and keywords', () => {
    expect(score('amgs')).toBeGreaterThan(0)
    expect(score('spy')).toBeGreaterThan(0)
  })
  it('ranks word starts over text inside a word, and leading text first', () => {
    expect(score('growth')).toBeGreaterThan(score('rowth'))
    expect(score('adaptive')).toBeGreaterThan(score('growth'))
  })
  it('matches nothing for empty or punctuation-only text', () => {
    expect(score('')).toBe(0)
    expect(score('--')).toBe(0)
  })
})

describe('scorePair', () => {
  const pair = (q: string, p = growth, v = risk) => scorePair(tokenize(q), p, v)
  it('matches a portfolio and view in either order', () => {
    expect(pair('growth risk')).toBeGreaterThan(0)
    expect(pair('risk growth')).toBeGreaterThan(0)
  })
  it('needs both parts', () => {
    expect(pair('risk')).toBe(0)
    expect(pair('growth')).toBe(0)
    expect(pair('bond risk')).toBe(0)
  })
  it('handles a view word that is also in the portfolio name', () => {
    expect(pair('risk parity risk', { label: 'Risk Parity', keywords: '' })).toBeGreaterThan(0)
  })
})

describe('keyCaps', () => {
  it('draws combinations and sequences', () => {
    expect(keyCaps('mod+k', true)).toEqual(['⌘', 'K'])
    expect(keyCaps('mod+k', false)).toEqual(['Ctrl', 'K'])
    expect(keyCaps('g p')).toEqual(['G', 'P'])
  })
})
