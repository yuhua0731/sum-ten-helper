import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {verifyGroups} from './batchcheck.mjs'
import {solve,make} from './test.mjs'
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8')
const groupMoves=Function(app.slice(app.indexOf('function groupMoves('),app.indexOf('function framesFor('))+'return groupMoves')()
let tests=0
function check(grid,route){
  const box={rows:grid.length,cols:grid[0].length}
  const groups=groupMoves(grid.flat(),box,route).map(g=>g.map(m=>m.rect))
  assert.equal(verifyGroups(grid,groups),route.score)
  assert.deepEqual(groups.flat().map(String).sort(),route.moves.map(String).sort())
  tests++
  return groups.map(a=>a.length)
}
const g=readFileSync(new URL('../src/sample.txt',import.meta.url),'utf8').trim().split('\n').map(r=>[...r].map(Number))
const saved=JSON.parse(readFileSync(new URL('../src/sample-route.json',import.meta.url),'utf8'))
for(let d=1;d<=9;d++){
  g[1][8]=d
  assert.deepEqual(check(g,saved),[20,11,6,6,3,2,1,1,2,2,2,1,2,1,1,1,1])
}
assert.deepEqual(check([[1,4,6,9],[3,7,0,0]],{score:6,moves:[[0,1,0,2],[0,0,0,3],[1,0,1,1]]}),[2,1])
assert.deepEqual(check([[0,3,0],[1,0,9],[0,7,0]],{score:4,moves:[[0,1,2,1],[1,0,1,2]]}),[2])
assert.deepEqual(check([[9,9,9]],{score:0,moves:[]}),[])
assert.throws(()=>check([[5,5,5]],{score:4,moves:[[0,0,0,1],[0,1,0,2]]}),/不等于/)
assert.throws(()=>check([[5,5,5]],{score:2,moves:[[0,0,0,3]]}),/越界/)
assert.throws(()=>check([[5,5,5]],{score:3,moves:[[0,0,0,1]]}),/数量不符/)
for(let i=0;i<2000;i++){
  let grid=make(i%4+2,i%3+3,i%8+2)
  check(grid,solve(grid,100,i))
}
for(let i=0;i<20;i++){
  let grid=make(16,10)
  check(grid,solve(grid,45,i))
}
console.log(tests,'valid routes checked, plus invalid range, sum and total')
