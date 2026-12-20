import {apply as classic} from './index.mjs'
import {mount} from './desktop.mjs'
export const name='brief2space'
export const inject=['tools']
export function apply(ctx){
 if(process.env.B2S_DESKTOP==='1'||process.env.DSH_CLIENT_VERSION&&process.env.B2S_DESKTOP!=='0')ctx.inject(['webServer','attachments','systemPrompt'],mount)
 else classic(ctx)
}
