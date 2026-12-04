export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
export const db = x => 10 ** (x / 20)
export const compression = (level, threshold, ratio) => -Math.max(0, level - threshold) * (1 - 1 / ratio)
export function clip(x, ceiling, mode, asym, bias = 0.23 * ceiling) {
  const shape = v => mode === 1 ? clamp(v, -1, 1) : mode === 2 ? Math.tanh(2.6 * v) : Math.tanh(v)
  return ceiling * (shape((x + asym * bias) / ceiling) - shape(asym * bias / ceiling))
}
export function oscillator(phase, wave) {
  if (wave === 1) return 1 - 4 * Math.abs(phase - 0.5)
  if (wave === 2) return phase < 0.5 ? 1 : -1
  return Math.sin(phase * 2 * Math.PI)
}
class Ring {
  constructor(size) { this.data = new Float32Array(size); this.pos = 0 }
  put(x) { this.data[this.pos] = x; this.pos = (this.pos + 1) % this.data.length }
  read(samples) {
    const length = this.data.length
    const index = (this.pos + length - clamp(samples, 1, length - 2)) % length
    const floor = Math.floor(index)
    return this.data[floor] + (this.data[(floor + 1) % length] - this.data[floor]) * (index - floor)
  }
}
export class PedalDSP {
  constructor(type, rate, params) {
    this.type = type; this.rate = rate; this.target = {...params}; this.p = {...params}
    this.smooth = 1 - Math.exp(-1 / (0.018 * rate))
    this.bypass = 0; this.bypassTarget = 0; this.phase = 0; this.phase2 = 0
    this.low = 0; this.last = 0; this.hp = 0; this.previous = 0; this.env = 0; this.reduction = 0
    this.aux = 0; this.mod = 0; this.delayTime = 0; this.pitch = 0
    if (['chorus','delay','reverb'].includes(type)) this.ring = new Ring(Math.ceil(rate * 4))
    if (type === 'reverb') {
      this.lines = [0.0297, 0.0371, 0.0411, 0.0533].map(t => ({t, ring:new Ring(Math.ceil(rate * 0.23)), low:0}))
      this.diffusers = [0.0047, 0.0079].map(t => ({t, ring:new Ring(Math.ceil(rate * 0.03))}))
    }
    if (type === 'phaser') this.stages = new Float64Array(12)
    if (type === 'looper') {
      this.loop = new Float32Array(Math.ceil(rate * 30)); this.undo = new Float32Array(this.loop.length)
      this.length = 0; this.pos = 0; this.mode = 'stop'; this.undoAvailable = false
    }
  }
  command(cmd) {
    if (this.type !== 'looper') return
    if (cmd === 'record') { this.length = 0; this.pos = 0; this.mode = cmd; this.undoAvailable = false }
    if (this.mode === 'record' && cmd !== 'record') this.pos = 0
    if (cmd === 'overdub' && this.length) {
      this.undo.set(this.loop.subarray(0, this.length)); this.undoAvailable = true; this.mode = cmd
    }
    if (cmd === 'play' && this.length) this.mode = cmd
    if (cmd === 'stop') { this.mode = cmd; this.pos = 0 }
    if (cmd === 'undo' && this.undoAvailable) {
      [this.loop, this.undo] = [this.undo, this.loop]; this.undoAvailable = false; this.mode = 'play'
    }
    if (cmd === 'clear') { this.pos = 0; this.length = 0; this.mode = 'stop'; this.undoAvailable = false }
  }
  tick(x) {
    const p = this.p, sr = this.rate
    for (const k in p) p[k] += (this.target[k] - p[k]) * this.smooth
    this.bypass += (this.bypassTarget - this.bypass) * this.smooth
    let y = x
    switch (this.type) {
      case 'drive': {
        const shaped = clip(x * db(p.gain), p.threshold, this.target.shape, this.target.asym)
        this.hp = shaped - this.previous + 0.997 ** (48000 / sr) * this.hp
        this.previous = shaped
        this.low += (this.hp - this.low) * (1 - Math.exp(-2 * Math.PI * p.tone / sr))
        y = this.low * db(p.level); this.aux = shaped
        break
      }
      case 'compressor': {
        const magnitude = Math.abs(x)
        const time = magnitude > this.env ? p.attack : p.release * (1 + p.sustain / 50)
        this.env += (magnitude - this.env) * (1 - Math.exp(-1000 / (sr * time)))
        this.reduction = compression(20 * Math.log10(Math.max(1e-6, this.env)), p.threshold, p.ratio)
        this.aux = this.env
        y = x * db(this.reduction + p.makeup + 0.06 * p.sustain)
        break
      }
      case 'chorus': {
        this.phase = (this.phase + p.rate / sr) % 1
        const angle = this.phase * 2 * Math.PI
        const depth = Math.min(p.depth, p.base - 1)
        this.mod = Math.sin(angle)
        this.delayTime = p.base + depth * this.mod
        this.pitch = 1200 * Math.log2(Math.max(0.01, 1 - 2 * Math.PI * p.rate * depth / 1000 * Math.cos(angle)))
        this.aux = this.ring.read(sr * this.delayTime / 1000)
        this.ring.put(x)
        const mix = this.target.mode === 1 ? 1 : p.mix / 100
        y = x * (1 - mix) + this.aux * mix
        break
      }
      case 'delay': {
        this.phase = (this.phase + 0.7 / sr) % 1
        this.phase2 = (this.phase2 + 5.3 / sr) % 1
        const mode = this.target.mode
        const wobble = mode === 2 ? 4 * Math.sin(2 * Math.PI * this.phase2) :
          mode === 3 ? 9 * Math.sin(2 * Math.PI * this.phase) + 2 * Math.sin(2 * Math.PI * this.phase2) :
          mode === 4 ? 12 * Math.sin(2 * Math.PI * this.phase + 2 * Math.sin(2 * Math.PI * this.phase2 / 6)) : 0
        this.delayTime = p.time + wobble
        let tap = this.ring.read(sr * this.delayTime / 1000)
        if (mode === 5) {
          const grain = 0.045
          this.phase2 = (this.phase2 + (1 / grain - 5.3) / sr) % 1
          const a = this.phase2, b = (a + 0.5) % 1
          const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * a)
          tap = w * this.ring.read(sr * (p.time / 1000 + grain * (1 - a))) +
            (1 - w) * this.ring.read(sr * (p.time / 1000 + grain * (1 - b)))
        }
        this.low += (tap - this.low) * (1 - Math.exp(-2 * Math.PI * p.damping * (mode === 1 ? 0.48 : 1) / sr))
        this.aux = this.low
        this.ring.put(x + Math.tanh(this.low) * p.feedback / 100)
        y = x * (1 - p.mix / 100) + this.low * p.mix / 100
        break
      }
      case 'reverb': {
        const pre = p.pre < 0.5 ? x : this.ring.read(sr * p.pre / 1000)
        this.ring.put(x)
        const mode = this.target.mode
        const scale = (0.48 + p.size / 95) * [0.75, 1.35, 0.94, 0.6, 1.62][mode]
        let wet = 0
        for (let i = 0; i < this.lines.length; i++) {
          const l = this.lines[i]
          const seconds = l.t * scale * (mode === 3 && i % 2 ? 1.8 : 1)
          const tap = l.ring.read(sr * seconds)
          l.low += (tap - l.low) * (1 - Math.exp(-2 * Math.PI * p.damping / sr))
          l.ring.put(pre + l.low * Math.min(0.997, 10 ** (-3 * seconds / p.decay)))
          wet += tap * (i % 2 ? -0.25 : 0.25)
        }
        for (const diffuser of this.diffusers) {
          const delayed = diffuser.ring.read(sr * diffuser.t)
          const feed = wet + 0.62 * delayed
          diffuser.ring.put(feed)
          wet = delayed - 0.62 * feed
        }
        this.aux = wet
        y = x * (1 - p.mix / 100) + wet * p.mix / 100
        break
      }
      case 'tremolo':
        this.phase = (this.phase + p.rate / sr) % 1
        this.mod = oscillator(this.phase, this.target.wave)
        this.aux += (1 - p.depth / 200 * (1 + this.mod) - this.aux) * 0.08
        y = x * this.aux
        break
      case 'phaser': {
        this.phase = (this.phase + p.rate / sr) % 1
        this.mod = Math.sin(this.phase * 2 * Math.PI)
        const cutoff = 780 * 2 ** (this.mod * p.depth / 30)
        const t = Math.tan(Math.PI * Math.min(0.43 * sr, cutoff) / sr), a = (t - 1) / (t + 1)
        this.delayTime = cutoff
        let wet = x + p.feedback / 100 * this.last
        for (let i = 0; i < this.target.stages; i++) {
          const out = a * wet + this.stages[i]
          this.stages[i] = wet - a * out; wet = out
        }
        this.last = clamp(wet, -3, 3); this.aux = wet
        y = 0.55 * x + 0.45 * wet
        break
      }
      case 'filter': {
        const g = Math.tan(Math.PI * Math.min(p.cutoff, sr * 0.42) / sr)
        const k = 1 / p.q
        const band = (this.last + g * (x - this.low)) / (1 + g * (g + k))
        const low = this.low + g * band
        this.last = 2 * band - this.last; this.low = 2 * low - this.low
        const high = x - k * band - low
        y = [low, band, high][this.target.mode]; this.aux = band
        break
      }
      case 'looper':
        if (this.bypassTarget === 1) break
        if (this.mode === 'record') {
          this.loop[this.length++] = x
          if (this.length === this.loop.length) { this.mode = 'play'; this.pos = 0 }
        } else if (this.mode !== 'stop' && this.length) {
          this.aux = this.loop[this.pos]
          if (this.mode === 'overdub') this.loop[this.pos] = clamp(this.aux + x, -2, 2)
          y = x + this.aux
          this.pos = (this.pos + 1) % this.length
        } else this.aux = 0
        break
    }
    return y + (x - y) * this.bypass
  }
}
