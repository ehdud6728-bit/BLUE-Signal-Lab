export const VERSION:string;export const COST:number;
export function scores(s:any):{gross:number|null;net:number|null;entryHold:number|null;firstHold:number|null;mdd:number|null;postExitHigh:number|null;postExitLow:number|null};
export function summarize(s:any[]):{tracked:number;watch:number;open:number;closed:number;review:number;pending:number;winRate:number|null;mean:number|null;median:number|null;payoff:number|null;pf:number|null;meanEntryHold:number|null;meanFirstHold:number|null;meanPairedDelta:number|null};
