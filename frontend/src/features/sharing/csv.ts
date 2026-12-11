type Cell = string | number

export function csvCell(value: Cell) {
  if (typeof value === 'number') return String(value)
  let start = 0
  while (
    start < value.length &&
    (value.charCodeAt(start) <= 32 || !value[start].trim())
  )
    start++
  const formula = ['=', '+', '@', '-'].includes(value[start])
  const safe = formula || /^[\t\r\n]/.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}
