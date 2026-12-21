/** One deliberate apply per interaction, even before React commits disabled state. */
export class SearchDraftGate {
  private dirty=false;
  private applying=false;
  mark(){this.dirty=true;}
  clear(){this.dirty=false;}
  pending(){return this.dirty;}
  permits(explicit=false){return explicit||!this.dirty;}
  beginApply(){if(this.applying)return false;this.applying=true;return true;}
  endApply(){this.applying=false;}
}

/** Short browser-session cache for completed, keyed read results only.
 * Scope must include backend, discovery day/close and explicit refresh revision.
 * Never use this to cache search membership, provisional bars, or failed reads.
 */
export class RecentReadCache<T>{
  private items=new Map<string,{at:number,value:T}>();
  private ttlMs:number;
  private maxEntries:number;
  constructor(ttlMs=60000,maxEntries=500){this.ttlMs=ttlMs;this.maxEntries=maxEntries;}
  get(key:string,now=Date.now()):T|undefined{
    const item=this.items.get(key);
    if(!item)return undefined;
    if(now-item.at>=this.ttlMs||now<item.at){this.items.delete(key);return undefined;}
    return item.value;
  }
  delete(key:string){this.items.delete(key);}
  put(key:string,value:T,now=Date.now()){
    this.items.delete(key);this.items.set(key,{at:now,value});
    while(this.items.size>this.maxEntries){const first=this.items.keys().next().value;if(first===undefined)break;this.items.delete(first);}
  }
}
export function priceReadKey(backend:string,revision:number,row:{code:string;day:string;close_price:number|null}){
  return JSON.stringify([backend,revision,row.code,row.day,row.close_price]);
}
