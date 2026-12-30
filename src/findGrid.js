// Fit the largest regular lattice of similarly sized tiles or digits.
function findGrid({width, height, data}) {
  const scale = Math.max(1, Math.min(width, height) / 760, Math.max(width, height) / 1550)
  const W = Math.floor(width / scale), H = Math.floor(height / scale)
  const n = W * H, short = Math.min(W, H)
  const gray = new Uint8Array(n), mask = new Uint8Array(n), queue = new Int32Array(n)
  for (let y = 0, i = 0; y < H; y++) {
    const start = Math.floor((y + .5) * scale) * width
    for (let x = 0; x < W; x++, i++) {
      const p = 4 * (start + Math.floor((x + .5) * scale))
      gray[i] = (data[p] * 3 + data[p + 1] * 6 + data[p + 2]) / 10
    }
  }

  // Cluster centers into rows/columns and fit the most supported arithmetic progression.
  function axis(points, key, size) {
    const a = points.map(p => p[key]).sort((a, b) => a - b)
    const lines = []
    let peak = 0
    for (let i = 0; i < a.length;) {
      let end = i + 1
      while (end < a.length && a[end] - a[i] < size * .28 + 1) end++
      lines.push({pos: a[(i + end) >> 1], count: end - i})
      peak = Math.max(peak, end - i)
      i = end
    }
    const centers = lines.filter(l => l.count >= Math.max(2, peak * .25))
    let best = null, score = 0
    for (let i = 0; i < centers.length; i++) {
      const first = centers[i].pos
      for (let j = i + 1; j < centers.length; j++) {
        const step = centers[j].pos - first
        if (step > 5 * size) break
        if (step < .75 * size) continue
        let count = 2, support = centers[i].count + centers[j].count, pitch = step
        for (let k = j + 1; k < centers.length; k++) {
          const delta = centers[k].pos - first
          if (delta < (count - .18) * pitch) continue
          if (delta > (count + .18) * pitch) break
          pitch = delta / count++
          support += centers[k].count
        }
        if (count >= 3 && support > score) {
          best = {first, pitch, count}
          score = support
        }
      }
    }
    return best
  }

  let best = null, bestScore = 0
  function evaluate(points, size) {
    if (points.length < 9 || points.length > 2500) return
    const x = axis(points, 0, size), y = axis(points, 1, size)
    if (!x || !y || x.pitch / y.pitch < .6 || x.pitch / y.pitch > 1.65) return
    const rows = y.count, cols = x.count
    const cells = new Set()
    let error = 0, inside = 0
    for (const [u, v] of points) {
      const a = (u - x.first) / x.pitch, b = (v - y.first) / y.pitch
      const c = Math.round(a), r = Math.round(b)
      const e = Math.max(Math.abs(c - a), Math.abs(r - b))
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue
      inside++
      if (e > .13) continue
      const cell = r * cols + c
      if (!cells.has(cell)) { cells.add(cell); error += e }
    }
    // Repeated lines of text can align every second or third glyph by chance.
    if (cells.size < .65 * Math.max(rows * cols, inside)) return
    const score = (cells.size - 2 * error) * (1 + .1 * size / y.pitch)
    if (score <= bestScore) return
    const left = Math.max(0, (x.first - x.pitch / 2) * scale)
    const top = Math.max(0, (y.first - y.pitch / 2) * scale)
    const right = Math.min(width, (x.first + (cols - .5) * x.pitch) * scale)
    const bottom = Math.min(height, (y.first + (rows - .5) * y.pitch) * scale)
    bestScore = score
    best = {x:left, y:top, w:right-left, h:bottom-top, rows, cols}
  }

  // Flat interiors separate tiles of varying colors. Dark and light masks recover
  // digits where adjacent tiles blend together or the screenshot is compressed.
  const minHeight = Math.max(5, short * .011)
  for (let pass = 0; pass < 3; pass++) {
    for (let i = W + 1; i < n - W - 1; i++) {
      const v = gray[i]
      mask[i] = pass === 0 ? Math.abs(v - gray[i-1]) < 26 && Math.abs(v - gray[i-W]) < 26 :
        pass === 1 ? v < 125 : v > 180
    }
    for (let i = 0; i < n; i += W) mask[i] = mask[i+W-1] = 0
    const buckets = new Map()
    for (let i = W + 1; i < n - W; i++) {
      if (!mask[i]) continue
      let left = i % W, right = left, count = 1
      queue[0] = i
      mask[i] = 0
      let last = i
      for (let k = 0; k < count; k++) {
        const p = queue[k], x = p % W
        left = Math.min(left, x)
        right = Math.max(right, x)
        last = Math.max(last, p)
        if (mask[p-1]) { mask[p-1] = 0; queue[count++] = p-1 }
        if (mask[p+1]) { mask[p+1] = 0; queue[count++] = p+1 }
        if (mask[p-W]) { mask[p-W] = 0; queue[count++] = p-W }
        if (mask[p+W]) { mask[p+W] = 0; queue[count++] = p+W }
      }
      const top = Math.floor(i / W), h = Math.floor(last / W) - top + 1, w = right - left + 1
      if (h < minHeight || h > short * .4 || w < h * .12 || w > h * 1.65 || count < w*h*.06) continue
      const bin = Math.floor(Math.log(h) / Math.log(1.25))
      for (let b = bin - 1; b <= bin; b++) {
        if (!buckets.has(b)) buckets.set(b, [])
        buckets.get(b).push([left + w / 2, top + h / 2])
      }
    }
    for (const [b, points] of buckets) evaluate(points, 1.25 ** (b + 1))
  }
  return best
}
