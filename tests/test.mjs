import {replay,brute} from './oracle.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
let result,cb
let e=(await WebAssembly.instantiate(fs.readFileSync(new URL('../src/solve.wasm',import.meta.url)),{env:{progress(...v){return cb(...v)}}})).instance.exports
export function solve(g,ms=10000,rand=0,debug=0){
 let tic=performance.now(),last=-1, rows=g.length,cols=g[0].length
 result=undefined
 cb=(score,limit,n,nodes,phase)=>{
  let t=performance.now()-tic, m=new Uint8Array(e.memory.buffer,e.route(),n*4)
  let moves=Array.from({length:n},(_,i)=>{
    let [a,b,c,d]=m.subarray(i*4,4*i+4);return rows<=cols?[a,b,c,d]:[b,a,d,c]
  })
  if(score!==last || phase===2){
  assert.equal(replay(g,moves),score)
  if(debug>1)console.log('  ',score,'/',limit,t.toFixed(1),nodes,phase)
  last=score}
  assert.ok(score<=limit)
  result={score,limit,n,nodes,phase,moves,ms:t}
  return t>ms?1:t>ms*.8?2:0
 }
 new Uint8Array(e.memory.buffer,e.data(),rows*cols).set(g.flat())
 let status=e.run(rows,cols,rand)
 assert.notEqual(status,-1)
 if(debug)console.log(rows,cols,'score',result.score,'/',result.limit,'expanded',result.nodes,'ms',result.ms.toFixed(2),status?'optimal':'best')
 return result
}
let s=5117
function rnd(){s^=s<<13;s^=s>>>17;s^=s<<5;return s>>>0}
export const make=(h,w,m=9)=>Array.from({length:h},()=>Array.from({length:w},()=>1+rnd()%m))
if(process.argv[2]==='test'){
 let i=0
 for(let g of [[[1,2,7],[9,8,3]],[[2,0,8]],[[0,0,0]],[[9,9]],[[1,1,1,1,1,1,1,1,1,1]],[[1,2,3],[4,0,0]],[[1,1,0],[1,7,0],[0,0,0]]]){
   let a=brute(g),r=solve(g,2000,0,1);assert.equal(a,r.score);i++
 }
 for(let j=0;j<3000;j++){
  let g=make(2+rnd()%3,2+rnd()%4,2+rnd()%8).map(row=>row.map(v=>rnd()%8===0?0:v))
  let a=brute(g),r=solve(g,2000)
  assert.equal(a,r.score,JSON.stringify({g,a,r}))
  assert.equal(r.phase,2)
  i++
 }
 console.log(i,'passed')
}
if(process.argv[2]==='bench'){
 for(let [h,w] of [[6,6],[6,8],[8,8],[9,10],[10,16],[10,16],[10,16],[14,10],[16,10],[10,10],[18,10],[8,12],[6,9],[10,16]]){
 let grid=make(h,w);let r=solve(grid,Number(process.argv[3]),0,Number(process.argv[4])||1)
 }
}
