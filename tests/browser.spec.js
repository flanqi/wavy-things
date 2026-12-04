import {test,expect} from '@playwright/test'
test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{
  window.lab={analysers:[],starts:0,ctx:null}
  const analyse=AudioContext.prototype.createAnalyser
  AudioContext.prototype.createAnalyser=function(){
   const node=analyse.call(this)
   window.lab.analysers.push(node);window.lab.ctx=this
   return node
  }
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args){window.lab.starts++;return start.apply(this,args)}
 })
})
test('Drift plays through a real worklet, updates without restarting, bypasses and measures FFT',async({page})=>{
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('/');await page.getByRole('button',{name:'Start with chorus'}).click()
 await expect(page.getByRole('heading',{name:'Drift.',exact:true})).toBeVisible()
 expect(await page.evaluate(()=>window.lab.starts)).toBe(0)
 await page.getByRole('combobox',{name:'Audio source'}).selectOption('sine')
 await page.getByRole('button',{name:'Play',exact:true}).click()
 await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible()
 await expect(page.getByText('Live DSP',{exact:true})).toBeVisible()
 const measure=()=>page.evaluate(()=>{
  const [input,output,master]=window.lab.analysers
  const get=(node)=>{const data=new Float32Array(4096);node.getFloatTimeDomainData(data);return data}
  const a=get(input),b=get(output),c=get(master),f=new Float32Array(output.frequencyBinCount);output.getFloatFrequencyData(f)
  return {distance:a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length, peak:Math.max(...c.map(Math.abs)), fftHz:f.indexOf(Math.max(...f))*window.lab.ctx.sampleRate/4096,starts:window.lab.starts}
 })
 await expect.poll(async()=> (await measure()).distance).toBeGreaterThan(.015)
 await page.getByRole('slider',{name:'Mix'}).press('Home')
 await expect.poll(async()=> (await measure()).distance).toBeLessThan(.004)
 await page.getByRole('slider',{name:'Mix'}).press('End')
 await expect.poll(async()=> (await measure()).distance).toBeGreaterThan(.05)
 const m=await measure()
 expect(m.starts).toBe(1);expect(m.peak).toBeGreaterThan(.005);expect(m.peak).toBeLessThan(.60);expect(Math.abs(m.fftHz-220)).toBeLessThan(13)
 await page.getByRole('button',{name:'Pedal bypass'}).click()
 await expect.poll(async()=> (await measure()).distance).toBeLessThan(.004)
 await page.getByRole('button',{name:'FFT',exact:true}).click()
 await expect(page.getByText('Frequency spectrum',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Freeze plots'}).click()
 await expect(page.getByText('Frozen',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Spectrogram',exact:true}).click()
 await expect(page.getByLabel('Output signal plot')).toBeVisible()
 await page.getByRole('button',{name:'Pause',exact:true}).click()
 expect(errors).toEqual([])
})
test('pedalboard reorders effects and persists saved presets',async({page})=>{
 await page.goto('/#board')
 await page.getByRole('button',{name:'Add effect'}).click()
 await page.getByRole('button',{name:'Bloom · Reverb'}).click()
 await expect(page.locator('.boardPedal strong')).toHaveText(['Drift','Bloom'])
 await page.getByRole('button',{name:'Move Bloom left'}).click()
 await expect(page.locator('.boardPedal strong')).toHaveText(['Bloom','Drift'])
 await page.getByRole('textbox',{name:'Preset name'}).fill('Cloud test')
 await page.getByRole('button',{name:'Save',exact:true}).click()
 await page.reload()
 await page.getByRole('combobox',{name:'Load saved preset'}).selectOption({label:'Cloud test'})
 await expect(page.locator('.boardPedal strong')).toHaveText(['Bloom','Drift'])
 await page.getByRole('button',{name:'Bypass Bloom'}).click()
 await expect(page.getByRole('button',{name:'Bypass Bloom'})).toHaveAttribute('aria-pressed','true')
})
test('the Robbers board loads the owned pedals in order and supports individual auditions',async({page})=>{
 await page.goto('/#collection')
 await page.getByRole('button',{name:'Try BOSS Distortion',exact:true}).click()
 await expect(page.getByRole('heading',{level:1,name:'BOSS Distortion.'})).toBeVisible()
 await expect(page.getByRole('button',{name:'Pedal bypass'})).toHaveAttribute('aria-pressed','false')
 await page.reload()
 await expect(page.getByRole('heading',{level:1,name:'BOSS Distortion.'})).toBeVisible()

 await page.goto('/#collection')
 await page.getByRole('button',{name:'Load Robbers · My Pedalboard'}).click()
 await expect(page.locator('.boardPedal strong')).toHaveText([
  'Dyna-ssoR','JAM Overdrive','BOSS Distortion','WaterFall','Delay Llama Xtreme','BOSS Reverb','BOSS RC-1'
 ])
 await expect(page.getByRole('button',{name:'Bypass BOSS Distortion'})).toHaveAttribute('aria-pressed','true')
 await page.locator('.boardPedal').filter({hasText:'Delay Llama Xtreme'}).click()
 await expect(page.getByRole('slider',{name:'Time',exact:true})).toHaveValue('450')
 await expect(page.getByRole('combobox',{name:'Tempo subdivision'})).toHaveValue('0.75')
})
test('homepage, all effects and pedalboard fit mobile width',async({page})=>{
 test.setTimeout(60000)
 await page.setViewportSize({width:360,height:790})
 await page.goto('/')
 const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)
 expect(await fits()).toBe(true)
 const slugs=['squish','crunch','rough','fluff','drift','wobble','echo','bloom','blink','swirl','chomp','again']
 for(const slug of slugs){
  await page.evaluate(slug=>{location.hash='effect/'+slug},slug)
  await expect(page.locator('.effectIntro h1')).toHaveText(new RegExp(slug,'i'))
  expect(await fits(),slug).toBe(true)
 }
 await page.getByRole('button',{name:'Pedalboard',exact:true}).click()
 expect(await fits()).toBe(true)
})
