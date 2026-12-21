/** Presentation only: the original facet counts, keys and order remain authoritative. */
export type PickerOption = {key:string; label:string; count:number; detail?:string; unknown?:number};
export type PickerGroup = {label:string; options:PickerOption[]};
export function visiblePickerGroups(groups:PickerGroup[]):PickerGroup[]{
 return groups.map(g=>({...g,options:g.options.filter(o=>Number.isSafeInteger(o.count)&&o.count>0)})).filter(g=>g.options.length>0);
}
export function searchPickerGroups(groups:PickerGroup[],query:string):PickerGroup[]{
 const terms=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 if(!terms.length)return groups;
 return groups.map(g=>({...g,options:g.options.filter(o=>{
  const haystack=[g.label,o.label,o.detail??''].join(' ').toLocaleLowerCase();
  return terms.every(t=>haystack.includes(t));
 })})).filter(g=>g.options.length>0);
}
export function activePickerOption(groups:PickerGroup[],key:string){
 return groups.flatMap(g=>g.options).find(o=>o.key===key);
}
