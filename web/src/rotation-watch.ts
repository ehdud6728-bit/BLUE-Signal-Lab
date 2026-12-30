/** Existing verified daily sector observations only. No forecast or ranking score. */
type Sector={code:string;name:string;status:string;trend:{day:string;matched_sessions:number;rs10:number;momentum:number;quadrant:string}|null};
export function rotationWatch<T extends Sector>(rows:readonly T[],day:string|null){
 const verified=rows.filter(r=>r.status==='AVAILABLE'&&r.trend!==null&&r.trend.day===day&&r.trend.matched_sessions===26&&Number.isFinite(r.trend.rs10)&&Number.isFinite(r.trend.momentum));
 const leading=verified.filter(r=>r.trend!.quadrant==='LEADING'&&r.trend!.rs10>0&&r.trend!.momentum>0).sort((a,b)=>b.trend!.rs10-a.trend!.rs10||b.trend!.momentum-a.trend!.momentum||a.code.localeCompare(b.code));
 const improving=verified.filter(r=>r.trend!.quadrant==='IMPROVING'&&r.trend!.rs10<0&&r.trend!.momentum>0).sort((a,b)=>b.trend!.momentum-a.trend!.momentum||b.trend!.rs10-a.trend!.rs10||a.code.localeCompare(b.code));
 const weakening=verified.filter(r=>r.trend!.quadrant==='WEAKENING'&&r.trend!.rs10>0&&r.trend!.momentum<0).sort((a,b)=>a.trend!.momentum-b.trend!.momentum||b.trend!.rs10-a.trend!.rs10||a.code.localeCompare(b.code));
 return {leading,improving,weakening,known:verified.length};
}
