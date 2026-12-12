/** G135 descriptive research groups. No buy recommendation or ranking. */
import {g80MatchingBars} from './g80-mini-overlay.ts';
import {watermelonObservation,type WatermelonPoint} from './watermelon-state.ts';
import type {UnionRow} from './search-union.ts';
export type ComboMode='all'|'both'|'water_only'|'blue_only';
export const G135_GROUPS=[
 {id:'both',label:'파란점선 돌파 + 상단 수박 발생',n:4166,mean:1.147,median:-1.562,hit20:31.661,down10:49.856},
 {id:'water_only',label:'상단 수박 발생만',n:6074,mean:.901,median:-1.428,hit20:27.033,down10:44.040},
 {id:'blue_only',label:'파란점선 돌파만',n:578,mean:-.925,median:-2.822,hit20:24.913,down10:48.616}
] as const;
export function g135Group(row:UnionRow):Exclude<ComboMode,'all'>|'neither'|null{
 const raw=(row.overlay??(row.extras.g80_overlay_status==='READY'?row.extras.g80_overlay_v1:null)) as {bars?:any[]}|null;
 if(!raw||!Array.isArray(raw.bars)||g80MatchingBars(raw,row.day,row.close,raw.bars).length!==11)return null;
 const points=raw.bars.map(b=>[b.c,b.blue,b.green] as WatermelonPoint);
 const b=watermelonObservation(points,'lower_red').on;
 const w=watermelonObservation(points,'upper_green').on||watermelonObservation(points,'upper_red').on;
 return b&&w?'both':w?'water_only':b?'blue_only':'neither';
}
export function g135Matches(row:UnionRow,mode:ComboMode):boolean|null{
 if(mode==='all')return true;
 const group=g135Group(row);
 return group===null?null:group===mode;
}
