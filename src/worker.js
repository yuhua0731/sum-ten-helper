onmessage=async({data:{rows,cols,grid,deep}})=>{
  try{
    let api,last=-1,then=-Infinity
    const count=grid.filter(Boolean).length
    const phaseMs=count<=48?12:count<85?95:deep?9500:1950
    const bytes=Uint8Array.from(atob('WASM_BINARY'),c=>c.charCodeAt(0))
    const start=performance.now()
    function progress(score,bound,n,nodes,stage){
      const ms=performance.now()-start
      const timeout=!deep && ms>=3000
      if(score!==last || stage===2 || timeout || ms-then>=250){
        const moves=[]
        const a=new Uint8Array(api.memory.buffer,api.route(),n*4)
        for(let i=0;i<a.length;i+=4){
          const y=a[i],x=a[i+1],b=a[i+2],r=a[i+3]
          moves.push(rows<=cols?[y,x,b,r]:[x,y,r,b])
        }
        postMessage({score,bound,moves,nodes,ms,proven:stage===2,done:stage===2||timeout})
        then=ms;last=score
      }
      if(timeout)return 1
      return stage===0 && ms>=phaseMs?2:0
    }
    api=(await WebAssembly.instantiate(bytes,{env:{progress}})).instance.exports
    new Uint8Array(api.memory.buffer,api.data(),grid.length).set(grid)
    if(api.run(rows,cols,deep?Math.floor(Math.random()*0x7fffffff):0)<0)throw new Error('棋盘参数超出范围。')
  } catch(e){postMessage({error:e.message})}
}
