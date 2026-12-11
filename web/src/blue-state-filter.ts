/** G129: independent observations from the immutable G80 11-bar archive.
 * No change to G79, no all-market search or trading rule. */
export const BLUE_STATE_MODES=['0','breakout','above','support','first_support','recross','breakdown','1'] as const;
export type BlueStateMode=typeof BLUE_STATE_MODES[number];
export const BLUE_STATE_LABELS:Record<BlueStateMode,string>={'0':'전체','1':'기존 G79 복합 눌림','breakout':'상향 돌파','above':'점선 위 유지','support':'점선 지지 접촉','first_support':'최근 10봉 첫 지지','recross':'최근 10봉 재돌파','breakdown':'종가 하향 이탈'};
type Bar={c:number;blue:number;l:number;h:number};
export function blueStateMatches(bars:Bar[],mode:BlueStateMode):boolean{
 if(mode==='0')return true;
 if(mode==='1'||bars.length!==11||!bars.every(b=>[b.c,b.blue,b.l,b.h].every(n=>Number.isFinite(n)&&n>0)&&b.h>=b.c&&b.c>=b.l))return false;
 const cross=(i:number)=>bars[i].c>bars[i].blue&&bars[i-1].c<=bars[i-1].blue;
 const support=(i:number)=>bars[i-1].c>=bars[i-1].blue&&bars[i].l<=bars[i].blue&&bars[i].blue<=bars[i].h&&bars[i].c>=bars[i].blue;
 const p=bars[9],b=bars[10];
 switch(mode){
  case 'breakout':return cross(10);
  case 'above':return p.c>p.blue&&b.c>b.blue;
  case 'support':return support(10);
  case 'first_support':{
   // Last observable crossing before today; no close below or earlier touch since it.
   let anchor=0;for(let i=1;i<10;i++)if(cross(i))anchor=i;
   return anchor>0&&support(10)&&bars.slice(anchor,10).every(v=>v.c>=v.blue)&&!bars.slice(anchor+1,10).some((_,i)=>support(anchor+1+i));
  }
  case 'recross':return cross(10)&&bars.slice(0,9).some(v=>v.c>v.blue);
  case 'breakdown':return p.c>=p.blue&&b.c<b.blue;
  default:return false;
 }
}
