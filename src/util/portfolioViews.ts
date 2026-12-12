/** The views inside a portfolio, in tab order. Number keys 1-7 follow this order. */
export const PORTFOLIO_VIEWS = [
  { name: 'portfolio-summary', label: 'Overview' },
  { name: 'portfolio-returns', label: 'Returns' },
  { name: 'portfolio-vs-benchmark', label: 'vs. Benchmark' },
  { name: 'portfolio-risk', label: 'Risk' },
  { name: 'portfolio-holdings', label: 'Holdings' },
  { name: 'portfolio-transactions', label: 'Transactions' },
  { name: 'portfolio-settings', label: 'Settings' }
] as const
