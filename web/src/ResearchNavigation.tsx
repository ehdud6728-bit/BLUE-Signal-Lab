import {RESEARCH_NAV,researchGroupFor,researchGroupTarget} from './research-navigation';
import type {ResearchTab} from './ResearchCenter';
export default function ResearchNavigation({value,onChange}:{value:ResearchTab;onChange:(tab:ResearchTab)=>void}){
 const group=researchGroupFor(value);
 return <nav className="rc-research-nav" aria-label="AI 패턴 연구 메뉴">
  <div className="rc-primary-nav" role="group" aria-label="연구 분류">{RESEARCH_NAV.map(g=><button type="button" key={g.id} aria-pressed={g.id===group.id} onClick={()=>onChange(researchGroupTarget(g.id,value))}>{g.label}</button>)}</div>
  {group.items.length>1&&<div className="rc-secondary-nav" role="group" aria-label={group.label+' 세부 메뉴'}>{group.items.map(x=><button type="button" key={x.tab} aria-pressed={x.tab===value} onClick={()=>onChange(x.tab)}>{x.label}</button>)}</div>}
 </nav>;
}
