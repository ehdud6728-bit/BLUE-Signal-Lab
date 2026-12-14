import {INDICATOR_STATES} from '../../web/src/indicator-state-filters.ts';
/** Input JSON column is a developer-owned expression, never a user parameter. */
export function indicatorStateClauses(column:string):Record<string,string>{
 const json="(CASE WHEN json_valid("+column+") THEN "+column+" ELSE '{}' END)";
 const field=(k:string)=>"json_extract("+json+",'$."+k+"')";
 const type=(k:string)=>"json_type("+json+",'$."+k+"')";
 const cast=(k:string)=>"CAST("+field(k)+" AS REAL)";
 const text=(k:string)=>"TRIM(CAST("+field(k)+" AS TEXT))";
 const valid=(k:string,min:number,max:number)=>{
  const safe="(CASE WHEN json_valid("+text(k)+") THEN "+text(k)+" ELSE 'null' END)";
  return "("+cast(k)+">="+min+" AND "+cast(k)+"<="+max+" AND ("+type(k)+" IN ('integer','real') OR ("+type(k)+"='text' AND json_type("+safe+") IN ('integer','real'))))";
 };
 return Object.fromEntries(INDICATOR_STATES.map(x=>[x.key,'('+x.rules.map(r=>'('+valid(r.field,r.min,r.max)+' AND '+(typeof r.rhs==='string'?valid(r.rhs,r.min,r.max)+' AND ':'')+cast(r.field)+r.op+(typeof r.rhs==='number'?r.rhs:cast(r.rhs))+')').join(' AND ')+')']));
}
