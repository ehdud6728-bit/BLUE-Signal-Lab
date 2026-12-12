/** G145 observational sequence predicates. G131 report is a reference, not proven runtime parity. */
export const CLOUD_LOOKBACK=98;
export type CloudBar={t:string;o:number;h:number;l:number;c:number};
export type CloudPoint=CloudBar&{upper:number;lower:number};
export const SEQUENCE_MODES=['all','prior_red','prior_blue','same_red','same_blue'] as const;
export type SequenceMode=typeof SEQUENCE_MODES[number];
export const SEQUENCE_PRESETS=[
 {id:'prior_red',label:'구름대 선행 돌파 → 상단 빨강 발생',n:2528,mean:1.8262708396849705,median:-1.3477041020449887,positive:46.47943037974683,hit20:32.041139240506325,y2026:.3794938699443209},
 {id:'prior_blue',label:'구름대 선행 돌파 → 파란점선 돌파',n:2329,mean:2.0355409620888967,median:-1.0796221322537105,positive:46.80120223271791,hit20:32.460283383426365,y2026:.5322280194710083},
 {id:'same_red',label:'구름대·상단 빨강 당일 동시 발생',n:679,mean:.3709564163929254,median:-1.8478260869565168,positive:45.21354933726068,hit20:36.08247422680412,y2026:-2.3671043151351934},
 {id:'same_blue',label:'구름대·파란점선 당일 동시 돌파',n:678,mean:.3730595519059096,median:-1.9087615283267407,positive:45.28023598820059,hit20:36.13569321533923,y2026:-2.3671043151351934}
] as const;
const valid=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const date=(s:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function cloudBarValid(b:CloudBar):boolean{
 return !!b&&date(b.t)&&[b.o,b.h,b.l,b.c].every(valid)&&b.h>=Math.max(b.o,b.l,b.c)&&b.l<=Math.min(b.o,b.h,b.c);
}
/** 9/26/52 midrange spans at t-25. 22 points cover the previous bar of a 20-bar prior cross. */
export function buildCloudPoints(bars:CloudBar[]):CloudPoint[]|null{
 if(bars.length!==CLOUD_LOOKBACK||bars.some((b,i)=>!cloudBarValid(b)||(i>0&&(b.t<=bars[i-1].t||Math.abs(b.o/bars[i-1].c-1)>=.4))))return null;
 const mid=(end:number,n:number)=>{const w=bars.slice(end-n+1,end+1);return (Math.max(...w.map(b=>b.h))+Math.min(...w.map(b=>b.l)))/2;};
 return bars.slice(76).map((b,j)=>{const end=j+76-25,a=(mid(end,9)+mid(end,26))/2,d=mid(end,52);return {...b,upper:Math.max(a,d),lower:Math.min(a,d)};});
}
export function cloudOrder(points:CloudPoint[]|null):'prior'|'same'|'other'|null{
 if(!points||points.length!==22||points.some((p,i)=>!cloudBarValid(p)||!valid(p.upper)||!valid(p.lower)||p.lower>p.upper||(i>0&&p.t<=points[i-1].t)))return null;
 const above=points.map(p=>p.c>p.upper),last=above.length-1;
 if(!above[last])return 'other';
 if(!above[last-1])return 'same';
 let j=last-1;
 while(j>0&&above[j])j--;
 return !above[j]&&last-(j+1)>=1&&last-(j+1)<=20?'prior':'other';
}
