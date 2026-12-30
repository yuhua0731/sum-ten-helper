// On very small light tiles the antialiasing carries much of the digit shape.
// Locate dark ink first, then classify a tight grayscale patch.
function smallGlyph(img,x0,y0,W,H){
  const {data,width}=img
  const tone=(x,y)=>{
    const i=(y*width+x)*4,r=data[i],g=data[i+1],b=data[i+2]
    return Math.max(r,g,b)-Math.min(r,g,b)<55?(r+g+b)/3:232
  }
  let sx=0,sy=0,n=0,pale=0
  for(let i=Math.round(H*.08);i<H*.92;i++)for(let j=Math.round(W*.08);j<W*.92;j++){
    const x=x0+j,y=y0+i,v=tone(x,y)
    if(v<155 && ((j+.5-W/2)/(.20*W))**2+((i+.5-H/2)/(.27*H))**2<1){sx+=x;sy+=y;n++}
    if(v>195 && img.data[(y*width+x)*4+2]>181 && img.data[(y*width+x)*4+1]>181 && img.data[(y*width+x)*4]>181)pale++
  }
  if(!n || n>W*H*.19 || pale<W*H*.12)return
  const cx=Math.round(sx/n),cy=Math.round(sy/n),dx=Math.floor(.2*W),dy=Math.floor(.24*H)
  const votes=Array(9).fill(0)
  let weight=0
  for (const threshold of [165,153,175]){
    let l=img.width,t=img.height,r=0,b=0
    for(let j=-dy;j<=dy;j++)for(let i=-dx;i<=dx;i++){
      const x=cx+i,y=cy+j
      if((Math.abs(i)===dx && Math.abs(j)===dy) || x<0 || y<0 || x>=width || y>=img.height || tone(x,y)>=threshold)continue
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
    }
    if(b-t<3 || r-l<1 || b-t>H*.43 || r-l>W*.37)continue
    const ink=[]
    for(let y=t;y<=b;y++)for(let x=l;x<=r;x++)ink.push(Math.max(0,Math.min(1,(232-tone(x,y))/165)))
    const v=classifyDigit(ink,r-l+1,b-t+1,true)
    const k=threshold===165?3:1
    for(let i=0;i<9;i++)votes[i]+=v[i]*k
    weight+=k
  }
  if(!weight)return
  const max=Math.max(...votes)
  return {value:votes.indexOf(max)+1,uncertain:max/weight<.79}
}
// Read a single centered glyph. Compare multiple thresholds and both polarities,
// keeping connected components separate from the tile rim and nearby ornaments.
function readSquare(img, x0, y0, x1, y1) {
  const W=x1-x0, H=y1-y0, length=W*H
  const small=smallGlyph(img,x0,y0,W,H);if(small)return small
  const light=new Uint8Array(length), seen=new Uint8Array(length), queue=new Int32Array(length)
  const hist=new Int32Array(256)
  let count=0
  for(let y=0,i=0;y<H;++y) for(let x=0;x<W;++x,++i) {
    const p=((y+y0)*img.width+x+x0)*4
    light[i]=(img.data[p]*3+img.data[p+1]*6+img.data[p+2])/10
    if(Math.abs(x+.5-W/2)<W*.32 && Math.abs(y+.5-H/2)<H*.34){hist[light[i]]++; count++}
  }
  let low=0, high=255, q=Math.ceil(.036*count)
  while(q>hist[low])q-=hist[low++]
  q=Math.ceil(.036*count)
  while(q>hist[high])q-=hist[high--]
  if(high-low<22)return {value:0,uncertain:true}
  const votes=new Float32Array(9)
  let strength=0, sum=0
  for(const level of [.5,.32,.68]){
    const threshold=low+(high-low)*level
    seen.fill(0)
    let chosen=null, maxScore=-1
    for(let k=0;k<length;k++){
      if(seen[k])continue
      const dark=light[k]<threshold
      let left=k%W, right=left, top=Math.floor(k/W), last=k, n=1
      queue[0]=k; seen[k]=1
      function add(p) {
        if(!seen[p] && (light[p]<threshold)===dark) {queue[n++]=p; seen[p]=1}
      }
      for(let j=0;j<n;j++){
        const p=queue[j], x=p%W
        left=Math.min(left,x);right=Math.max(right,x);last=Math.max(last,p)
        if(x)add(p-1)
        if(x<W-1)add(p+1)
        if(p>=W)add(p-W)
        if(p<length-W)add(p+W)
      }
      const bottom=Math.floor(last/W), w=right-left+1, h=bottom-top+1
      if(h<.21*H || h>H*.87 || w>W*.8 || w/h<.10 || w/h>1.21)continue
      const dx=Math.abs((left+right+1)/W-1)/2, dy=Math.abs((top+bottom+1)/H-1)/2
      const fill=n/(w*h)
      if(dx>.23 || dy>.23 || (fill>.91 && w/h>.39) || fill<.13)continue
      const score=1-1.7*(dx+dy)-.65*Math.abs(h/H-.47)
      if(score<=maxScore)continue
      const pixels=new Uint8Array(w*h)
      for(let a=0;a<n;a++){
        const p=queue[a]; pixels[(Math.floor(p/W)-top)*w+p%W-left]=1
      }
      chosen=classifyDigit(pixels,w,h)
      maxScore=score
    }
    if(chosen){
      const weight=Math.max(.1,maxScore)*(level===.5?1.4:1)
      for(let i=0;i<9;++i)votes[i]+=weight*chosen[i]
      strength=Math.max(strength,maxScore);sum+=weight
    }
  }
  if(!sum)return {value:null,uncertain:true}
  const best=Math.max(...votes)
  return {value:votes.indexOf(best)+1,uncertain:best/sum<.95 || strength<.61 || high-low<43}
}
function readGrid(img,box) {
  const {x,y,w,h,rows,cols}=box
  return Array.from({length:rows*cols},(_,n)=>{
    const l=n%cols, t=Math.floor(n/cols)
    return readSquare(img,Math.round(x+l*w/cols),Math.round(y+t*h/rows),
      Math.round(x+(l+1)*w/cols),Math.round(y+(t+1)*h/rows))
  })
}
