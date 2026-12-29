import type {ResearchTab} from './ResearchCenter';
type NavItem={tab:ResearchTab;label:string};
type NavGroup={id:string;label:string;items:readonly NavItem[]};
export const RESEARCH_NAV:readonly NavGroup[]=[
 {id:'home',label:'종합',items:[{tab:'center',label:'종합 연구센터'}]},
 {id:'patterns',label:'패턴 성과',items:[{tab:'recommend',label:'상승 연구'},{tab:'ranking',label:'패턴 순위'},{tab:'profit',label:'수익성·손익비'},{tab:'highreturn',label:'고수익 특성'},{tab:'combined',label:'복합 연구'},{tab:'p2forward',label:'실전 검증'},{tab:'entrypoint',label:'타점 검색'},{tab:'closebet',label:'종가베팅 관찰'}]},
 {id:'market',label:'시황·변화',items:[{tab:'market',label:'시황·순환매'},{tab:'radar',label:'변화·하락 연구'}]},
 {id:'management',label:'연구 관리',items:[{tab:'overview',label:'연구 관리'}]}
];
export function researchGroupFor(tab:ResearchTab){return RESEARCH_NAV.find(g=>g.items.some(x=>x.tab===tab))??RESEARCH_NAV[0]}
export function researchGroupTarget(id:string,current:ResearchTab):ResearchTab{
 const group=RESEARCH_NAV.find(g=>g.id===id);return !group||group.items.some(x=>x.tab===current)?current:group.items[0].tab;
}
