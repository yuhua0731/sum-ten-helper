function board(grid) {
  if (!Array.isArray(grid) || !grid.length || !grid[0]?.length ||
      !grid.every(row => Array.isArray(row) && row.length === grid[0].length &&
        row.every(v => Number.isInteger(v) && v >= 0 && v <= 9))) {
    throw new TypeError('Expected a nonempty rectangular grid of integers 0–9')
  }
  return grid.map(row => row.slice())
}

function remove(grid, top, left, bottom, right) {
  let sum = 0
  const cells = []
  for (let r = top; r <= bottom; r++) {
    for (let c = left; c <= right; c++) {
      if (grid[r][c]) {
        sum += grid[r][c]
        cells.push([r, c])
      }
    }
  }
  if (sum !== 10) return { sum }
  const next = grid.map(row => row.slice())
  for (const [r, c] of cells) next[r][c] = 0
  return { sum, next, count: cells.length }
}

export function brute(grid) {
  const memo = new Map()
  function visit(g) {
    const key = g.flat().join('')
    if (memo.has(key)) return memo.get(key)
    let best = 0
    for (let t = 0; t < g.length; t++)
      for (let b = t; b < g.length; b++)
        for (let l = 0; l < g[0].length; l++)
          for (let r = l; r < g[0].length; r++) {
            const { next, count } = remove(g, t, l, b, r)
            if (next) best = Math.max(best, count + visit(next))
          }
    memo.set(key, best)
    return best
  }
  return visit(board(grid))
}

export function replay(grid, moves) {
  let g = board(grid)
  let removed = 0
  if (!Array.isArray(moves)) throw new TypeError('Expected an array of moves')
  for (const [i, m] of moves.entries()) {
    if (!Array.isArray(m) || m.length !== 4 || !m.every(Number.isInteger) ||
        m[0] < 0 || m[1] < 0 || m[0] > m[2] || m[1] > m[3] ||
        m[2] >= g.length || m[3] >= g[0].length) {
      throw new RangeError(`moves[${i}] = ${JSON.stringify(m)}: expected [top,left,bottom,right] within the grid`)
    }
    const { sum, next, count } = remove(g, ...m)
    if (!next) throw new Error(`moves[${i}] = [${m}]: sum ${sum}, expected 10`)
    removed += count
    g = next
  }
  return removed
}
