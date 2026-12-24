// Research only. No production imports or changes. G111 and two frozen video candidates.
export function flags(b) {
 if(!b||!['c','l','blue','green'].every(k=>Number.isFinite(b[k])&&b[k]>0)||b.l>b.c)return null;
 const {c,l,blue:B,green:G}=b;
 return {
  G111:{ug:B>G&&c>G,ur:B>G&&c>B,lr:c>B},
  LOW112_CLOSE_RED:{ug:l>G,ur:c>G&&c>B,lr:c>B},
  LOW112_LOW_RED:{ug:l>G,ur:l>G&&c>B,lr:c>B}
 };
}
export function observe(p,b) {
 const a=flags(p),z=flags(b);if(!a||!z)return null;
 return Object.fromEntries(Object.keys(z).map(k=>[k,Object.fromEntries(Object.keys(z[k]).map(l=>[l,{active:z[k][l],on:z[k][l]&&!a[k][l],off:!z[k][l]&&a[k][l]}]))]));
}
export function summarizeCandidates(events) {
 const med=a=>{const x=[...a].sort((a,b)=>a-b);return x.length%2?x[x.length>>1]:(x[x.length/2-1]+x[x.length/2])/2};const out=[];
 const kinds=['G111','LOW112_CLOSE_RED','LOW112_LOW_RED'];
 for(const timing of ['CONTACT','CONFIRMATION']){
  const q=events.filter(x=>x.timing===timing&&x.states);
  for(const candidate of kinds)for(const lane of ['ug','ur','lr'])for(const status of ['active','on'])for(const active of [true,false]){
   const a=q.filter(x=>x.states[candidate][lane][status]===active),p=a.filter(x=>x.d5);
   const rs=p.map(x=>x.d5.ret);
   out.push({timing,candidate,lane,status,active,n:a.length,n5:p.length,positive:p.length?rs.filter(x=>x>0).length:null,median:p.length?med(rs):null,mean:p.length?rs.reduce((a,b)=>a+b,0)/rs.length:null,mfe:p.length?med(p.map(x=>x.d5.mfe)):null,mae:p.length?med(p.map(x=>x.d5.mae)):null,worst:p.length?Math.min(...rs):null});
  }
 }
 return out;
}
