/** Display-only recovery for immutable legacy chart snapshots.
 * Persisted values (including explicit nulls) always take priority.
 * No later dates, no future bars, no extrapolation, no filter flags.
 */
export type ExtraPriceLine='bb20'|'bb20Lower'|'bb30'|'bb30Lower'|'bb40Lower'|'ma50'|'ma60';
export const EXTRA_PRICE_LINES=[
 {field:'bb20',color:'#65a4e8',label:'BLUE20 상단',description:'20일 평균 + 2σ · 26봉 이동',n:20,side:1},
 {field:'bb20Lower',color:'#65a4e8',label:'BLUE20 하단',description:'20일 평균 − 2σ · 26봉 이동',n:20,side:-1},
 {field:'bb30',color:'#245fe2',label:'BLUE30 상단',description:'30일 평균 + 2σ · 26봉 이동',n:30,side:1},
 {field:'bb30Lower',color:'#245fe2',label:'BLUE30 하단',description:'30일 평균 − 2σ · 26봉 이동',n:30,side:-1},
 {field:'bb40Lower',color:'#f28d2f',label:'BLUE40 하단',description:'40일 평균 − 2σ · 26봉 이동',n:40,side:-1},
 {field:'ma50',color:'#b39b27',label:'50일선',description:'50거래일 종가 평균',n:50,side:0},
 {field:'ma60',color:'#64748b',label:'60일선',description:'60거래일 종가 평균',n:60,side:0},
] as const;
type PriceBar={t:string;c:number;o?:number}&Partial<Record<ExtraPriceLine,number|null>>;
export function fillLegacyPriceLines<T extends PriceBar>(raw:T[],allow=true):{bars:(T&Partial<Record<ExtraPriceLine,number|null>>)[];reconstructed:ExtraPriceLine[]}{
 const restored=new Set<ExtraPriceLine>();
 if(!allow||raw.some((b,i)=>!/^\d{4}-\d{2}-\d{2}$/.test(b.t)||(i>0&&b.t<=raw[i-1].t)||!Number.isFinite(b.c)||b.c<=0))return {bars:raw,reconstructed:[]};
 // Refuse to reconstruct across a large unexplained open gap. Source-provided
 // fields are not altered. This is not independent corporate-action verification.
 let segmentStart=0;
 const starts=raw.map((b,i)=>{if(i&&typeof b.o==='number'&&Math.abs(b.o/raw[i-1].c-1)>=.4)segmentStart=i;return segmentStart});
 const bars=raw.map((b,i)=>{
  const result={...b} as T&Partial<Record<ExtraPriceLine,number|null>>;
  for(const line of EXTRA_PRICE_LINES){
   if(Object.hasOwn(b,line.field))continue;
   const end=i-(line.side===0?0:26),start=end-line.n+1;
   if(start<starts[i]||start<0)continue;
   const values=raw.slice(start,end+1).map(x=>x.c);
   const mean=values.reduce((a,v)=>a+v,0)/line.n;
   const sigma=line.side===0?0:Math.sqrt(values.reduce((a,v)=>a+(v-mean)**2,0)/line.n);
   const value=mean+2*line.side*sigma;
   if(!Number.isFinite(value))continue;
   result[line.field]=Math.round(value*100)/100;
   restored.add(line.field);
  }
  return result;
 });
 return {bars,reconstructed:[...restored]};
}
