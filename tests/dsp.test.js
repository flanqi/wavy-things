import test from 'node:test'
import assert from 'node:assert/strict'
import {PedalDSP, clip, compression} from '../public/dsp/core.js'
const sr=48000
const tone=(n)=>0.33*Math.sin(2*Math.PI*220*n/sr)
const drive={gain:18,threshold:0.46,tone:8000,shape:0,asym:0,level:0}
const chorus={rate:0.8,depth:3.5,base:15,mix:45,mode:0}
const delay={time:90,feedback:68,mix:100,damping:4500,mode:1}
const reverb={pre:25,size:58,decay:2.4,damping:6200,mix:45,mode:1}

test('clipping symmetry, thresholds and hard saturation',()=>{
 for(const mode of [0,1,2]){
  const y=clip(.9,.4,mode,0)
  assert.ok(y>.35&&y<=.4)
  assert.equal(clip(-.9,.4,mode,0),-y)
  assert.notEqual(clip(-.9,.4,mode,1),-clip(.9,.4,mode,1))
 }
 assert.equal(clip(0,.5,0,1),0)
})
test('compression knee and ratio',()=>{
 assert.ok(compression(-35,-24,4) === 0)
 assert.equal(compression(-12,-24,4),-9)
})
test('delay uses the same interval at different sample rates and decays',()=>{
 for(const rate of [32000,48000]){
  const dsp=new PedalDSP('delay',rate,delay)
  const tap=Math.round(rate*delay.time/1000)
  const y=Array.from({length:tap*4},(_,i)=>dsp.tick(i?0:1))
  assert.ok(y.slice(0,tap).every(x=>x===0))
  assert.ok(y[tap]>.1)
  assert.ok(y[tap*2]>0&&y[tap*2]<y[tap])
 }
})
test('chorus mix and vibrato use the same moving tap',()=>{
 const dry=new PedalDSP('chorus',sr,{...chorus,mix:0})
 const vibrato=new PedalDSP('chorus',sr,{...chorus,mode:1})
 const effected=new PedalDSP('chorus',sr,chorus)
 for(let i=0;i<sr;i++){
  const x=tone(i)
  assert.equal(dry.tick(x),x)
  const wet=vibrato.tick(x)
  assert.ok(Math.abs(effected.tick(x)-(x*.55+wet*.45))<1e-12)
 }
 assert.ok(Math.abs(vibrato.pitch)>1)
})
test('smoothing settles to the exact upstream signal in bypass',()=>{
 const dsp=new PedalDSP('drive',sr,drive)
 dsp.bypassTarget=1
 for(let i=0;i<sr;i++)dsp.tick(tone(i))
 assert.ok(Math.abs(dsp.tick(.1)-.1)<1e-10)
})
test('nonlinear drive and reverb produce different outputs when swapped',()=>{
 const a=[new PedalDSP('drive',sr,drive),new PedalDSP('reverb',sr,reverb)]
 const b=[new PedalDSP('reverb',sr,reverb),new PedalDSP('drive',sr,drive)]
 let distance=0
 for(let i=0;i<sr;i++){
  const x=i<6000?tone(i):0
  distance+=Math.abs(a[1].tick(a[0].tick(x))-b[1].tick(b[0].tick(x)))
 }
 assert.ok(distance>10)
})
test('looper records, overdubs, undoes and clears',()=>{
 const dsp=new PedalDSP('looper',sr,{})
 dsp.command('record');dsp.tick(.125);dsp.tick(.25);dsp.command('play')
 assert.equal(dsp.tick(0),.125)
 assert.equal(dsp.tick(0),.25)
 dsp.command('overdub');dsp.tick(.125);dsp.tick(.125);dsp.command('play')
 assert.equal(dsp.tick(0),.25)
 dsp.command('undo');dsp.tick(0);assert.equal(dsp.tick(0),.125)
 dsp.command('clear');assert.equal(dsp.tick(0),0)
})
