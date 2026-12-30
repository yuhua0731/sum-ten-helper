const $=id=>document.getElementById(id)
const sample=[] /* SAMPLE */
const saved={} /* SAVED */
let screen='home', box, sourceImage, pixels, cells=[], values=[], result, cursor=0, worker, importing=0, errorTimer
const screens=['home','editor','cropper','solution']
const typeOK=f=>['image/png','image/jpeg','image/webp'].includes(f.type)
const imgSize=()=>({w:sourceImage.width,h:sourceImage.height})
function error(message){
  clearTimeout(errorTimer)
  $('error').textContent=message
  $('error').hidden=!message
  if(message)errorTimer=setTimeout(()=>error(''),6000)
}
function halt(){
  if(worker)worker.terminate()
  worker=null
}
function show(id){
  screen=id
  error('')
  for(const s of screens)$(s).hidden=s!==id
  $('restart').hidden=id==='home'
  resize()
  window.scrollTo(0,0)
}
function resize(){
  if(!box || !['editor','solution'].includes(screen))return
  const {rows:r,cols:c}=box
  const area=screen==='editor'?$('compare'):$('map')
  area.style.setProperty('--c',c);area.style.setProperty('--r',r)
  const avail=window.innerHeight, vw=window.innerWidth
  let side
  if(screen==='editor'){
    const gap=parseFloat(getComputedStyle(area).columnGap)
    const share=sourceImage&&vw>560?(area.clientWidth-gap)/2:area.clientWidth
    side=Math.min(share/c,Math.max(320,avail-302)/r,52)
    if(vw<=560)side=Math.min(share/c,Math.max(280,avail-343)/r,42)
  }else{
    const parent=area.parentElement
    side=Math.min((parent.clientWidth-25)/c,Math.max(260,avail-(vw<=740?414:207))/r,66)
  }
  area.style.setProperty('--s',Math.floor(side*10)/10+'px')
}
window.addEventListener('resize',resize)
if(!/mac|ipad|iphone/i.test(navigator.platform))$('mod').textContent='Ctrl'
$('choose').onclick=$('restart').onclick=()=>$('file').click()
$('file').onchange=e=>{
  if(e.target.files[0])importFile(e.target.files[0])
  e.target.value=''
}
document.addEventListener('paste',e=>{
  const f=e.clipboardData?.files[0]
  if(f){e.preventDefault();importFile(f)}
})
document.addEventListener('dragover',e=>{
  if(e.dataTransfer.types.includes('Files')){e.preventDefault();$('drop').hidden=false}
})
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true})
document.addEventListener('drop',e=>{
  e.preventDefault();$('drop').hidden=true
  if(e.dataTransfer.files[0])importFile(e.dataTransfer.files[0])
})
$('example').onclick=()=>{
  importing++;halt()
  sourceImage=pixels=null
  box={rows:sample.length,cols:sample[0].length}
  cells=sample.flat().map((value,i)=>({value,uncertain:i===18}))
  editor()
}
async function importFile(f){
  if(!typeOK(f))return error('请导入 PNG、JPEG 或 WebP 截图。')
  const id=++importing
  const url=URL.createObjectURL(f)
  const img=new Image()
  try{
    img.src=url;await img.decode()
    if(id!==importing)return
    const canvas=document.createElement('canvas')
    canvas.width=img.naturalWidth;canvas.height=img.naturalHeight
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0)
    const data=ctx.getImageData(0,0,canvas.width,canvas.height)
    const guessed=findGrid(data)
    halt()
    sourceImage=canvas;pixels=data;box=null;cells=[]
    if(guessed && validSize(guessed))readBoard(guessed)
    else crop()
  }catch(e){error('无法读取这张图片。请检查图片是否完整。');console.error(e)}
  finally{URL.revokeObjectURL(url)}
}
function validSize(b){
  return [b.rows,b.cols].every(n=>Number.isInteger(n)&&n>0&&n<=24) && b.w/b.cols>=8 && b.h/b.rows>=8
}
function readBoard(b){
  cells=readGrid(pixels,b)
  box=b
  editor()
}
let region,drag
const canvas=$('adjust')
function crop(){
  const {w,h}=imgSize()
  region=box?{x:box.x,y:box.y,w:box.w,h:box.h}:{x:0,y:0,w,h}
  $('rows').value=box?.rows??''
  $('cols').value=box?.cols??''
  $('cropMsg').textContent=box?'重新识别会替换本次校对结果。':'没有定位到完整棋盘，请手动框选并填写行列数。'
  const scale=Math.min(1100/w,1600/h)
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale)
  show('cropper')
  paint()
}
function paint(){
  const ctx=canvas.getContext('2d')
  const {x,y,w,h}=region,{w:W,h:H}=imgSize()
  const px=W/Math.max(1,canvas.clientWidth)
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
  ctx.drawImage(sourceImage,0,0)
  ctx.fillStyle='#0d201f90'
  ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(x,y,w,h);ctx.fill('evenodd')
  ctx.strokeStyle='#00ffcb';ctx.lineWidth=px*2;ctx.strokeRect(x,y,w,h)
  const rows=$('rows').valueAsNumber,cols=$('cols').valueAsNumber
  if(rows<=24 && cols<=24){
    ctx.lineWidth=px;ctx.strokeStyle='#006456ba';ctx.beginPath()
    for(let i=1;i<rows;i++){ctx.moveTo(x,y+i*h/rows);ctx.lineTo(x+w,y+i*h/rows)}
    for(let j=1;j<cols;j++){ctx.moveTo(x+j*w/cols,y);ctx.lineTo(x+j*w/cols,y+h)}
    ctx.stroke()
  }
  for(const i of [x,x+w])for(const j of [y,y+h]){
    ctx.fillStyle='white';ctx.beginPath();ctx.arc(i,j,6*px,0,Math.PI*2);ctx.fill()
    ctx.lineWidth=px*2;ctx.strokeStyle='#007568';ctx.stroke()
  }
}
function point(e){
  const r=canvas.getBoundingClientRect(),{w,h}=imgSize()
  return [Math.max(0,Math.min(w,w*(e.clientX-r.left)/r.width)),Math.max(0,Math.min(h,h*(e.clientY-r.top)/r.height))]
}
canvas.onpointerdown=e=>{
  const [a,b]=point(e),{x,y,w,h}=region
  const radius=sourceImage.width*21/canvas.clientWidth
  drag=[a,b]
  for(const i of [x,x+w])for(const j of [y,y+h])if(Math.hypot(a-i,b-j)<radius)drag=[2*x+w-i,2*y+h-j]
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  if(!drag)return
  const [a,b]=point(e),[x,y]=drag
  region={x:Math.min(a,x),y:Math.min(b,y),w:Math.abs(x-a),h:Math.abs(y-b)}
  paint()
}
canvas.onpointerup=canvas.onpointercancel=()=>{drag=null}
$('rows').oninput=$('cols').oninput=paint
$('recrop').onclick=crop
$('cancelCrop').onclick=()=>show(box?'editor':'home')
$('read').onclick=()=>{
  const b={...region,rows:$('rows').valueAsNumber,cols:$('cols').valueAsNumber}
  for(const [id,label] of [['rows','行数'],['cols','列数']]){
    if(!Number.isInteger(b[id]) || b[id]<1 || b[id]>24){
      $(id).focus()
      return error(label+'“'+($(id).value||'空')+'”无效，请填 1 到 24 的整数。')
    }
  }
  if(!validSize(b))return error('框选范围太小，每格宽高至少需要 8 像素。')
  readBoard(b)
}
function markCell(i){
  const e=$('focusCell')
  e.hidden=false
  e.style.left=(i%box.cols)*100/box.cols+'%'
  e.style.top=Math.floor(i/box.cols)*100/box.rows+'%'
}
function markInput(a,q){
  a.className=q.value===0?'empty':q.uncertain||q.value===null?'mark':''
}
function warning(){
  const n=cells.filter(q=>q.value!==0&&(q.uncertain||q.value===null)).length
  $('warn').textContent=!sourceImage && cells[18].uncertain?'原图第 2 行第 9 列有遮挡，暂按 7。':n?'请核对橙色的 '+n+' 格。':''
}
function editor(){
  const {rows,cols}=box
  $('size').textContent=rows+' 行 × '+cols+' 列'
  $('compare').classList.remove('see')
  $('source').hidden=$('recrop').hidden=$('togglePhoto').hidden=!sourceImage
  $('togglePhoto').textContent='查看原图'
  $('editLabel').textContent=sourceImage?'识别结果':'示例盘面'
  $('focusCell').hidden=true
  if(sourceImage){
    const {x,y,w,h}=box,canvas=$('original')
    canvas.width=Math.round(w);canvas.height=Math.round(h)
    canvas.getContext('2d').drawImage(sourceImage,x,y,w,h,0,0,canvas.width,canvas.height)
  }
  const inputs=$('inputs')
  inputs.replaceChildren()
  cells.forEach((q,i)=>{
    const a=document.createElement('input')
    a.type='text';a.inputMode='numeric';a.autocomplete='off'
    a.placeholder='?';a.value=q.value===null?'':String(q.value)
    a.setAttribute('aria-label','第'+(Math.floor(i/cols)+1)+'行第'+(i%cols+1)+'列')
    markInput(a,q)
    a.onfocus=()=>{markCell(i);a.select()}
    a.onclick=()=>a.select()
    a.onblur=()=>{$('focusCell').hidden=true}
    a.onkeydown=e=>{
      const move={ArrowLeft:-1,ArrowRight:1,ArrowDown:cols,ArrowUp:-cols}[e.key]
      if(move){e.preventDefault();inputs.children[i+move]?.focus()}
    }
    a.oninput=()=>{
      if(!/^[0-9]$/.test(a.value)){
        if(a.value!=='')error(a.getAttribute('aria-label')+'的“'+a.value+'”无效，只能输入 0 到 9 的单个数字。')
        q.value=null;q.uncertain=true;a.select()
      }else{
        q.value=Number(a.value);q.uncertain=false;a.select();error('')
      }
      markInput(a,q);warning()
    }
    inputs.append(a)
  })
  warning()
  show('editor')
}
$('togglePhoto').onclick=()=>{
  $('togglePhoto').textContent=$('compare').classList.toggle('see')?'返回数字':'查看原图'
}
// Only previously removed digits inside a rectangle can block it.
// Its earliest round follows the last such removal. Blank intersections are free.
function groupMoves(values,box,route){
  const cleared=new Uint16Array(values.length),groups=[]
  let total=0
  for(const [index,rect] of route.moves.entries()){
    const [a,b,c,d]=rect
    if(!rect.every(Number.isInteger)||a<0||b<0||c>=box.rows||d>=box.cols||a>c||b>d)
      throw new Error('路线包含越界的矩形。')
    const indices=[]
    let layer=0,sum=0
    for(let i=a;i<=c;i++)for(let j=b;j<=d;j++){
      const k=i*box.cols+j
      layer=Math.max(layer,cleared[k])
      if(values[k]&&!cleared[k]){indices.push(k);sum+=values[k]}
    }
    if(sum!==10)throw new Error('第 '+(index+1)+' 步数字和不等于 10。')
    for(const k of indices)cleared[k]=layer+1
    if(!groups[layer])groups[layer]=[]
    groups[layer].push({rect,indices})
    total+=indices.length
  }
  if(total!==route.score)throw new Error('路线回放与预计消除数量不符。')
  return groups
}
function framesFor(route){
  const groups=groupMoves(values,box,route),frames=[],starts=[]
  let state=values.slice(),total=0
  for(const [group,moves] of groups.entries()){
    starts.push(frames.length)
    moves.sort((a,b)=>a.rect[0]-b.rect[0]||a.rect[1]-b.rect[1])
    for(const {rect,indices} of moves){
      frames.push({group,state,rect,numbers:indices.map(i=>state[i]),total})
      state=state.slice()
      for(const i of indices)state[i]=0
      total+=indices.length
    }
  }
  starts.push(frames.length)
  frames.push({state,total,group:groups.length})
  return {frames,starts}
}
function makeMap(){
  for(const [id,n] of [['board',values.length],['axisX',box.cols],['axisY',box.rows]]){
    const parent=$(id)
    parent.replaceChildren()
    for(let i=0;i<n;i++){
      const a=document.createElement('span')
      if(id!=='board')a.textContent=i+1
      parent.append(a)
    }
  }
  draw({state:values})
}
// Space repeated colors apart so neighboring and crossing boxes stay distinct.
const palette=['#007568','#375bbe','#a34478','#ac550a','#714aae','#177088']
function boxColor([y,x,b,r],placed){
  const distance=palette.map(()=>Infinity)
  for(const {rect:[i,j,k,l],color} of placed){
    distance[color]=Math.min(distance[color],Math.max(0,y-k,i-b,x-l,j-r))
  }
  return distance.indexOf(Math.max(...distance))
}
function draw({state},moves=[]){
  const {cols,rows}=box
  const list=$('board').children,layer=$('selection'),placed=[]
  layer.replaceChildren()
  state.forEach((v,k)=>{
    list[k].textContent=v||''
    list[k].className=v?'':'blank'
  })
  for(const {rect,numbers} of moves){
    const [a,b,c,d]=rect
    const color=boxColor(rect,placed)
    placed.push({rect,color})
    const frame=document.createElement('div')
    frame.className=moves.length>1?'outline':'outline single'
    if(numbers.length===(c-a+1)*(d-b+1))frame.classList.add('solid')
    frame.style.setProperty('--mark',palette[color])
    frame.style.left=b/cols*100+'%';frame.style.top=a/rows*100+'%'
    frame.style.width=(d-b+1)/cols*100+'%';frame.style.height=(c-a+1)/rows*100+'%'
    layer.append(frame)
    for(let i=a;i<=c;i++)for(let j=b;j<=d;j++){
      const k=i*cols+j
      if(!state[k])continue
      list[k].className='hit'
      list[k].style.setProperty('--mark',palette[color])
    }
  }
}
let total,frames,starts,grouped=true
// Edits outside a route's rectangles leave every step valid. Preserve that
// feasible score when comparing new routes, but only reuse proofs verbatim.
let previous={grid:sample.flat(),cols:sample[0].length,route:saved}
function reusable(){
  if(previous.cols!==box.cols || values.length!==previous.grid.length)return false
  for(const [y,x,b,r] of previous.route.moves){
    for(let i=y;i<=b;i++)for(let j=x;j<=r;j++){
      const k=i*box.cols+j
      if(values[k]!==previous.grid[k])return false
    }
  }
  return true
}
function jump(step){
  cursor=Math.max(0,Math.min(step,frames.length-1))
  const f=frames[cursor],unit=grouped?'组':'步'
  const index=grouped?f.group:cursor,count=(grouped?starts:frames).length-1
  const end=grouped?starts[f.group+1]:cursor+1
  const moves=f.rect?frames.slice(cursor,end):[]
  draw(f,moves)
  $('step').textContent=f.rect?'第 '+(index+1)+' / '+count+' '+unit:count?'路线完成':'无可消区域'
  $('left').textContent='已消 '+f.total+' 枚'
  $('prev').disabled=cursor===0
  $('prev').textContent='上一'+unit
  $('go').textContent=!f.rect?'从头回看':index===count-1?'完成这'+unit:'下一'+unit+' →'
  $('mode').textContent=grouped?'逐步查看':'分组查看'
  $('position').max=count
  $('position').value=index
  $('position').setAttribute('aria-label','跳转到第几'+unit)
  $('equation').classList.toggle('hint',moves.length>1)
  if(moves.length>1){
    $('coords').textContent='本组 '+moves.length+' 个框 · 可消 '+(frames[end].total-f.total)+' 枚'
    $('equation').textContent='每个框单独划，顺序不限'
  }else if(f.rect){
    const [a,b,c,d]=f.rect.map(i=>i+1)
    $('coords').textContent=a+' 行 '+b+' 列  →  '+c+' 行 '+d+' 列'
    $('equation').textContent=f.numbers.join(' + ')+' = 10'
  }else{
    $('coords').textContent=f.total===total?'棋盘已清空':'棋盘剩余 '+(total-f.total)+' 枚'
    $('equation').textContent=''
  }
  $('longer').hidden=result.proven
  $('longer').style.visibility=cursor===0?'visible':'hidden'
}
function advance(delta){
  if(!grouped)return jump(cursor+delta)
  const group=frames[cursor].group
  if(delta<0 && cursor>starts[group])return jump(starts[group])
  jump(starts[group+delta]??cursor)
}
function metric(){
  $('score').textContent=result?result.score:'–'
  $('all').textContent=' / '+total+' 枚'
  $('meta').textContent=result?'共 '+result.moves.length+' 步 · 结束时剩 '+(total-result.score)+' 枚':'正在分析盘面…'
}
function follow(){
  halt()
  try{({frames,starts}=framesFor(result))}catch(e){show('editor');error(e.message);return}
  $('running').hidden=true
  $('following').hidden=false
  $('badge').textContent=result.proven?'已证最优':'当前最好 · 未证最优'
  $('badge').className=result.proven?'':'partial'
  $('mode').hidden=starts.length===frames.length
  $('position').hidden=$('keys').hidden=$('go').hidden=$('prev').hidden=!result.moves.length
  previous={grid:values,cols:box.cols,route:result}
  metric();jump(0)
}
function search(deep){
  halt()
  $('badge').className=''
  $('mode').hidden=true
  $('badge').textContent=deep?'深入搜索中':'全盘规划中'
  $('running').hidden=false
  $('following').hidden=true
  $('stop').disabled=!result
  $('progress').textContent=deep?'将持续搜索，直到证明最优或你选择当前路线。':'优先寻找能消除更多棋子的路线。'
  draw({state:values});metric()
  const fail=msg=>{halt();if(result)follow();else show('editor');error('求解失败。'+msg)}
  const url=URL.createObjectURL(new Blob([$('engine').textContent],{type:'text/javascript'}))
  try{
    const job=worker=new Worker(url)
    job.onerror=e=>{if(worker===job)fail(e.message||'请检查浏览器是否支持 Web Worker。')}
    job.onmessage=e=>{
      if(job!==worker)return
      const r=e.data
      if(r.error)return fail(r.error)
      if(!result||r.score>result.score||r.proven)result=r
      if(r.done){follow();return}
      $('stop').disabled=false;metric()
      $('progress').textContent='已搜索 '+(r.ms/1000).toFixed(1)+' 秒，理论上限 '+r.bound+' 枚。'+
        (deep?'大盘证明最优可能耗时很长，可随时采用当前路线。':'首轮搜索用时约 3 秒。')
    }
    job.postMessage({rows:box.rows,cols:box.cols,grid:values,deep})
  }catch(e){fail(e.message)}
  finally{URL.revokeObjectURL(url)}
}
$('plan').onclick=()=>{
  const bad=cells.findIndex(q=>!Number.isInteger(q.value)||q.value<0||q.value>9)
  if(bad!==-1){
    if($('compare').classList.contains('see'))$('togglePhoto').click()
    const a=$('inputs').children[bad]
    a.focus()
    return error('请在'+a.getAttribute('aria-label')+'填写 0 到 9 的单个数字。')
  }
  values=cells.map(q=>q.value)
  total=values.filter(Boolean).length
  if(!total)return error('棋盘上没有棋子，请核对数字或重新框选。')
  result=null;cursor=0
  show('solution');makeMap()
  if(reusable()){
    const same=values.every((v,i)=>previous.grid[i]===v)
    result={...previous.route,proven:same&&previous.route.proven}
    if(same)return follow()
  }
  search(false)
}
$('stop').onclick=follow
$('longer').onclick=()=>search(true)
$('edit').onclick=()=>{halt();show('editor')}
$('mode').onclick=()=>{grouped=!grouped;jump(cursor)}
$('prev').onclick=()=>advance(-1)
$('go').onclick=()=>cursor===frames.length-1?jump(0):advance(1)
$('position').oninput=e=>jump(grouped?starts[e.target.valueAsNumber]:e.target.valueAsNumber)
document.addEventListener('keydown',e=>{
  if(screen!=='solution'||worker||!frames?.length||e.ctrlKey||e.altKey||e.metaKey)return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'||e.key===' '){
    e.preventDefault()
    if(!e.repeat)advance(e.key==='ArrowLeft'?-1:1)
  }
})
