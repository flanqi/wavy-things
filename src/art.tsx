import React,{useEffect,useId,useRef} from 'react'
import type {Engine} from './audio'
import type {Pedal} from './content'

const ink='#36352d', cream='#f7efdc', rust='#c76b50'
function Eye({x,y}:{x:number;y:number}){return <g><circle cx={x} cy={y} r="5.2" fill={cream}/><circle cx={x+1.5} cy={y+.2} r="2.35" fill={ink} stroke="none"/></g>}
function Spark({x,y,s=7}:{x:number;y:number;s?:number}){return <path d={`M${x-s} ${y}h${s*2}M${x} ${y-s}v${s*2}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>}
function Fish({color='#c97558',stripe='#f1b875',flip=false}:{color?:string;stripe?:string;flip?:boolean}){
 return <g transform={flip?'translate(160 0) scale(-1 1)':undefined} stroke={ink} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
  <path d="M62 45Q64 28 89 20Q100 29 103 45M65 71Q72 87 94 86L96 75" fill={stripe}/>
  <path d="M36 56Q19 33 7 38Q10 50 22 60Q10 65 8 81Q24 80 37 67" fill={stripe}/>
  <path d="M31 61Q50 38 85 39Q121 39 141 61Q129 82 91 83Q51 84 31 61Z" fill={color}/>
  <path d="M59 46Q49 64 62 78M77 42Q66 63 80 81M94 42Q83 63 98 81" stroke={stripe} strokeWidth="5" fill="none"/>
  <path d="M112 47Q105 62 114 74M123 69q6 3 12-1M101 66q-7 3-12 0" fill="none"/>
  <Eye x={124} y={57}/>
  <path d="M43 59l3-3m-2 9 2-2m63-8 1-2" stroke={cream} strokeWidth="1.25"/>
 </g>
}
const shapes:Record<string,React.ReactNode>={
 Drift:<><g transform="translate(5 0) scale(.72)"><Fish/></g><g className="moving" transform="translate(48 44) scale(.68)"><Fish color="#709ca8" stripe="#c2d9ca" flip/></g><Spark x={144} y={24}/><path d="M14 94q10-8 20 0t20 0M124 92q8-6 16 0t16 0" fill="none" opacity=".5"/></>,
 Wobble:<><path d="M48 57C45 16 117 14 121 56Q112 68 101 61Q91 72 79 62Q66 70 58 61Q52 64 48 57Z" fill="#d793a3"/><g fill="none" strokeWidth="2.5"><path d="M62 65q-10 13 0 23t-1 14M76 66q8 9 0 19t3 17M94 66q-9 12 2 22t0 13M108 65q10 10 0 21"/></g><path d="M58 43q10-13 27-13" stroke={cream} fill="none" strokeWidth="4"/><Eye x={77} y={49}/><Eye x={99} y={49}/><path d="M84 56q5 5 9 0" fill="none"/><Spark x={133} y={47}/><Spark x={32} y={78}/></>,
 Crunch:<><path d="M77 97Q42 100 39 74Q35 54 51 38Q50 57 63 57Q66 41 65 32Q65 17 85 10Q77 30 91 41Q95 50 99 52Q105 44 106 32Q128 53 124 75Q120 96 97 98Z" fill="#c86c4f"/><path d="M83 95Q64 96 61 78Q59 68 69 61Q71 76 79 74Q89 61 83 51Q109 68 107 81Q103 95 83 95Z" fill="#eab96a" stroke="none"/><Eye x={71} y={70}/><Eye x={95} y={69}/><path d="M79 80q6 7 12-1M56 98l-5 7m53-8 7 7" fill="none"/><Spark x={31} y={52}/><Spark x={137} y={27}/></>,
 Rough:<><path d="M41 89L27 65l22-15-8-26 29 13 14-24 17 24 32-6-7 23 20 19-28 7-5 19-26-5-24 6z" fill="#8e76a7"/><path d="M65 44l14 8m30-13-11 11" strokeWidth="3.5"/><Eye x={72} y={61}/><Eye x={100} y={58}/><path d="M67 77q18 11 36-5q-5 18-19 18z" fill={cream}/><path d="M77 80v5m13-5 3 4" fill="none"/><Spark x={27} y={31}/></>,
 Fluff:<><path d="M45 93l-9-7 5-8-12-3 6-10-9-7 13-8-3-13 15 1 2-14 14 7 10-12 12 11 12-7 6 12 17-2-4 13 13 6-6 10 9 8-13 8-1 13-16-3-11 10-14-8-15 7-10-8z" fill="#c38c47"/><path d="M47 60l10-8m2-11 5 7m41 26 8 4m0-25 7 6m-62 20 4-5" fill="none" opacity=".5"/><Eye x={71} y={60}/><Eye x={96} y={61}/><path d="M80 74q4-5 11 0m-44 19-10 7m75-6 13 6" fill="none"/><Spark x={140} y={45}/></>,
 Squish:<><path d="M31 87Q50 75 57 59Q62 54 68 58l-2-15 11 5 3-15 13 7Q108 20 126 30Q143 35 144 49Q143 62 120 64L113 82l10 12-17 3-8-8-17 4-6 8H60l2-12Q47 101 31 87Z" fill="#8ba079"/><path d="M86 85q16 0 21-17l10 1-6 15 6 10-12 2-7-9-15 4z" fill="#bcc68a" stroke="none"/><Eye x={123} y={45}/><path d="M130 55q5 1 10-2M68 74l3-5m7 4 3-4m13 1 3-3" fill="none"/><path d="M20 60h21m-17 8h9m-7 10h8" fill="none" opacity=".55"/></>,
 Echo:<><g opacity=".22" transform="translate(-37 9)"><path d="M51 89V67l17-12 2-21 7-15 8 10 12-10 4 19 16 9-1 12-17 6-3 24H85v11h-8l-4-12h-8l-6 9h-8z" fill="#997b43"/></g><g opacity=".35" transform="translate(-19 5)"><path d="M51 89V67l17-12 2-21 7-15 8 10 12-10 4 19 16 9-1 12-17 6-3 24H85v11h-8l-4-12h-8l-6 9h-8z" fill="#997b43"/></g><path d="M51 89V69q3-9 17-12l2-21 7-17 8 12 12-12 4 19 16 9-1 12-17 6-3 24H85v11h-8l-4-12h-8l-6 9h-8z" fill="#f2dfb4"/><path d="M52 71q12 2 27-5v14q-16 7-27 3z" fill={rust}/><Eye x={98} y={48}/><path d="M108 56q4 2 8-1m7-18 11-6m-10 14 17-2m-15 10 8 3" fill="none"/><Spark x={132} y={75}/></>,
 Bloom:<><circle cx="106" cy="35" r="19" fill="#e6ba67"/><path d="M14 87l38-48 27 37 26-23 41 34v12H14Z" fill="#728c75"/><path d="M19 88l33-43 8 11-9-1-8 7 1-6zM91 67l14-13 12 10-10-1-4 4z" fill={cream} stroke="none"/><path d="M14 89q24-8 48-2t44-1 40 3v12H14z" fill="#c1c88d"/><path d="M93 78q-19 5-4 11t-22 10" fill="none" stroke="#e8e5ca" strokeWidth="4"/><Spark x={66} y={27}/><Spark x={134} y={35}/></>,
 Blink:<><circle cx="105" cy="73" r="29" fill="#f1d77d" stroke="none" opacity=".55"/><path d="M79 64Q55 52 59 36Q68 20 88 53Q93 21 109 28Q125 40 95 61" fill="#f7e8bc"/><ellipse cx="96" cy="71" rx="24" ry="13" transform="rotate(17 96 71)" fill="#aa8843"/><path d="M101 61q15 4 17 13t-20 9z" fill="#f4d465"/><circle cx="77" cy="64" r="13" fill="#52664d"/><Eye x={72} y={62}/><path d="M69 54q-10-16-17-8m24 7q-6-16-1-20" fill="none"/><Spark x={130} y={52}/><Spark x={132} y={89}/><Spark x={43} y={83}/></>,
 Swirl:<><path d="M78 53Q58 15 78 11Q99 7 90 48Q123 20 134 42Q144 61 101 62Q143 73 132 92Q120 111 95 79Q103 111 82 110Q58 107 73 77Q44 105 30 83Q21 65 62 64Q21 53 31 34Q49 17 72 51Z" fill="#a984b7"/><path d="M84 48q23 1 17 22q-5 17-23 12q-16-6-12-23q2-11 18-11z" fill="#dfaa68"/><path d="M84 56q12 1 9 10q-2 8-11 6t-4-9q2-3 5-1" fill="none"/><Spark x={139} y={24}/><Spark x={24} y={98}/></>,
 Chomp:<><path d="M47 73q-23 1-22-15q1-10 10-10q10 1 9 9q-2 5-8 2" fill="none" stroke="#677e4f" strokeWidth="8"/><path d="M41 77q-1-26 26-31l11-8 7 7 10-7 5 8 9-4q10-12 23-2q11 9 8 19q-5 12-23 15l-10 10 11 8h-16l-10-10-20 1-9 12H48l10-9Q46 86 41 77Z" fill="#94aa69"/><path d="M115 64q15 2 23-7m-76 5 3-4m10 3 3-4m10 3 3-4" fill="none"/><circle cx="118" cy="51" r="10" fill="#c3c67f"/><Eye x={120} y={50}/><path d="M136 65q11 7 17-3" stroke={rust} fill="none"/><Spark x={38} y={29}/></>,
 Again:<><path d="M121 67q8-36-23-47Q67 9 45 34Q24 62 43 88q19 25 51 13q18-7 22-22l-12-6q-5 17-26 18q-23 0-30-20q-8-21 10-35q19-14 38-2q14 10 7 28z" fill="#7d996f"/><path d="M101 58q-10 0-10 9q2 11 19 13q16-4 18-15q1-8-7-11z" fill="#a5b582"/><Eye x={117} y={64}/><path d="M99 72l9 3m-72-9 10-1m-7 12 9-4m-3 13 8-7m0 14 6-8m4 13 5-10m5 13 4-11" fill="none"/><Spark x={76} y={59}/><Spark x={137} y={88}/></>
}
export function Mascot({name,engine,pedal}:{name:string;engine?:Engine;pedal?:Pedal}){
 const ref=useRef<SVGSVGElement>(null)
 useEffect(()=>{
  if(!engine||!pedal||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const id=window.setInterval(()=>{
   const meter=engine.entries.get(pedal.id)?.meter
   const art=ref.current
   if(!art)return
   const live=Boolean(meter&&pedal.on&&engine.sink)
   const amount=live?(meter?.mod??0):0
   art.style.setProperty('--motion-y',`${amount*(pedal.params.depth??4)*1.2}px`)
   art.style.setProperty('--squish',String(live&&pedal.type==='compressor'?Math.max(.72,1+(meter?.reduction??0)/80):1))
   art.style.setProperty('--glow',String(live&&pedal.type==='tremolo'?.75-amount*(pedal.params.depth/240):1))
   const progress=meter?.length?(meter.pos??0)/meter.length:0
   art.style.setProperty('--turn',`${live&&pedal.type==='looper'?progress*360:live&&pedal.type==='phaser'?amount*15:0}deg`)
  },70)
  return ()=>clearInterval(id)
 },[engine,pedal])
 return <svg ref={ref} className={'mascot art-'+name.toLowerCase()} viewBox="0 0 160 112" aria-hidden="true"><g className="character" stroke={ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" color={ink}>{shapes[name]}</g></svg>
}
export function HeroArt(){
 const id=useId()
 return <svg className="heroDrawing" viewBox="0 0 680 408" role="img" aria-label="Two illustrated fish follow different paths through an ocean of sound waves">
  <defs><pattern id={id} width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.1" r=".7" fill="#496571" opacity=".23"/><circle cx="4.8" cy="4.1" r=".35" fill="#f8efd8" opacity=".65"/></pattern></defs>
  <rect width="680" height="408" fill="#9bbbc0"/>
  <rect width="680" height="408" fill={`url(#${id})`}/>
  <path d="M0 279q64-42 128-5t128 0 128-9 128 6 168-37v174H0Z" fill="#8dabb2" opacity=".52"/>
  <path d="M0 315q85-33 146 0t130-1 129 3 137-2 138-27v120H0Z" fill="#769ca7" opacity=".43"/>
  <g fill="none" stroke="#3d6472" strokeWidth="1.4" opacity=".66"><path d="M14 302q36-13 75 0m-43 17q35-8 61 3m424-9q25-14 75-4m-36-37q41-12 86 0m-77 84q39-12 68 1M14 367q25-5 53 1m139-44q35 18 68-2m66 36q40 11 68-3"/></g>
  <g color="#f9ecd3"><Spark x={95} y={108} s={12}/><Spark x={535} y={87} s={10}/><Spark x={600} y={193} s={13}/><Spark x={177} y={238} s={10}/><Spark x={466} y={291} s={8}/><Spark x={368} y={64} s={7}/></g>
  <g fill="none" stroke="#f4ebd4" strokeWidth="1.7"><circle cx="511" cy="159" r="7"/><circle cx="531" cy="143" r="4"/><circle cx="142" cy="300" r="6"/><circle cx="126" cy="281" r="3"/><circle cx="572" cy="122" r="4"/></g>
  <path d="M-19 212C73 223 85 156 165 163S311 224 375 187s126-74 192-42 95 22 122 1" fill="none" stroke="#fcf0d6" strokeWidth="2" strokeDasharray="4 7" strokeLinecap="round"/>
  <path d="M-7 248c85-34 128 43 206 35s120-64 198-58 160 60 288 11" fill="none" stroke="#395e6b" strokeWidth="1.4" strokeDasharray="4 7" opacity=".69"/>
  <g transform="translate(154 67) rotate(-9 162 94) scale(2.17)"><Fish color="#c97456" stripe="#efb782"/></g>
  <g transform="translate(260 177) rotate(8 140 87) scale(1.88)"><Fish color="#6c95a4" stripe="#bed2bf" flip/></g>
  <g fill="#354b50" fontFamily="IBM Plex Mono,monospace" fontSize="12" letterSpacing="1.7"><text x="25" y="33">FIG. 01</text><text x="655" y="381" textAnchor="end">ONE SOUND, TWO VOICES</text></g>
  <path d="M25 49h50m530 306h50" stroke="#476269" opacity=".65"/>
 </svg>
}
