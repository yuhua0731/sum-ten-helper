import assert from 'node:assert/strict'
import {replay} from './oracle.mjs'

export function verifyGroups(grid, groups) {
  replay(grid, [])
  assert.ok(Array.isArray(groups))
  const board = grid.map(row => row.slice())
  let count = 0, seed = 5347
  for (const [i, group] of groups.entries()) {
    assert.ok(Array.isArray(group) && group.length, 'empty or invalid group ' + i)
    const used = new Set()
    for (const rect of group) {
      replay(board, [rect])
      const [top, left, bottom, right] = rect
      for (let r = top; r <= bottom; r++) {
        for (let c = left; c <= right; c++) {
          if (!board[r][c]) continue
          const pos = r * board[0].length + c
          assert.ok(!used.has(pos), 'shared live cell in group ' + i + ' at ' + [r,c])
          used.add(pos)
        }
      }
    }
    const random = group.slice()
    for (let j = random.length - 1; j > 0; j--) {
      seed = seed * 16807 % 2147483647
      const k = seed % (j + 1)
      ;[random[j], random[k]] = [random[k], random[j]]
    }
    const final = [group, group.slice().reverse(), random].map(order => {
      const state = board.map(row => row.slice())
      for (const rect of order) {
        replay(state, [rect])
        const [a, b, c, d] = rect
        for (let r = a; r <= c; r++) state[r].fill(0, b, d+1)
      }
      return state
    })
    for (const pos of used) board[Math.floor(pos / board[0].length)][pos % board[0].length] = 0
    for (const end of final) assert.deepEqual(end, board)
    count += used.size
  }
  return count
}
