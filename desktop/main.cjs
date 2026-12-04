const {app,BrowserWindow,Menu,dialog,net,protocol,session}=require('electron')
const path=require('node:path')
const {pathToFileURL}=require('node:url')

const appHost='studio'
const webRoot=path.resolve(__dirname,'../dist')
protocol.registerSchemesAsPrivileged([{
  scheme:'wavy',
  privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}
}])

function isAppUrl(value) {
  try {
    const url=new URL(value)
    return url.protocol==='wavy:'&&url.hostname===appHost
  } catch {
    return false
  }
}

async function staticResponse(request) {
  if(!isAppUrl(request.url))return new Response(null,{status:404})
  const pathname=decodeURIComponent(new URL(request.url).pathname)
  const local=path.resolve(webRoot,pathname==='/'?'index.html':'.'+pathname)
  const relative=path.relative(webRoot,local)
  if(relative.startsWith('..')||path.isAbsolute(relative))return new Response(null,{status:404})
  try {
    const resource=await net.fetch(pathToFileURL(local).href)
    const headers=new Headers(resource.headers)
    headers.set('Content-Security-Policy',[
      "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:", "font-src 'self' data:", "media-src 'self' blob:", "object-src 'none'"
    ].join('; '))
    return new Response(resource.body,{status:resource.status,headers})
  } catch {
    return new Response(null,{status:404})
  }
}

function configurePermissions() {
  const permissions=session.defaultSession
  let microphoneAllowed=false
  permissions.setPermissionCheckHandler((_contents,permission,origin,details)=>
    permission==='media'&&details.mediaType==='audio'&&isAppUrl(origin)&&microphoneAllowed)
  permissions.setPermissionRequestHandler((contents,permission,callback,details)=>{
    const origin=details.requestingUrl??contents.getURL()
    if(permission!=='media'||!isAppUrl(origin)||details.mediaTypes?.join(',')!=='audio'){
      callback(false)
      return
    }
    if(microphoneAllowed){callback(true);return}
    const owner=BrowserWindow.fromWebContents(contents)
    const options={
      type:'question',
      buttons:['Allow microphone','Cancel'],
      defaultId:1,
      cancelId:1,
      message:'Use your guitar interface or microphone?',
      detail:'Wavy Things processes input on this computer. Use headphones when monitoring a microphone.'
    }
    const prompt=owner?dialog.showMessageBox(owner,options):dialog.showMessageBox(options)
    prompt.then(({response})=>{
      microphoneAllowed=response===0
      callback(microphoneAllowed)
    },()=>callback(false))
  })
}

function openWindow() {
  const window=new BrowserWindow({
    title:'Wavy Things',
    width:1280,height:940,minWidth:420,minHeight:560,
    show:false,backgroundColor:'#F7F1E5',
    webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false}
  })
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  window.webContents.on('will-navigate',(event,url)=>{if(!isAppUrl(url))event.preventDefault()})
  window.once('ready-to-show',()=>window.show())
  window.loadURL('wavy://studio/#effect/drift').catch(error=>{
    dialog.showErrorBox('Wavy Things could not start',error.message)
    app.quit()
  })
}

app.setName('Wavy Things')
app.whenReady().then(()=>{
  protocol.handle('wavy',staticResponse)
  configurePermissions()
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform==='darwin'?[{role:'appMenu'}]:[]),
    {role:'fileMenu'},
    {role:'editMenu'},
    {label:'View',submenu:[{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{type:'separator'},{role:'togglefullscreen'}]},
    {role:'windowMenu'}
  ]))
  openWindow()
  app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)openWindow()})
})
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()})
