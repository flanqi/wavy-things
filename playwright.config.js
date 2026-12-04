import {defineConfig} from '@playwright/test'
export default defineConfig({
 testDir:'./tests',
 testMatch:'browser.spec.js',
 use:{baseURL:'http://localhost:3000',launchOptions:{executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--mute-audio']}},
 webServer:{command:'npm run dev',url:'http://localhost:3000',reuseExistingServer:true}
})
