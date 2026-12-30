/** Existing stored scanner labels only. No indicator computation or new signals. */
export const RESULT_PATTERN_GROUPS=[
 {label:'볼린저밴드 하단',items:[
  {key:'BB20_LOWER',label:'BB20 하단 상향 돌파'},{key:'BB30_LOWER',label:'BB30 하단 상향 돌파(하락선)'},{key:'BB40_LOWER',label:'BB40 하단 상향 돌파'},
  {key:'BB30_LOWER_RECLAIM',label:'BB30 하단반등(상승·수평선)'},{key:'BB20_LOWER_ALT',label:'BB20 하단 상향 돌파(1.8·20)'},{key:'BB30_LOWER_ALT',label:'BB30 하단 상향 돌파(1.8·20)'},{key:'BB40_LOWER_ALT',label:'BB40 하단 상향 돌파(1.8·20)'}]},
 {label:'볼린저밴드 상단',items:[
  {key:'BB20',label:'BB20 상단돌파'},{key:'BB30',label:'BB30 상단돌파'},{key:'BB40',label:'BB40 상단돌파'},
  {key:'BB20_ALT',label:'BB20 상단(1.8·20)'},{key:'BB30_ALT',label:'BB30 상단(1.8·20)'},{key:'BB40_ALT',label:'BB40 상단(1.8·20)'}]},
 {label:'엔벨로프',items:[{key:'ENV20',label:'ENV20 중심선 신호'},{key:'ENV40',label:'ENV40 중심선 신호'},{key:'ENV20_LOWER_TOUCH',label:'ENV20 하단 첫 터치'}]}
] as const;
const allowed=new Set<string>(RESULT_PATTERN_GROUPS.flatMap(g=>g.items.map(x=>x.key)));
export function parseResultPatterns(raw:string):string[]|null{
 const a=raw?raw.split(','):[];return a.length<=allowed.size&&new Set(a).size===a.length&&a.every(k=>allowed.has(k))?a:null;
}
export function resultPatternMatches(signals:readonly string[],selected:readonly string[]):boolean{
 return !selected.length||selected.some(k=>signals.includes(k));
}
