export type LineRoleRow={id:string;price:number;previous:number;from:string|null;observed:number;support:number;resistance:number;lastS:string|null;lastR:string|null;lastBreakS:string|null;lastBreakR:string|null;activeS:boolean;activeR:boolean;closeCross:boolean;bodyCross:boolean;falling:boolean;touch:boolean;supportToday:boolean;resistanceToday:boolean;closeSide:'ABOVE'|'BELOW'|'AT'};
export type LineRoles={version:1;asof:string;baseline:number;lookback:60;rows:LineRoleRow[]};
export type RoleKind='UNVERIFIED'|'SUPPORT_REACTION'|'TOUCH_BELOW'|'TOUCH_ONLY'|'CROSS_ONLY'|'UNKNOWN'|'MIXED'|'RESISTANCE_BREAK'|'SUPPORT_RECLAIM'|'PRIOR_SUPPORT_CROSS';
export const ROLE_LOOKBACK:60;
export const PRICE_SIGNALS:Record<string,string>;
export const ROLE_IDS:string[];
export const CONTEXT_FLAGS:Record<string,string>;
export function activeRoleSignals(signals:unknown,extras:Record<string,unknown>):{price:string[];context:string[]};
export function makeLineRoles(b:unknown[]):LineRoles;
export function validLineRoles(q:unknown,asof:string,base:number):q is LineRoles;
export function classifyLineSignal(signal:string,q:unknown,asof:string,base:number):(LineRoleRow&{role:RoleKind})|null;

export function linePriceFunction(b:{c:number}[]):(id:string,j:number)=>number|null;
