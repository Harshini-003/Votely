import { describe, expect, it } from 'vitest'
import { csvCell } from './csv'

describe('CSV reports', () => {
  it('quotes and escapes text fields', () => {
    expect(csvCell('A, "quoted" option')).toBe('"A, ""quoted"" option"')
    expect(csvCell(12)).toBe('12')
  })
  it('neutralizes spreadsheet formulas even with leading whitespace', () => {
    expect(csvCell('  =2+2')).toBe('"\'  =2+2"')
    expect(csvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"')
  })
})
