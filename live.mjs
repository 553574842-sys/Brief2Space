import {serve} from './board-service.mjs'
import {spawn} from 'node:child_process'
const {url}=await serve(process.cwd())
console.log(url)
if(process.argv.includes('--open')&&process.platform==='win32')spawn('explorer.exe',[url],{windowsHide:true})
