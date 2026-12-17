/** Fixed exploratory rule from the 2026-12-16 audited study; no promotion. */
export const DOJI_WICK_TAGS=['DOJI_WICK_LT30','DOJI_WICK_30_50','DOJI_WICK_50_70','DOJI_WICK_70_90','DOJI_WICK_GE90'] as const;
const SHAPES=['FLAT','DOJI','LOWER_WICK','UPPER_WICK','LONG_BULL','LONG_BEAR','BULL','BEAR'];
export const DOJI_WICK_PRESETS=['ENV20_DOJI_LT50','ENV20_DOJI_LT70','ENV20_DOJI_LT90','ENV20_DOJI_GE90'] as const;
export function isDojiWickPreset(p:string){return DOJI_WICK_PRESETS.some(k=>k===p);}
export function dojiWickTag(o:number,h:number,l:number,c:number){
 if(![o,h,l,c].every(v=>Number.isSafeInteger(v)&&v>0&&v<=1e10)||l>Math.min(o,c)||h<Math.max(o,c))return null;
 const span=h-l,lower=Math.min(o,c)-l;
 if(!span||10*Math.abs(c-o)>span)return null;
 return DOJI_WICK_TAGS[10*lower<3*span?0:2*lower<span?1:10*lower<7*span?2:10*lower<9*span?3:4];
}
export function dojiWickState(signals:readonly string[],raw:unknown):'NOT_APPLICABLE'|'UNKNOWN'|'LT70'|'70_90'|'GE90'{
 if(!signals.includes('ENV20_LOWER_TOUCH'))return 'NOT_APPLICABLE';
 if(!Array.isArray(raw)||raw.some(x=>typeof x!=='string'))return 'UNKNOWN';
 const shapes=SHAPES.filter(s=>raw.includes(s));
 if(shapes.length!==1)return 'UNKNOWN';
 if(shapes[0]!=='DOJI')return 'NOT_APPLICABLE';
 const tags=raw.filter(x=>typeof x==='string'&&x.startsWith('DOJI_WICK_'));
 if(tags.length!==1||!DOJI_WICK_TAGS.some(t=>t===tags[0]))return 'UNKNOWN';
 return tags[0]==='DOJI_WICK_GE90'?'GE90':tags[0]==='DOJI_WICK_70_90'?'70_90':'LT70';
}
export function dojiWickPresetMatch(p:string,signals:readonly string[],features:unknown){
 const s=dojiWickState(signals,features);
 if(p==='ENV20_DOJI_LT50')return s==='LT70'&&Array.isArray(features)&&(features.includes('DOJI_WICK_LT30')||features.includes('DOJI_WICK_30_50'));
 return p==='ENV20_DOJI_LT70'?s==='LT70':p==='ENV20_DOJI_LT90'?s==='LT70'||s==='70_90':p==='ENV20_DOJI_GE90'?s==='GE90':false;
}
