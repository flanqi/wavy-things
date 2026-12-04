import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowLeft,ArrowRight,ArrowUp,ChevronDown,Eye,EyeOff,Headphones,Mic,Pause,Play,Plus,Repeat,Save,Upload,Volume2,X} from 'lucide-react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import {Engine,sources} from './audio'
import {effects,lessons,make,makeRigPedal,presets,robbersBoard,robbersBoardName,type Effect,type Param,type Pedal,type Recipe} from './content'
import {Scope} from './plots'
import './style.css'
import './desktop.css'
import {HeroArt,Mascot} from './art'

export const identities = [
 ['compressor','Squish','Compressor',0,'#e7ae95'],['drive','Crunch','Overdrive',0,'#e4a080'],['drive','Rough','Distortion',1,'#b7a5ce'],
 ['drive','Fluff','Fuzz',2,'#e3b85c'],['chorus','Drift','Chorus',0,'#a4c8ca'],['chorus','Wobble','Vibrato',1,'#b8a8cf'],
 ['delay','Echo','Delay',0,'#e4bb71'],['reverb','Bloom','Reverb',0,'#a8ba94'],['tremolo','Blink','Tremolo',0,'#e7c777'],
 ['phaser','Swirl','Phaser',0,'#c3acd3'],['filter','Chomp','Wah',0,'#b8c88c'],['looper','Again','Looper',0,'#ddb299']
] as const
const identity = (p:Pedal) => identities.find(item=>item[0]===p.type && (p.type==='drive'?item[3]===p.params.shape:p.type==='chorus'?item[3]===p.params.mode:true))??identities[4]
const newPedal = (item:typeof identities[number]) => make(item[0],item[0]==='drive'?{shape:item[3]}:item[0]==='chorus'?{mode:item[3]}:{})
const rigProfile = (key?:string) => robbersBoard.find(item=>item.key===key)
function effectFromRoute(slug:string) {
 const hardware=slug.startsWith('rig-')?rigProfile(slug.slice(4)):undefined
 if(hardware)return {...makeRigPedal(hardware),on:true}
 const item=identities.find(item=>item[1].toLowerCase()===slug)
 return item&&newPedal(item)
}
const engine=new Engine()
const desktop=location.protocol==='wavy:'
type Page='home'|'effect'|'board'|'lessons'|'collection'
function route(){const [page,slug]=location.hash.slice(1).split('/');return {page:(['effect','board','lessons','collection'].includes(page)?page:'home') as Page,slug}}
function Equation({eq}:{eq:string}){return <div className="equation" dangerouslySetInnerHTML={{__html:katex.renderToString(eq,{throwOnError:false})}}/>}

function Home({open,go}:{open:(item:typeof identities[number])=>void;go:(p:Page)=>void}){
 return <><section className="hero"><div><p className="eyebrow"><i/> An interactive sound playground</p><h1>Sound is a curious little <em>thing.</em></h1><p className="heroCopy">A playful playground for curious ears. Turn a knob, listen to what changes, and discover the science hiding inside your favorite sounds.</p><div className="heroActions"><button className="primary" onClick={()=>open(identities[4])}><Play size={15} fill="currentColor"/> Start with chorus</button><button className="plain" onClick={()=>go('lessons')}>Explore lessons <ArrowRight size={16}/></button></div></div><figure className="heroArt"><HeroArt/><figcaption><span>From the sound notebook</span><button onClick={()=>open(identities[4])}>Meet Drift <ArrowRight size={14}/></button></figcaption></figure></section>
 <section className="collection"><div className="collectionIntro"><div><p className="eyebrow"><i/> The effects collection</p><h2>Meet the <em>pedals.</em></h2></div><button className="plain" onClick={()=>go('board')}>Open pedalboard <ArrowRight size={16}/></button></div>
 <div className="gallery">{identities.map(item=><button className="specimen" key={item[1]} onClick={()=>open(item)} style={{'--inkwash':item[4]} as React.CSSProperties}><div className="specimenArt"><Mascot name={item[1]}/></div><div className="specimenText"><div><strong>{item[1]}</strong><small>{item[2]}</small></div><ArrowRight size={16}/></div></button>)}</div></section></>
}

function DesktopSidebar({page,active,open,go}:{page:Page;active?:string;open:(item:typeof identities[number])=>void;go:(p:Page)=>void}) {
 const views=[['board','Pedalboard'],['lessons','Lessons'],['collection','My Pedalboard']] as const
 return <aside className="studioSidebar">
  <nav className="studioViews" aria-label="Workspace">
   {views.map(([view,label])=><button key={view} aria-current={page===view?'page':undefined} onClick={()=>go(view)}>{label}</button>)}
  </nav>
  <nav className="studioLibrary" aria-label="Effects">
   <h2>Effects</h2>
   <div className="studioEffectList">
    {identities.map(item=><button key={item[1]} aria-current={page==='effect'&&active===item[1]?'page':undefined} onClick={()=>open(item)}>
     <span className="effectSwatch" style={{backgroundColor:item[4]}} aria-hidden="true"/>
     <span className="effectListLabel"><strong>{item[1]}</strong><small>{item[2]}</small></span>
    </button>)}
   </div>
  </nav>
 </aside>
}

function Knob({p,value,onChange,onFocus}:{p:Param;value:number;onChange:(v:number)=>void;onFocus:()=>void}) {
 const drag=useRef<{y:number;value:number}|null>(null)
 const format=(v:number)=>Number(v.toFixed(2))
 if(p.options)return <label className="selectControl"><span>{p.label}</span><select value={value} onFocus={onFocus} onChange={e=>onChange(Number(e.target.value))}>{p.options.map((o,i)=><option key={o} value={i}>{o}</option>)}</select></label>
 const angle=-135+(value-p.min)/(p.max-p.min)*270
 return <div className="knobControl"><label>
  <span className="dial" style={{'--angle':angle+'deg'} as React.CSSProperties}
   onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);drag.current={y:e.clientY,value};e.currentTarget.querySelector('input')?.focus()}}
   onPointerMove={e=>{if(!drag.current)return;const v=drag.current.value+(drag.current.y-e.clientY)*(p.max-p.min)/(e.shiftKey?650:135);onChange(format(Math.max(p.min,Math.min(p.max,p.min+Math.round((v-p.min)/p.step)*p.step))))}}
   onLostPointerCapture={()=>{drag.current=null}} onDoubleClick={()=>onChange(p.value)}>
    <span className="dialPointer"/><input className="accessibleRange" type="range" min={p.min} max={p.max} step={p.step} value={value} onFocus={onFocus} onChange={e=>onChange(Number(e.target.value))} aria-label={p.label}/>
  </span><strong>{p.label}</strong><code>{format(value)} {p.unit}</code></label></div>
}

function OutputMeter({playing}:{playing:boolean}) {
 const [peak,setPeak]=useState(-96)
 useEffect(()=>{
  if(!engine.master){setPeak(-96);return}
  const data=new Float32Array(engine.master.fftSize)
  const id=window.setInterval(()=>{
   engine.master.getFloatTimeDomainData(data)
   let highest=0
   for(const sample of data) highest=Math.max(highest,Math.abs(sample))
   setPeak(Math.max(-96,Math.round(20*Math.log10(highest))))
  },150)
  return()=>clearInterval(id)
 },[playing])
 return <span className="outputMeter" title="Browser audio output peak, measured after volume and peak protection">
  <span className="outputMeterTrack"><i style={{width:`${Math.max(0,(peak+60)*100/60)}%`}}/></span>
  <code>OUT {peak<=-96?'−∞':peak} dBFS</code>
 </span>
}
function readPresets():Record<string,Pedal[]> {try{return JSON.parse(localStorage.getItem('wavy-presets')??'{}')}catch{return {}}}
function App(){
 const initial=route()
 const [first]=useState(()=>effectFromRoute(initial.slug??'')??newPedal(identities[4]))
 const [page,setPage]=useState<Page>(initial.page),[chain,setChain]=useState<Pedal[]>([first]),[selected,setSelected]=useState(first.id)
 const [source,setSource]=useState('arpeggio'),[playing,setPlaying]=useState(false),[pending,setPending]=useState(false),[loop,setLoop]=useState(true)
 const [volume,setVolume]=useState(48),[dry,setDry]=useState(false),[bypass,setBypass]=useState(false),[match,setMatch]=useState(false)
 const [whole,setWhole]=useState(false),[error,setError]=useState(''),[fileName,setFileName]=useState(''),[parameter,setParameter]=useState('')
 const [slot,setSlot]=useState<'A'|'B'>('A'),[blind,setBlind]=useState(false),[saveName,setSaveName]=useState(''),[saved,setSaved]=useState(readPresets)
 const [lesson,setLesson]=useState(0),[menu,setMenu]=useState(false),[tapTime,setTapTime]=useState<number[]>([]),[division,setDivision]=useState(1)
 const [lessonOpen,setLessonOpen]=useState(false)
 const store=useRef<{A:Pedal[];B:Pedal[]}>({A:[first],B:[newPedal(identities[5])]})
 const liveParams=useRef({volume,dry,bypass,match})
 liveParams.current={volume,dry,bypass,match}
 const matchRef=useRef(1), upload=useRef<HTMLInputElement>(null), drag=useRef(''), busy=useRef(false)
 const workspace=useRef<HTMLElement>(null)
 const active=chain.find(p=>p.id===selected)??chain[0]
 const info=active?effects[active.type]:null
 const activeIdentity=active?identity(active):null
 const activeName=rigProfile(active?.hardware)?.label??activeIdentity?.[1]
 const selectedParam=info?.params.find(p=>p.key===parameter)
 const selectedLabel=blind?'Hidden':slot
 engine.state=()=>setPlaying(false)
 const changeChain=(next:Pedal[])=>{store.current[slot]=next;setChain(next);if(!next.some(p=>p.id===selected))setSelected(next[0]?.id??'')}
 const applyLevels=()=>{const l=liveParams.current;engine.levels(l.volume/100,l.dry||l.bypass,l.match?matchRef.current:1)}
 useEffect(()=>{if(engine.input)engine.sync(chain)},[chain])
 useEffect(()=>{if(page!=='effect'&&page!=='board'&&engine.sink){engine.stop();setPlaying(false)}},[page])
 useEffect(()=>{if(engine.input)applyLevels()},[volume,dry,bypass,match])
 useEffect(()=>{if(!match)return;const id=window.setInterval(()=>{if(engine.input)applyLevels()},100);return()=>clearInterval(id)},[match])
 useEffect(()=>{const onRoute=()=>{const {page,slug}=route();setPage(page);if(page==='effect'){const p=effectFromRoute(slug??'');if(p){setChain([p]);setSelected(p.id);store.current.A=[p];setSlot('A');setBlind(false)}}};window.addEventListener('hashchange',onRoute);return()=>window.removeEventListener('hashchange',onRoute)},[])
 function go(next:Page,slug=''){history.pushState(null,'',next==='home'?location.pathname:'#'+next+(slug?'/'+slug:''));setPage(next);if(desktop)workspace.current?.scrollTo(0,0);else window.scrollTo(0,0)}
 function openPedal(p:Pedal,slug:string){changeChain([p]);setSelected(p.id);setParameter('');setWhole(false);setDry(false);setBypass(false);setBlind(false);go('effect',slug)}
 function open(item:typeof identities[number]){openPedal(newPedal(item),item[1].toLowerCase())}
 async function play(key=source){
  if(busy.current)return
  busy.current=true;setPending(true);setError('')
  try{await engine.ready();engine.sync(chain);applyLevels();await engine.play(key,loop);setPlaying(Boolean(engine.sink))}
  catch(e){setError(e instanceof Error?e.message:String(e));setPlaying(false)}
  finally{busy.current=false;setPending(false)}
 }
 function pause(){engine.stop();setPlaying(false)}
 useEffect(()=>{
  if(!desktop||!['effect','board'].includes(page))return
  const handle=(event:KeyboardEvent)=>{
   if(event.repeat||event.altKey||event.metaKey||event.ctrlKey||
     (event.target instanceof HTMLElement&&event.target.closest('button,input,select,textarea,summary,a,[contenteditable]')))return
   if(event.code==='Space'){event.preventDefault();if(playing)pause();else void play()}
   if(event.key.toLowerCase()==='d')setDry(value=>!value)
   if(event.key.toLowerCase()==='b')setBypass(value=>!value)
  }
  window.addEventListener('keydown',handle)
  return()=>window.removeEventListener('keydown',handle)
 },[page,playing,source,chain,loop])
 function changeSource(key:string){setError('');if(key==='file'&&!engine.file){upload.current?.click();return}setSource(key);if(playing){if(key==='live'){pause()}else void play(key)}}
 async function importFile(file?:File){if(!file)return;setError('');try{
  await engine.ready();engine.file=await engine.ctx!.decodeAudioData(await file.arrayBuffer());engine.pausedAt=0;setFileName(file.name);setSource('file');if(playing)await play('file')
 }catch{setError('This browser could not decode the selected audio file.')}}
 function param(key:string,value:number){if(!active)return;changeChain(chain.map(p=>p.id===active.id?{...p,params:{...p.params,[key]:value}}:p));setParameter(key)}
 function pedalToggle(id:string){changeChain(chain.map(p=>p.id===id?{...p,on:!p.on}:p))}
 function move(from:string,to:string){if(!from||from===to)return;const i=chain.findIndex(p=>p.id===from),j=chain.findIndex(p=>p.id===to);if(i<0||j<0)return;const copy=[...chain];copy.splice(j,0,copy.splice(i,1)[0]);changeChain(copy)}
 function switchSlot(value:'A'|'B'){if(value===slot)return;store.current[slot]=chain;const next=store.current[value];setSlot(value);setChain(next);setSelected(next[0]?.id??'');setParameter('')}
 function tapTempo(){
  const now=performance.now(),recent=tapTime.length&&now-tapTime.at(-1)!<2200?[...tapTime.slice(-3),now]:[now]
  setTapTime(recent)
  if(recent.length>1)param('time',Math.max(25,Math.min(1600,Math.round((now-recent[0])/(recent.length-1)*division))))
 }
 function loadChain(next:Pedal[],compare=false){
  if(compare)store.current[slot==='A'?'B':'A']=next.map(p=>({...p,id:make(p.type).id})).reverse()
  changeChain(next);setSelected(next[0]?.id??'');setParameter('');setWhole(true);setBypass(false);setDry(false);go('board')
 }
 function loadRecipe(recipe:Recipe[],compare=false){loadChain(recipe.map(([type,params,on=true])=>({...make(type,params),on})),compare)}
 function loadRobbers(){
  setBlind(false);setLessonOpen(false);setMenu(false);setDivision(0.75);setTapTime([])
  loadChain(robbersBoard.map(makeRigPedal))
 }
 function tryRigPedal(profile:typeof robbersBoard[number]){
  if(profile.recipe[0]==='delay'){setDivision(0.75);setTapTime([])}
  openPedal({...makeRigPedal(profile),on:true},'rig-'+profile.key)
 }
 function startLesson(index:number){const l=lessons[index];setLesson(index);changeSource(l.source);loadRecipe(l.chain,index===6);setLessonOpen(true)}
 async function looper(command:string){if(!active)return;if(command==='record'&&!playing)await play();engine.command(active.id,command)}
 const transport=<section className="transport block" aria-label="Playback"><div className="transportSource">
  <button className="playButton" aria-label={playing?'Pause':'Play'} disabled={pending} onClick={()=>playing?pause():void play()}>{playing?<Pause size={19} fill="currentColor"/>:<Play size={19} fill="currentColor"/>}</button>
  <label className="sourceField"><span>Sound source</span><select aria-label="Audio source" value={source} onChange={e=>changeSource(e.target.value)}>{sources.map(([key,name])=><option value={key} key={key}>{key==='file'&&fileName?fileName:name}</option>)}</select></label>
  <button className="iconButton" title="Upload audio" aria-label="Upload audio" onClick={()=>upload.current?.click()}><Upload size={17}/></button>
  <button className={'iconButton '+(loop?'selected':'')} title="Loop source" aria-label="Loop source" aria-pressed={loop} disabled={source==='live'} onClick={()=>{engine.setLoop(!loop);setLoop(!loop)}}><Repeat size={17}/></button>
  </div><div className="transportControls"><div className="segments" aria-label="Dry wet comparison"><button className={dry?'selected':''} aria-pressed={dry} onClick={()=>setDry(true)}>Dry</button><button className={!dry?'selected':''} aria-pressed={!dry} onClick={()=>setDry(false)}>Wet</button></div>
  <button className={bypass?'selected':''} aria-label="Global bypass" aria-pressed={bypass} onClick={()=>setBypass(!bypass)}>Bypass</button>
  <button className={match?'selected':''} title="Approximate RMS output level matching" aria-pressed={match} onClick={()=>setMatch(!match)}>Match level</button>
  <label className="volume"><Volume2 size={16}/><input type="range" min="0" max="100" value={volume} aria-label="Volume" onChange={e=>setVolume(+e.target.value)}/></label><OutputMeter playing={playing}/></div>
  {(!desktop||source==='live')&&<small className="sourceNote">{['note','chord','arpeggio','riff','bass'].includes(source)?'Original synthesized instrument':source==='live'?'Use headphones with live input. Playback starts only after you press Play.':source==='file'?'Audio stays in this browser.':'Laboratory oscillator'}</small>}
  {desktop&&<small className="desktopKeys"><kbd>Space</kbd> Play / pause <kbd>D</kbd> Dry / wet <kbd>B</kbd> Bypass</small>}{error&&<p className="error" role="alert">{error}</p>}
 </section>
 return <>{desktop?<DesktopSidebar page={page} active={activeIdentity?.[1]} open={open} go={go}/>:<header className="siteHeader"><div className="headerInner"><a className="wordmark" href="#" onClick={e=>{e.preventDefault();go('home')}}><svg viewBox="0 0 30 20" width="30" height="20" aria-hidden="true"><path d="M2 7q5-7 12 0t14 0M2 14q5-7 12 0t14 0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></svg>wavy things<span>.</span></a><nav aria-label="Main navigation"><button className={page==='home'||page==='effect'?'current':''} onClick={()=>go('home')}>Effects</button><button className={page==='lessons'?'current':''} onClick={()=>go('lessons')}>Lessons</button><button className={page==='board'?'current':''} onClick={()=>go('board')}>Pedalboard</button></nav><button className="collectionLink" onClick={()=>go('collection')}>My Pedalboard <ArrowRight size={14}/></button></div></header>}
 <main className={'wrap page-'+page} ref={workspace}>
 <input ref={upload} type="file" accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a,.aif,.aiff" hidden onChange={e=>{void importFile(e.target.files?.[0]);e.target.value=''}}/>
 {page==='home'&&<Home open={open} go={go}/>}
 {(page==='effect'||page==='board')&&<>
  {desktop?<header className="studioTitle"><h1>{page==='effect'?activeName:'Pedalboard'}</h1>{page==='effect'&&<span>{activeIdentity?.[2]}</span>}</header>:page==='effect'&&activeIdentity?<div className="effectIntro"><button className="plain back" onClick={()=>go('home')}><ArrowLeft size={15}/> All effects</button><p className="eyebrow">{activeIdentity[2]} / {info?.family}</p><h1>{activeName}<em>.</em></h1><p>{info?.intro}</p>{activeIdentity[1]==='Drift'&&<p className="fishCaption">Two fish, two voices. One swims straight ahead while the other drifts in time.</p>}</div>:<div className="effectIntro"><p className="eyebrow">Build a signal chain</p><h1>Pedalboard<em>.</em></h1><p>Connect effects, listen to the chain, and hear what changes when you swap their order.</p></div>}
  {lessonOpen&&page==='board'&&<section className="lessonActive"><button className="iconButton" aria-label="Close lesson" onClick={()=>setLessonOpen(false)}><X size={16}/></button><p className="eyebrow">Listening experiment</p><h2>{lessons[lesson].title}</h2><p>{lessons[lesson].experiment}</p><details><summary>What to listen for</summary><p>{lessons[lesson].outcome}</p><p>{lessons[lesson].math}</p><strong>{lessons[lesson].takeaway}</strong></details></section>}
  {!desktop&&<div className="sectionLabel"><span>01</span><h2>Listen</h2></div>}{transport}
  {page==='board'&&<section className="board block"><div className="sectionTop"><div><h2>Signal chain</h2></div><div className="boardTools"><div className="segments"><button onClick={()=>switchSlot('A')} className={selectedLabel==='A'?'selected':''} aria-label="Load chain A">A</button><button onClick={()=>switchSlot('B')} className={selectedLabel==='B'?'selected':''} aria-label="Load chain B">B</button></div><button onClick={()=>{if(!blind)switchSlot(Math.random()<.5?'A':'B');setBlind(!blind)}} title={blind?'Reveal chain':'Hide active chain'} aria-label={blind?'Reveal chain':'Blind comparison'}>{blind?<EyeOff size={16}/>:<Eye size={16}/>}</button><button onClick={()=>setMenu(!menu)}><Plus size={16}/> Add effect</button></div></div>
  {menu&&<div className="addMenu">{identities.map(item=><button key={item[1]} onClick={()=>{const p=newPedal(item);changeChain([...chain,p]);setSelected(p.id);setMenu(false);setParameter('')}}>{item[1]} · {item[2]}</button>)}</div>}
  {blind?<p className="blindNote">Chain hidden. Play A and B to compare by ear, then reveal.</p>:<div className="patch"><span className="endpoint">IN</span>{chain.map((p,i)=>{const item=identity(p),name=rigProfile(p.hardware)?.label??item[1];return <div key={p.id} className="patchItem" draggable onDragStart={e=>{drag.current=p.id;e.dataTransfer.setData('text/plain',p.id)}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();move(e.dataTransfer.getData('text/plain')||drag.current,p.id)}} style={{'--inkwash':item[4]} as React.CSSProperties}><button className={'boardPedal '+(active?.id===p.id?'picked':'')} onClick={()=>{setSelected(p.id);setParameter('')}}><i className={p.on?'led on':'led'}/><Mascot name={item[1]}/><strong>{name}</strong><small>{item[2]}</small></button><div className="patchActions"><button aria-label={'Move '+name+' left'} disabled={!i} onClick={()=>move(p.id,chain[i-1].id)}><ArrowLeft size={13}/></button><button aria-label={'Bypass '+name} aria-pressed={!p.on} onClick={()=>pedalToggle(p.id)}>{p.on?'On':'Off'}</button><button aria-label={'Move '+name+' right'} disabled={i===chain.length-1} onClick={()=>move(p.id,chain[i+1].id)}><ArrowRight size={13}/></button><button aria-label={'Remove '+name} onClick={()=>changeChain(chain.filter(x=>x.id!==p.id))}><X size={13}/></button></div></div>})}<span className="endpoint">OUT</span></div>}
  <div className="saveRow"><button onClick={loadRobbers}>Load {robbersBoardName}</button><input placeholder="Name your preset" aria-label="Preset name" maxLength={45} value={saveName} onChange={e=>setSaveName(e.target.value)}/><button disabled={!saveName.trim()} onClick={()=>{const next={...saved,[saveName.trim()]:chain};try{localStorage.setItem('wavy-presets',JSON.stringify(next));setSaved(next);setSaveName('')}catch{setError('Local storage is unavailable.')}}}><Save size={15}/> Save</button><select aria-label="Load saved preset" value="" onChange={e=>{const p=saved[e.target.value];if(p)changeChain(p.map(x=>({...x,id:make(x.type).id})))}}><option value="">Load saved preset</option>{Object.keys(saved).map(n=><option key={n} value={n}>{n}</option>)}</select></div></section>}
  {!blind&&active&&info&&activeIdentity&&<>{!desktop&&<div className="sectionLabel"><span>02</span><h2>Play</h2></div>}
   <section className="effectLayout" style={{'--inkwash':activeIdentity[4]} as React.CSSProperties}>
    <div className="faceplate" style={{'--inkwash':activeIdentity[4]} as React.CSSProperties}><div className="faceHead"><div><span>{activeIdentity[2]}</span><h2>{activeName}</h2><small>wavy things.</small></div><Mascot name={activeIdentity[1]} engine={engine} pedal={active}/></div>
    <div className="knobs">{info.params.filter(p=>!p.options).map(p=><Knob key={p.key} p={p} value={active.params[p.key]} onChange={v=>param(p.key,v)} onFocus={()=>setParameter(p.key)}/>)}</div>
    <div className="faceBottom"><div className="faceSelects">{info.params.filter(p=>p.options).map(p=><Knob key={p.key} p={p} value={active.params[p.key]} onChange={v=>param(p.key,v)} onFocus={()=>setParameter(p.key)}/>)}{active.type==='delay'&&<><button onClick={tapTempo}>Tap tempo</button><select aria-label="Tempo subdivision" value={division} onChange={e=>setDivision(+e.target.value)}><option value={1}>Quarter</option><option value={0.75}>Dotted eighth</option><option value={0.5}>Eighth</option><option value={0.25}>Sixteenth</option></select></>}</div><button className="footswitch" onClick={()=>pedalToggle(active.id)} aria-label="Pedal bypass" aria-pressed={!active.on}><i className={active.on?'led on':'led'}/><span/>{active.on?'On':'Bypassed'}</button></div>
    {active.type==='looper'&&<div className="looperActions">{['Record','Play','Overdub','Stop','Undo','Clear'].map(cmd=><button key={cmd} onClick={()=>void looper(cmd.toLowerCase())}>{cmd}</button>)}</div>}</div>
    <aside className="fieldNote"><p className="eyebrow">Listening notes</p><h3>{selectedParam?.label??'Try this'}</h3><p>{activeIdentity[1]==='Drift'&&selectedParam?({rate:'How fast do they swim? ',depth:'How far do they drift? ',mix:'How much of each voice do you hear? '} as Record<string,string>)[selectedParam.key]??'':''}{selectedParam?.hint??info.listen}</p>{selectedParam&&<p className="parameterMath">{selectedParam.math}</p>}{activeIdentity[1]==='Drift'&&<figure className="fishDiagram" aria-label="Conceptual dry and delayed signal paths"><svg viewBox="0 0 320 72" aria-hidden="true"><path d="M22 36h28m0 0c18 0 15-23 38-23h140c23 0 20 23 39 23h31" fill="none" stroke="#ad573c" strokeWidth="2"/><path d="M50 36c18 0 15 23 38 23h140c23 0 20-23 39-23" fill="none" stroke="#48707b" strokeWidth="2" strokeDasharray="4 4"/><circle cx="50" cy="36" r="3" fill="#574739"/><circle cx="267" cy="36" r="3" fill="#574739"/><text x="160" y="32" textAnchor="middle">DRY VOICE</text><text x="160" y="52" textAnchor="middle">DELAYED VOICE</text></svg><figcaption>Both voices meet at the Mix knob.</figcaption></figure>}<Headphones className="noteIcon" size={24}/></aside>
   </section>
   {!desktop&&<div className="sectionLabel"><span>03</span><h2>Understand</h2></div>}</>}
  {!blind&&<div className="analysisPanel">
   <Scope engine={engine} chain={chain} pedal={active} source={source} playing={playing} whole={whole} onWhole={setWhole} matchRef={matchRef}/>
   {info&&<section className="understand"><details><summary>Look at the mathematics <ChevronDown size={15}/></summary><Equation eq={info.eq}/><p>{info.math}</p></details><details><summary>Inside the hardware <ChevronDown size={15}/></summary><p>{info.hardware}</p></details></section>}
  </div>}
  {page==='board'&&<section className="recipes"><p className="eyebrow">Tone recipes</p><h2>Style studies</h2><p>Artist-inspired sounds played with original examples.</p>
   <div className="recipeGrid">{presets.map(p=><article key={p.name}><small>{p.artist}</small><h3>{p.name}</h3><p>{p.description}</p><button onClick={()=>loadRecipe(p.chain)}>Load chain <ArrowRight size={14}/></button></article>)}</div>
   <h3>Compare pedal order</h3><div className="orderExamples">{([['drive','reverb'],['compressor','drive'],['chorus','delay'],['reverb','looper']] as [Effect,Effect][]).map(([a,b])=><button key={a} onClick={()=>loadRecipe([[a,{}],[b,{}]],true)}>{effects[a].name} ↔ {effects[b].name}</button>)}</div>
  </section>}
 </>}
 {page==='lessons'&&<section className="reading"><p className="eyebrow">Exercises for your ears</p><h1>Listening lessons<em>.</em></h1><p>Each experiment pairs a sound to listen for with a way to see it.</p><div className="lessonList">{lessons.map((l,i)=><article key={l.title}><div><small>Lesson {String(i+1).padStart(2,'0')}</small><h2>{l.title}</h2><p>{l.experiment}</p></div><button onClick={()=>startLesson(i)}>Try it <ArrowRight size={15}/></button></article>)}</div></section>}
 {page==='collection'&&<section className="reading rigGuide">
  <h1>My Pedalboard</h1>
  <div className="rigPreset">
   <h2>{robbersBoardName}</h2>
   <p>A Robbers-inspired intro tone with light breakup, slow chorus, dotted-eighth echoes, and a hall tail. Listen on the clean guitar arpeggio or play your Telecaster through Live input.</p>
   <button className="primary" onClick={loadRobbers}>Load {robbersBoardName} <ArrowRight size={15}/></button>
  </div>
  <h2>Signal order and starting settings</h2>
  <p>Start at the Telecaster’s neck pickup and wire the pedals in this order. Run the RC-1 output to a clean amp or your Scarlett Solo’s instrument input.</p>
  <ol className="rigSteps">
   {robbersBoard.map((profile)=><li key={profile.key}>
    <div><h3>{profile.name}</h3><p>{profile.settings}</p></div>
    <button onClick={()=>tryRigPedal(profile)}>Try {profile.label} <ArrowRight size={15}/></button>
   </li>)}
  </ol>
  <p>The virtual pedals approximate each effect family. The settings above are starting points for the physical controls.</p>
  <button onClick={()=>{changeSource('live');go('board')}}><Mic size={16}/> Set up live input</button>
 </section>}
 </main>{!desktop&&<footer><span>wavy things.</span><span>A playful playground for curious ears.</span><button className="plain" onClick={()=>go('home')}>Back to effects <ArrowUp size={14}/></button></footer>}</>
}
const root=document.getElementById('root')!
if(desktop){root.classList.add('desktopShell');document.title='Wavy Things'}
createRoot(root).render(<App/>)
