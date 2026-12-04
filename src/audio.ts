import type {Pedal} from './content'
export const sources = [
 ['sine','Pure sine wave'],['saw','Sawtooth wave'],['note','Clean guitar note'],['chord','Clean guitar chord'],
 ['arpeggio','Clean guitar arpeggio'],['riff','Rhythmic guitar riff'],['bass','Bass guitar'],
 ['file','Uploaded audio'],['live','Live input']
]
export function example(key:string, sr:number) {
  const length = key === 'sine' || key === 'saw' ? 2 : 4
  const out = new Float32Array(length * sr)
  if (key === 'sine' || key === 'saw') {
    for (let i=0;i<out.length;i++) {
      const phase = 2*Math.PI*220*i/sr
      if (key === 'sine') out[i] = 0.24*Math.sin(phase)
      else for (let h=1;h<=Math.min(48,Math.floor(sr/440));h++) out[i] += 0.19*Math.sin(h*phase)/h
    }
    return out
  }
  const score:Record<string,number[][]> = {
    note:[[0,52]],
    chord:[[0,45],[0.014,52],[0.028,57],[0.042,60],[0.056,64]],
    arpeggio:[[0,45],[0.42,52],[0.84,60],[1.26,64],[1.68,55],[2.10,59],[2.52,62],[2.94,67],[3.36,64]],
    riff:[[0,40],[0.42,40],[0.67,43],[0.94,47],[1.36,43],[1.7,45],[2,40],[2.39,40],[2.68,50],[3.03,47],[3.37,43]],
    bass:[[0,33],[0.5,33],[0.88,36],[1.32,38],[2,31],[2.46,31],[2.85,38],[3.32,40]]
  }
  const notes = score[key] ?? score.arpeggio
  for (const [index,[start,midi]] of notes.entries()) {
    const f = 440*2**((midi-69)/12), offset=Math.floor(start*sr)
    const duration = key==='riff' ? 0.43 : key==='bass' ? 0.66 : 2.5
    for (let i=0;i<Math.min(out.length-offset,duration*sr);i++) {
      const t=i/sr
      let value=0
      for (let h=1;h<=(key==='bass'?9:19);h++) {
        value+=Math.sin(2*Math.PI*f*h*(1+0.00007*h*h)*t)*
          (0.82+0.18*Math.cos(h*1.82))*Math.exp(-t*(1.1+h*0.29))/(h**(key==='bass'?1.45:0.98))
      }
      const pick = Math.sin(i*173.17+index*13.2)*Math.cos(i*33.7)*0.08*Math.exp(-150*t)
      const envelope = Math.min(1,t*670)*Math.min(1,(duration-t)*23)*Math.min(1,(out.length-offset-i)/(sr*0.025))
      out[offset+i] += (value+pick)*envelope*(key==='chord'?0.078:0.18)
    }
  }
  return out
}

type Meter = {mod:number; delayTime:number; pitch:number; reduction:number; length?:number; pos?:number; mode?:string}
type Entry = {node:AudioWorkletNode; input:AnalyserNode; output:AnalyserNode; aux:AnalyserNode; meter?:Meter}
export class Engine {
  ctx?:AudioContext
  init?:Promise<void>
  input!:GainNode
  end!:GainNode
  dry!:GainNode
  wet!:GainNode
  volume!:GainNode
  first!:AnalyserNode
  last!:AnalyserNode
  master!:AnalyserNode
  entries = new Map<string,Entry>()
  sink?:AudioBufferSourceNode|MediaStreamAudioSourceNode
  stream?:MediaStream
  buffers = new Map<string,AudioBuffer>()
  file?:AudioBuffer
  chainKey=''
  sourceKey=''
  request=0
  loop=true
  pausedAt=0
  startedAt=0
  length=0
  state:(state:string)=>void=()=>{}
  async ready() {
    if (this.init) { await this.init; await this.ctx!.resume(); return }
    const ctx = this.ctx = new AudioContext({latencyHint:'interactive'})
    this.init = (async()=>{
      await Promise.all([ctx.audioWorklet.addModule(import.meta.env.BASE_URL+'dsp/worklet.js'),ctx.resume()])
      this.input = ctx.createGain()
      this.input.channelCount=1; this.input.channelCountMode='explicit'
      this.end = ctx.createGain(); this.dry = ctx.createGain(); this.wet = ctx.createGain(); this.volume = ctx.createGain()
      this.dry.gain.value=0; this.wet.gain.value=1; this.volume.gain.value=0
      this.first=this.analyser(); this.last=this.analyser(); this.master=this.analyser()
      this.input.connect(this.first); this.input.connect(this.dry); this.end.connect(this.last); this.end.connect(this.wet)
      this.dry.connect(this.volume); this.wet.connect(this.volume)
      const limiter = ctx.createWaveShaper()
      limiter.curve = Float32Array.from({length:2049},(_,i)=>0.55*Math.tanh((i/1024-1)*1.72))
      limiter.oversample='2x'
      const dc=ctx.createBiquadFilter(); dc.type='highpass'; dc.frequency.value=18
      this.volume.connect(dc).connect(limiter).connect(this.master).connect(ctx.destination)
    })()
    try { await this.init } catch(error) { this.init=undefined; this.ctx=undefined; await ctx.close(); throw error }
  }
  analyser() {
    const node=this.ctx!.createAnalyser()
    node.fftSize=4096; node.smoothingTimeConstant=0.68; node.minDecibels=-96; node.maxDecibels=0
    return node
  }
  sync(chain:Pedal[]) {
    if (!this.input) return
    const key=chain.map(p=>p.id).join(',')
    if(this.chainKey!==key || !this.entries.size) {
      this.input.disconnect(); this.input.connect(this.first); this.input.connect(this.dry)
      for(const [id,e] of this.entries) {
        e.node.disconnect()
        if(!chain.some(p=>p.id===id)) { e.node.port.close(); this.entries.delete(id) }
      }
      let upstream: AudioNode=this.input
      for(const pedal of chain) {
        let entry=this.entries.get(pedal.id)
        if(!entry) {
          const node=new AudioWorkletNode(this.ctx!,'lab-pedal',{numberOfInputs:1,numberOfOutputs:2,outputChannelCount:[1,1],channelCount:1,channelCountMode:'explicit',processorOptions:pedal})
          const next:Entry={node,input:this.analyser(),output:this.analyser(),aux:this.analyser()}
          node.port.onmessage=({data})=>{next.meter=data}
          this.entries.set(pedal.id,next); entry=next
        }
        upstream.connect(entry.input); upstream.connect(entry.node)
        entry.node.connect(entry.output,0); entry.node.connect(entry.aux,1); upstream=entry.node
      }
      upstream.connect(this.end)
      this.chainKey=key
    }
    for(const pedal of chain) this.entries.get(pedal.id)?.node.port.postMessage({params:pedal.params,bypass:!pedal.on})
  }
  command(id:string,command:string) { this.entries.get(id)?.node.port.postMessage({command}) }
  levels(volume:number,dry:boolean,match:number) {
    if(!this.volume) return
    const now=this.ctx!.currentTime
    this.volume.gain.setTargetAtTime(volume*0.65,now,0.02)
    this.wet.gain.setTargetAtTime(dry?0:match,now,0.025)
    this.dry.gain.setTargetAtTime(dry?1:0,now,0.025)
  }
  stop(resumable=true) {
    this.request++
    if(this.sink && 'stop' in this.sink) {
      if(this.length) this.pausedAt = (this.pausedAt + this.ctx!.currentTime-this.startedAt)%this.length
      this.sink.onended=null; this.sink.stop()
    }
    this.sink?.disconnect(); this.sink=undefined
    this.stream?.getTracks().forEach(track=>track.stop()); this.stream=undefined
    if(!resumable) this.pausedAt=0
  }
  async play(key:string,loop:boolean) {
    this.stop(key===this.sourceKey)
    this.loop=loop; this.sourceKey=key
    const token=this.request, ctx=this.ctx!
    if(key==='live') {
      if(!navigator.mediaDevices?.getUserMedia) throw Error('Live input requires a secure browser context.')
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})
      if(token!==this.request) {stream.getTracks().forEach(t=>t.stop());return}
      this.stream=stream; this.sink=ctx.createMediaStreamSource(stream); this.sink.connect(this.input)
      stream.getAudioTracks().forEach(track=>track.addEventListener('ended',()=>{if(token===this.request){this.stop();this.state('ended')}}))
      return
    }
    let buffer=key==='file'?this.file:this.buffers.get(key)
    if(!buffer) {
      if(key==='file') throw Error('Choose an audio file first.')
      const data=example(key,ctx.sampleRate)
      buffer=ctx.createBuffer(1,data.length,ctx.sampleRate)
      buffer.getChannelData(0).set(data)
      this.buffers.set(key,buffer)
    }
    const src=ctx.createBufferSource()
    src.buffer=buffer; src.loop=loop; src.connect(this.input)
    this.sink=src; this.startedAt=ctx.currentTime; this.length=buffer.duration
    src.onended=()=>{if(this.sink===src){src.disconnect();this.sink=undefined;this.pausedAt=0;this.state('ended')}}
    src.start(0,this.pausedAt%this.length)
  }
  setLoop(value:boolean) {this.loop=value;if(this.sink && 'loop' in this.sink) this.sink.loop=value}
}
