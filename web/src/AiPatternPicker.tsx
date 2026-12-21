import {useEffect,useId,useRef,useState} from 'react';
import {activePickerOption,searchPickerGroups,visiblePickerGroups,type PickerGroup} from './ai-pattern-picker';
import './ai-pattern-picker.css';

type Props={
 groups:PickerGroup[];
 selectedKey:string;
 selectedLabel:string;
 ready:boolean;
 disabled:boolean;
 onSelect:(key:string)=>void;
};

/** A local-only chooser. Selection stages the existing search draft; never fetches. */
export default function AiPatternPicker({groups,selectedKey,selectedLabel,ready,disabled,onSelect}:Props){
 const dialog=useRef<HTMLDialogElement>(null);
 const [open,setOpen]=useState(false);
 const [query,setQuery]=useState('');
 const titleId=useId();
 const dialogId=useId();
 const visible=visiblePickerGroups(groups);
 const active=activePickerOption(visible,selectedKey);
 const shown=searchPickerGroups(visible,query);
 const totalOptions=visible.reduce((n,g)=>n+g.options.length,0);
 const close=()=>dialog.current?.close();
 useEffect(()=>{if(disabled||!ready)dialog.current?.close();},[disabled,ready]);
 const select=(key:string)=>{
  if(disabled||!ready)return;
  // Only a currently visible match or an explicit reset is selectable.
  if(key!==''&&!activePickerOption(visible,key))return;
  if(key!==selectedKey)onSelect(key);
  close();
 };
 return <>
  <label htmlFor="ai-pattern-filter-select">AI 패턴 필터</label>
  <button id="ai-pattern-filter-select" type="button" className="ai-picker-trigger" disabled={disabled||!ready}
   aria-label={'AI 패턴 필터: '+selectedLabel+(active?', '+active.count+'종목':ready?', 일치 없음':', 집계 확인 중')}
   aria-haspopup="dialog" aria-expanded={open} aria-controls={dialogId}
   onClick={()=>{if(!dialog.current?.open){setQuery('');dialog.current?.showModal();setOpen(true);}}}>
   <span className="ai-picker-trigger-text">{selectedLabel}</span>
   {active?<span className="ai-picker-count">{active.count.toLocaleString()}종목</span>:ready?<span className="ai-picker-status">일치 없음</span>:null}
   <span className="ai-picker-chevron" aria-hidden="true"/>
  </button>
  <dialog ref={dialog} id={dialogId} aria-labelledby={titleId} className="ai-picker-dialog"
   onClose={()=>{setOpen(false);setQuery('');}}
   onClick={e=>{if(e.target===e.currentTarget)close();}}>
   <div className="ai-picker-sheet">
    <div className="ai-picker-heading">
     <div><h2 id={titleId}>AI 패턴 필터</h2><p>일치 종목이 있는 조건만 표시합니다.</p></div>
     <button type="button" className="ai-picker-close" aria-label="필터 선택 닫기" autoFocus onClick={close}>×</button>
    </div>
    {totalOptions>8&&<div className="ai-picker-search"><input type="search" aria-label="패턴 이름 검색" placeholder="패턴 이름 검색" value={query} onChange={e=>setQuery(e.target.value)}/></div>}
    <div className="ai-picker-scroll">
     {shown.length===0&&<p className="ai-picker-empty">{query.trim()?'검색어와 일치하는 조건이 없습니다.':'현재 일치 종목이 있는 조건이 없습니다.'}</p>}
     {shown.map(group=><section className="ai-picker-group" key={group.label} aria-label={group.label}>
      <h3>{group.label}</h3>
      {group.options.map(option=><button key={option.key} type="button"
       className={'ai-picker-option'+(option.key===selectedKey?' is-selected':'')}
       aria-pressed={option.key===selectedKey} onClick={()=>select(option.key)}>
       <span className="ai-picker-option-copy">
        <span className="ai-picker-option-label">{option.label}</span>
        {(option.detail||(option.unknown??0)>0)&&<span className="ai-picker-option-detail">{option.detail}{option.detail&&(option.unknown??0)>0?' · ':''}{(option.unknown??0)>0?'미확인 '+option.unknown+'종목':''}</span>}
       </span>
       <span className="ai-picker-count">{option.count.toLocaleString()}종목</span>
       <span className="ai-picker-check" aria-hidden="true">{option.key===selectedKey?'✓':''}</span>
      </button>)}
     </section>)}
    </div>
    <div className="ai-picker-footer">
     {selectedKey!==''&&!activePickerOption(visible,'')&&<button type="button" className="ai-picker-reset" onClick={()=>select('')}>전체 조건으로 초기화</button>}
     <span>조건 선택 후 기존 검색 버튼으로 적용합니다.</span>
    </div>
   </div>
  </dialog>
 </>;
}
