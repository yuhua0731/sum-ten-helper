import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {replay} from './oracle.mjs'
const g=readFileSync(new URL('../src/sample.txt',import.meta.url),'utf8').trim().split('\n').map(r=>[...r].map(Number))
const {moves,score}=JSON.parse(readFileSync(new URL('../src/sample-route.json',import.meta.url),'utf8'))
for(let val=1;val<=9;val++){
  g[1][8]=val
  assert.equal(replay(g,moves),score)
}
console.log(moves.length,'moves',score,'tiles. R2C9 1..9 valid')
const weights=JSON.parse('['+readFileSync(new URL('../src/solve.cpp',import.meta.url),'utf8').split('weights[][10]={')[1].split('};')[0].replaceAll('{','[').replaceAll('}',']')+']')
let p=0
function parts(n,nums){
  if(n===0){p++;for(const w of weights)assert(nums.reduce((s,i)=>s+w[i-1],0)>=nums.length*w[9]);return}
  for(let i=nums.at(-1)||1;i<=Math.min(9,n);++i)parts(n-i,[...nums,i])
}
parts(10,[])
console.log(p,'groups ×',weights.length,'bounds passed')
