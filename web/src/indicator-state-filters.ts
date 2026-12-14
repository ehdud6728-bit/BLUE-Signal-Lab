/** Optional search-day indicator states, not new signals or investment advice.
 * Fixed definitions shared by the search UI, union evaluator and server SQL. */
type Operand=number|string;
type Rule={field:string;op:'<'|'>'|'<='|'>=';rhs:Operand;min:number;max:number};
type Spec={key:string;label:string;rules:readonly Rule[]};
const rule=(field:string,op:Rule['op'],rhs:Operand,min=0,max=100):Rule=>({field,op,rhs,min,max});
const specs=[
 {key:'rsi30',label:'RSI 30 이하',rules:[rule('rsi','<=',30)]},
 {key:'rsi70',label:'RSI 70 이상',rules:[rule('rsi','>=',70)]},
 {key:'rsiAbove',label:'RSI > 시그널',rules:[rule('rsi','>','rsi_signal')]},
 {key:'rsiBelow',label:'RSI < 시그널',rules:[rule('rsi','<','rsi_signal')]},
 ...(['14_3_3','12_5_5','20_12_12'] as const).flatMap(p=>[
  {key:'slow'+p+'_low',label:'Slow '+p.replaceAll('_','·')+' K≤20',rules:[rule('slow_'+p+'_k','<=',20)]},
  {key:'slow'+p+'_high',label:'Slow '+p.replaceAll('_','·')+' K≥80',rules:[rule('slow_'+p+'_k','>=',80)]},
  {key:'slow'+p+'_above',label:'Slow '+p.replaceAll('_','·')+' K>D',rules:[rule('slow_'+p+'_k','>','slow_'+p+'_d')]},
 ]),
 {key:'macdPositive',label:'MACD > 0',rules:[rule('macd_12_26_9','>',0,-1e15,1e15)]},
 {key:'macdNegative',label:'MACD < 0',rules:[rule('macd_12_26_9','<',0,-1e15,1e15)]},
 {key:'macdAbove',label:'MACD > 시그널',rules:[rule('macd_12_26_9','>','macd_signal_9',-1e15,1e15)]},
 {key:'macdBelow',label:'MACD < 시그널',rules:[rule('macd_12_26_9','<','macd_signal_9',-1e15,1e15)]},
 {key:'maBull',label:'정배열 (20>40>60)',rules:[rule('ma20','>','ma40',0,1e15),rule('ma40','>','ma60',0,1e15),rule('ma60','>',0,0,1e15)]},
] satisfies Spec[];
export const INDICATOR_STATES:readonly Spec[]=specs;
export const indicatorSpec=(key:string)=>INDICATOR_STATES.find(x=>x.key===key);
const jsonNumber=/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
export function stateNumber(raw:unknown,min:number,max:number):number|null{
 const s=typeof raw==='string'?raw.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g,''):null;
 const n=typeof raw==='number'?raw:s!==null&&jsonNumber.test(s)?Number(s):NaN;
 return Number.isFinite(n)&&n>=min&&n<=max?n:null;
}
export function indicatorStateMatches(key:string,values:Record<string,unknown>):boolean|null{
 const spec=indicatorSpec(key);if(!spec)return null;
 let unknown=false;
 for(const r of spec.rules){
  const a=stateNumber(values[r.field],r.min,r.max),b=typeof r.rhs==='number'?r.rhs:stateNumber(values[r.rhs],r.min,r.max);
  if(a===null||b===null){unknown=true;continue;}
  if(!(r.op==='<'?a<b:r.op==='>'?a>b:r.op==='<='?a<=b:a>=b))return false;
 }
 return unknown?null:true;
}
