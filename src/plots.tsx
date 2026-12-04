import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Crosshair,Maximize2,Pause,Play,ZoomIn,ZoomOut} from 'lucide-react'
import { PedalDSP, clip, db, compression } from '../public/dsp/core.js'
import {example,Engine} from './audio'
import {effects,type Pedal} from './content'

const colors=['#526c68','#aa5138','#495980']
const plotModes=['Waveform','FFT','Spectrogram','Effect detail'] as const
const background='#f8efdf', grid='#dfcfb4', text='#5b5247'
function axes(c:CanvasRenderingContext2D,w:number,h:number,xLabels:string[],yLabels:string[]) {
  c.fillStyle=background;c.fillRect(0,0,w,h)
  c.font='10px "IBM Plex Mono", monospace'
  const labelInset=Math.ceil(c.measureText(xLabels.at(-1)??'').width/2)+4
  const l=46,r=w-Math.max(16,labelInset),t=10,b=h-25
  c.strokeStyle=grid;c.lineWidth=1
  for(let i=0;i<xLabels.length;i++){
    const x=l+i*(r-l)/(xLabels.length-1)
    c.beginPath();c.moveTo(x,t);c.lineTo(x,b);c.stroke()
    c.fillStyle=text;c.textAlign='center';c.fillText(xLabels[i],x,b+17)
  }
  for(let i=0;i<yLabels.length;i++){
    const y=t+i*(b-t)/(yLabels.length-1)
    c.beginPath();c.moveTo(l,y);c.lineTo(r,y);c.stroke()
    c.fillStyle=text;c.textAlign='right';c.fillText(yLabels[i],l-7,y+4)
  }
  return {l,r,t,b}
}
function trace(c:CanvasRenderingContext2D,a:ReturnType<typeof axes>,values:Float32Array|number[],color:string,min:number,max:number,fill=false) {
  if(!values.length) return
  c.save();c.beginPath();c.rect(a.l,a.t,a.r-a.l,a.b-a.t);c.clip()
  c.beginPath()
  for(let i=0;i<values.length;i++){
    const x=a.l+(a.r-a.l)*i/Math.max(1,values.length-1)
    const y=a.b-(values[i]-min)/(max-min)*(a.b-a.t)
    if(i===0)c.moveTo(x,y);else c.lineTo(x,y)
  }
  if(fill){c.lineTo(a.r,a.b);c.lineTo(a.l,a.b);c.closePath();c.fillStyle=color+'25';c.fill()}
  c.strokeStyle=color;c.lineWidth=1.5;c.stroke();c.restore()
}
function fft(signal:Float32Array) {
  const n=signal.length, r=new Float64Array(n), q=new Float64Array(n)
  for(let i=0,j=0;i<n;i++) {
    r[j]=signal[i]*(0.42-0.5*Math.cos(2*Math.PI*i/n)+0.08*Math.cos(4*Math.PI*i/n))
    let bit=n>>1
    while(j&bit){j^=bit;bit>>=1}
    j^=bit
  }
  for(let len=2;len<=n;len*=2){
    const half=len/2
    for(let i=0;i<n;i+=len) for(let j=0;j<half;j++){
      const a=-2*Math.PI*j/len, k=i+j, l=k+half
      const u=r[l]*Math.cos(a)-q[l]*Math.sin(a),v=r[l]*Math.sin(a)+q[l]*Math.cos(a)
      r[l]=r[k]-u;q[l]=q[k]-v;r[k]+=u;q[k]+=v
    }
  }
  return Float32Array.from(r.subarray(0,n/2),(v,i)=>20*Math.log10(Math.max(1e-7,Math.hypot(v,q[i])/n)))
}
const SR=48000
function snapshot(source:string,chain:Pedal[],selected:string,whole:boolean) {
  const clip=example(source,SR)
  const start=['sine','saw','note','chord','bass'].includes(source)?0.045:0.49
  const end=Math.floor(start*SR)+4096
  const data=[new Float32Array(4096),new Float32Array(4096),new Float32Array(4096)]
  const pedals=chain.map(p=>({...p,dsp:new PedalDSP(p.type,SR,p.params)}))
  for(let i=0;i<end;i++){
    let output=clip[i], input=output, aux=0
    for(const p of pedals) {
      const x=output
      output=p.on?p.dsp.tick(output):output
      if(p.id===selected){input=x;aux=p.dsp.aux;if(!whole)break}
    }
    const j=i-end+4096
    if(j>=0){data[0][j]=whole?clip[i]:input;data[1][j]=output;data[2][j]=aux}
  }
  return data
}
function model(pedal:Pedal,sr:number,cutoff:number) {
  const {type,params:p}=pedal
  if(type==='drive')return {x:['−1','−0.5','0','0.5','1'],y:['1','0.5','0','−0.5','−1'],values:Array.from({length:320},(_,i)=>clip((i/319*2-1)*db(p.gain),p.threshold,p.shape,p.asym)),min:-1,max:1,unit:'Input amplitude · before tone and level'}
  if(type==='compressor')return {x:['−60','−45','−30','−15','0 dB'],y:['0','−15','−30','−45','−60'],values:Array.from({length:320},(_,i)=>{const v=i/319*60-60;return v+compression(v,p.threshold,p.ratio)+p.makeup+0.06*p.sustain}),min:-60,max:0,unit:'Input level (dBFS) · static curve'}
  if(type==='delay'||type==='reverb'){
    const dsp=new PedalDSP(type,sr,p)
    const dur=type==='delay'?Math.max(1.5,Math.min(8,p.time/1000*5)):Math.max(1.2,Math.min(8,p.decay))
    const count=Math.ceil(sr*dur), bins=590,wet=new Float32Array(bins),output=new Float32Array(bins)
    for(let i=0;i<count;i++){
      const y=dsp.tick(i===0?1:0), k=Math.floor(i/count*bins)
      wet[k]=Math.max(wet[k],Math.abs(dsp.aux));output[k]=Math.max(output[k],Math.abs(y))
    }
    const transform=(v:number)=>Math.max(-80,20*Math.log10(Math.max(1e-5,v)))
    return {x:Array.from({length:6},(_,i)=>(dur*i/5).toFixed(1)+' s'),y:['0','−20','−40','−60','−80'],values:output.map(transform),extra:wet.map(transform),min:-80,max:0,unit:type==='delay'?'Impulse and echo peaks (dBFS) · DSP simulation':'Reflection peaks (dBFS) · early arrivals and diffused tail'}
  }
  if(type==='filter'||type==='phaser'){
    const fc=type==='filter'?p.cutoff:cutoff||780
    const values=Array.from({length:440},(_,i)=>{
      const f=30*(Math.min(20000,sr*0.46)/30)**(i/439)
      if(type==='filter'){
        const ratio=Math.tan(Math.PI*f/sr)/Math.tan(Math.PI*Math.min(fc,0.42*sr)/sr)
        return 20*Math.log10([1,ratio,ratio**2][p.mode]/Math.hypot(1-ratio**2,ratio/p.q))
      }
      const t=Math.tan(Math.PI*Math.min(fc,.43*sr)/sr),a=(t-1)/(t+1),z=2*Math.PI*f/sr
      const phase=p.stages*(Math.atan2(-Math.sin(z),a+Math.cos(z))-Math.atan2(-a*Math.sin(z),1+a*Math.cos(z)))
      const feedback=p.feedback/100,den=1+feedback**2-2*feedback*Math.cos(phase-z)
      const real=(Math.cos(phase)-feedback*Math.cos(z))/den,imag=(Math.sin(phase)+feedback*Math.sin(z))/den
      return 20*Math.log10(Math.hypot(0.55+0.45*real,0.45*imag))
    })
    return{x:['30 Hz','110','400','1.5k','5.5k','20k'],y:['+20','0','−20','−40','−60'],values,min:-60,max:20,unit:'Magnitude (dB) · calculated response at current setting'}
  }
}
export function Scope({engine,chain,pedal,source,playing,whole,onWhole,matchRef}:{engine:Engine;chain:Pedal[];pedal?:Pedal;source:string;playing:boolean;whole:boolean;onWhole:(v:boolean)=>void;matchRef:React.MutableRefObject<number>}) {
  const [mode,setMode]=useState<typeof plotModes[number]>('Waveform'),[frozen,freeze]=useState(false),[zoom,setZoom]=useState(1)
  const [pointer,setPointer]=useState<number|null>(null)
  const [cursor,setCursor]=useState(''),[expanded,setExpanded]=useState(false)
  const main=useRef<HTMLCanvasElement>(null), sub=useRef<HTMLCanvasElement>(null)
  const [stats,setStats]=useState({in:'—',out:'—',internal:''})
  const offline=useMemo(()=>snapshot(source==='file'||source==='live'?'sine':source,chain,pedal?.id??'',whole),[source,chain,pedal?.id,whole])
  const cachedMode=useRef('')
  const history=useRef<number[][]>([])
  const spectro=useRef<{a:Float32Array;b:Float32Array}[]>([])
  const selected=useRef('')
  const saved=useRef<{data:Float32Array<ArrayBuffer>[];freq:Float32Array<ArrayBuffer>[];meter?:any;sr:number}|null>(null)
  const impulse=useMemo(()=>mode==='Effect detail'&&pedal&&pedal.type!=='phaser'?model(pedal,engine.ctx?.sampleRate??SR,0):null,[mode,pedal,engine])
  useEffect(()=>{
    if(cachedMode.current!==mode||selected.current!==pedal?.id){cachedMode.current=mode;selected.current=pedal?.id??'';spectro.current=[];history.current=[];saved.current=null}
    const fallback=offline.map(fft), live=[new Float32Array(4096),new Float32Array(4096),new Float32Array(4096)],freq=[new Float32Array(2048),new Float32Array(2048),new Float32Array(2048)]
    const rms=(v:Float32Array)=>Math.sqrt(v.reduce((sum,x)=>sum+x*x,0)/v.length)
    let handle=0, last=0, report=0
    const paint=(canvas:HTMLCanvasElement|null,draw:(c:CanvasRenderingContext2D,w:number,h:number)=>void)=>{
      if(!canvas)return
      const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(window.devicePixelRatio||1,2)
      if(w<40||h<40)return
      if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
      const c=canvas.getContext('2d')!;c.setTransform(d,0,0,d,0,0);draw(c,w,h)
    }
    const frame=(now:number)=>{
      handle=requestAnimationFrame(frame)
      if(now-last<34)return
      last=now
      const entry=pedal&&engine.entries.get(pedal.id)
      const measured=!!engine.input && (playing||engine.ctx?.state==='running')
      let data=offline,spectrum=fallback,meter=entry?.meter,sr=engine.ctx?.sampleRate??SR
      if(measured&&!frozen){
        const taps=[whole?engine.first:entry?.input??engine.first,whole?engine.last:entry?.output??engine.last,entry?.aux]
        taps.forEach((a,i)=>{a?.getFloatTimeDomainData(live[i]);a?.getFloatFrequencyData(freq[i])})
        data=live;spectrum=freq
        if(meter){
          history.current.push([meter.mod,meter.delayTime,meter.pitch,meter.reduction,meter.pos??0])
          if(history.current.length>160)history.current.shift()
        }
        if(mode==='Spectrogram'){
          spectro.current.push({a:freq[0].slice(),b:freq[1].slice()})
          if(spectro.current.length>128)spectro.current.shift()
        }
      }
      if(playing&&engine.input){
        engine.first.getFloatTimeDomainData(masterIn)
        engine.last.getFloatTimeDomainData(masterOut)
        const a=rms(masterIn),b=rms(masterOut)
        if(a>0.013&&b>0.013)matchRef.current+=0.035*(Math.max(0.28,Math.min(2.1,a/b))-matchRef.current)
      }
      if(frozen){
        if(!saved.current)saved.current={data:data.map(v=>v.slice()),freq:spectrum.map(v=>v.slice()),meter,sr}
        ;({data,freq:spectrum,meter,sr}=saved.current)
      }else if(mode==='Waveform'||mode==='FFT'){saved.current={data:data.map(v=>v.slice()),freq:spectrum.map(v=>v.slice()),meter,sr}}
      const format=(num:number)=>num<0.00002?'−∞ dBFS':(20*Math.log10(num)).toFixed(1)+' dBFS'
      if(now-report>160) {
        setStats({in:format(rms(data[0])),out:format(rms(data[1])),internal:pedal?.type==='chorus'&&meter?`${meter.delayTime.toFixed(1)} ms · ${meter.pitch.toFixed(0)} cents`:pedal?.type==='compressor'&&meter?`${meter.reduction.toFixed(1)} dB gain reduction`:pedal?.type==='looper'&&meter?`${meter.mode?.toUpperCase()} · ${((meter.length??0)/sr).toFixed(2)} s stored`:''})
        report=now
      }
      const graphs=[main.current,sub.current]
      graphs.forEach((canvas,j)=>paint(canvas,(c,w,h)=>{
        if(mode==='FFT'){
          if(j)return
          const a=axes(c,w,h,['30 Hz','110','400','1.5k','5.5k','20k'],['0','−24','−48','−72','−96 dB'])
          const binWidth=sr/4096
          const count=Math.floor(a.r-a.l)
          for(let i=0;i<2;i++)trace(c,a,Array.from({length:count},(_,x)=>{
            const bin=30*(Math.min(20000,sr/2)/30)**(x/(count-1))/binWidth
            const y=Math.min(spectrum[i].length-2,Math.floor(bin))
            const a=Math.max(-96,spectrum[i][y]), b=Math.max(-96,spectrum[i][y+1])
            return a+(b-a)*(bin-y)
          }),colors[i],-96,0,i===1)
          return
        }
        if(mode==='Spectrogram'){
          const cols=spectro.current.length?spectro.current:Array.from({length:128},()=>({a:spectrum[0],b:spectrum[1]}))
          const a=axes(c,w,h,['Older','','','','Now'],['20 kHz','4 kHz','800 Hz','150 Hz','30 Hz'])
          const cw=(a.r-a.l)/128,dy=(a.b-a.t)/78
          cols.forEach((col,i)=>{
            const row=j?col.b:col.a
            for(let y=0;y<78;y++){
              const f=30*(Math.min(20000,sr/2)/30)**(y/77)
              const v=Math.max(0,Math.min(1,(row[Math.min(row.length-1,Math.round(f/sr*4096))]+90)/69))
              c.fillStyle=`hsl(${155-v*105} ${18+v*66}% ${9+v*58}%)`
              c.fillRect(a.r-(cols.length-i)*cw,a.b-(y+1)*dy,cw+0.5,dy+0.5)
            }
          })
          return
        }
        if(mode==='Effect detail'&&pedal){
          if(j)return
          const m=impulse??(pedal.type==='phaser'?model(pedal,sr,meter?.delayTime??0):null)
          if(m){
            const a=axes(c,w,h,m.x,m.y)
            trace(c,a,m.values,colors[1],m.min,m.max,true)
            if(m.extra)trace(c,a,m.extra,colors[2],m.min,m.max)
          }else{
            const isLoop=pedal.type==='looper'
            const a=axes(c,w,h,['Earlier','','','','Now'],['+1','+0.5','0','−0.5','−1'])
            if(isLoop){trace(c,a,data[2],colors[2],-1,1);trace(c,a,data[1],colors[1],-1,1)}
            else {
              const p=pedal.params, hist=history.current
              const analytic=Array.from({length:160},(_,i)=>{const phase=(i/159*(p.rate||1)*2)%1;return p.wave===1?1-4*Math.abs(phase-.5):p.wave===2?(phase<.5?1:-1):Math.sin(2*Math.PI*phase)})
              trace(c,a,hist.length>2?hist.map(v=>v[0]):analytic,colors[1],-1,1)
              if(pedal.type==='chorus'){
                const depth=Math.max(0.01,Math.min(p.depth,p.base-1))
                const maxPitch=Math.max(1,1200*Math.abs(Math.log2(Math.max(.01,1-2*Math.PI*p.rate*depth/1000))))
                trace(c,a,hist.length>2?hist.map(v=>(v[1]-p.base)/depth):analytic,colors[2],-1,1)
                trace(c,a,hist.length>2?hist.map(v=>v[2]/maxPitch):analytic.map((_,i)=>-Math.cos(2*Math.PI*i/159*p.rate*2)),colors[0],-1,1)
              }
            }
          }
          return
        }
        const size=Math.floor(4096/(2*zoom)),time=1000*size/sr
        const a=axes(c,w,h,Array.from({length:5},(_,i)=>(time*i/4).toFixed(i?1:0)+' ms'),['+1','+0.5','0','−0.5','−1'])
        const values=data[j].subarray(4096-size)
        trace(c,a,values,colors[j],-1,1,true)
        if(j===1 && !whole && ['chorus','compressor','looper'].includes(pedal?.type??''))trace(c,a,data[2].subarray(4096-size),colors[2],-1,1)
        if(j===0&&pointer!==null){
          const p=Math.max(0,Math.min(1,(pointer*w-a.l)/(a.r-a.l)))
          const x=a.l+(a.r-a.l)*p
          c.strokeStyle='#746452';c.setLineDash([3,4]);c.beginPath();c.moveTo(x,a.t);c.lineTo(x,a.b);c.stroke();c.setLineDash([])
          setCursor(`${(p*time).toFixed(1)} ms · ${values[Math.round(p*(values.length-1))].toFixed(3)} FS`)
        }
      }))
    }
    const masterIn=new Float32Array(4096),masterOut=new Float32Array(4096)
    handle=requestAnimationFrame(frame)
    return()=>cancelAnimationFrame(handle)
  },[engine,offline,mode,frozen,zoom,playing,whole,pedal,impulse,matchRef,pointer,expanded])
  const dual=mode==='Waveform'||mode==='Spectrogram'
  const status=frozen?'Frozen':playing?'Live DSP':engine.input?'DSP signal':'Rendered preview'
  return <section className={`scope block ${expanded?'expanded':''}`}>
    <div className="sectionTop"><div><span className="sectionIndex">02</span><h2>Signal analysis</h2></div><div className="scopeTools">
      <button title={frozen?'Resume plots':'Freeze plots'} aria-label={frozen?'Resume plots':'Freeze plots'} onClick={()=>freeze(!frozen)} className={frozen?'selected':''}>{frozen?<Play size={14}/>:<Pause size={14}/>}</button>
      <button title="Zoom out" aria-label="Zoom out" onClick={()=>setZoom(Math.max(1,zoom/2))}><ZoomOut size={15}/></button>
      <button title="Zoom in" aria-label="Zoom in" onClick={()=>setZoom(Math.min(8,zoom*2))}><ZoomIn size={15}/></button>
      <button title="Expand plots" aria-label="Expand plots" aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}><Maximize2 size={14}/></button>
    </div></div>
    <div className="scopeTabs"><div role="group" aria-label="Analysis view">{plotModes.map(m=><button key={m} className={mode===m?'selected':''} onClick={()=>setMode(m)}>{m}</button>)}</div>
      <button className="tap" onClick={()=>onWhole(!whole)} title="Switch signal tap"><Crosshair size={13}/>{whole?'Entire chain':'Selected pedal'}</button></div>
    <div className={`plots ${dual?'dual':''}`}>
      <div className="plot"><div className="plotTitle"><span><i style={{background:colors[dual?0:1]}}/>{dual?'Input signal':mode==='FFT'?'Frequency spectrum':pedal?effects[pedal.type].plot:'Effect detail'}</span><code>{dual?stats.in:mode==='FFT'?'dBFS':stats.internal||'DSP model'}</code></div>
      <canvas ref={main} aria-label={dual?'Input signal plot':mode} onPointerMove={e=>{if(mode==='Waveform'){const r=e.currentTarget.getBoundingClientRect();setPointer((e.clientX-r.left)/r.width)}}} onPointerLeave={()=>setPointer(null)}/></div>
      {dual&&<div className="plot"><div className="plotTitle"><span><i style={{background:colors[1]}}/>Output signal</span><code>{stats.out}</code></div><canvas ref={sub} aria-label="Output signal plot"/></div>}
    </div>
    <div className="scopeFooter"><span><i className={playing&&!frozen?'liveDot':'idleDot'}/>{status}{!playing&&!engine.input&&['file','live'].includes(source)?' · sine example':''}</span><span>{pointer!==null&&mode==='Waveform'?cursor:mode==='FFT'?'Input · Output | 4,096-point FFT':mode==='Effect detail'?(impulse?.unit??(pedal?.type==='chorus'?'LFO · Delay excursion · Pitch deviation (normalized)':pedal?.type==='phaser'?'Calculated response · current LFO position':pedal?.type==='looper'?'Internal loop · mixed output':'LFO amplitude')):stats.internal||(!whole&&pedal?.type==='chorus'?'Navy trace · delayed voice':'Shared scale · full-scale amplitude')}</span></div>
  </section>
}
