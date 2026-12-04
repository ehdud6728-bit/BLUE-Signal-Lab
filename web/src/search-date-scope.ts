/** Search response dates must match the requested scope; never relabel old rows. */
type Scope={mode:'single'|'range';start:string;end:string};
function validDay(v:unknown):v is string {
 if(typeof v!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(v))return false;
 const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
}
export function responseMatchesSearchScope(value:unknown,scope:Scope):boolean{
 if(!value||typeof value!=='object')return false;
 const d=value as Record<string,unknown>;
 if(!validDay(scope.start)||!validDay(scope.end)||scope.start>scope.end||
   scope.mode==='single'&&scope.start!==scope.end)return false;
 if(d.mode!==scope.mode||d.start!==scope.start||d.end!==scope.end||
   !Array.isArray(d.items)||!Array.isArray(d.daily_counts))return false;
 const within=(day:unknown)=>validDay(day)&&day>=scope.start&&day<=scope.end;
 const dates=new Set<string>();
 for(const row of d.daily_counts){
  if(!row||!within(row.day)||dates.has(row.day))return false;
  dates.add(row.day);
 }
 return d.items.every(row=>row&&within(row.day)&&dates.has(row.day)&&row.provisional!==true)&&
  (d.data_status!=='NOT_IMPORTED'||d.items.length===0&&d.daily_counts.length===0);
}
export function provisionalMatchesDay(value:unknown,day:string):boolean{
 if(!value||typeof value!=='object'||!validDay(day))return false;
 const d=value as Record<string,unknown>;
 if(d.day!==day||!Array.isArray(d.items))return false;
 // Older provisional API omits row.day but verifies the raw row date server-side.
 return d.items.every(row=>row&&(row.day===undefined||row.day===day)&&
  typeof row.observed_at_utc==='string'&&Number.isFinite(Date.parse(row.observed_at_utc))&&
  new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(row.observed_at_utc))===day);
}

/** Presentation only: never replace ISO values passed to search. */
export function compactSearchDate(value:unknown):string{
 return validDay(value)?value.slice(2).replaceAll('-','.'):'날짜 선택';
}

/** A successful same-day response (including zero results) must never
 * advertise previous-day search as its next action. Only missing data may. */
export function showConfirmedFallback(v:{mode:'single'|'range';date:string;today:string;latest:string|null|undefined;dataStatus:string;hasProvisional:boolean}):boolean{
 return v.mode==='single'&&v.date===v.today&&validDay(v.date)&&validDay(v.latest)&&v.latest<v.date&&v.dataStatus==='NOT_IMPORTED'&&!v.hasProvisional;
}
export function provisionalSearchSummary(day:string,total:number):string{
 return validDay(day)?day+' KIS 잠정 검색 완료 ('+total.toLocaleString('ko-KR')+'건)':'KIS 잠정 검색일 확인 필요';
}
