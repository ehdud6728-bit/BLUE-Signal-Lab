import {compactSearchDate} from './search-date-scope';
/** The native date control remains the interactive, labelled input.
 * Only its locale-dependent rendered value is replaced in the quick bar. */
export default function QuickSearchDate({value,label,onChange}:{value:string;label:string;onChange:(value:string)=>void}){
 return <span className="blue-quick-date" title={value||'날짜 선택'}>
  <span className="blue-quick-date-text" aria-hidden="true">{compactSearchDate(value)}</span>
  <span className="blue-quick-date-arrow" aria-hidden="true"/>
  <input className="blue-quick-date-native" type="date" aria-label={label} value={value}
   onChange={e=>onChange(e.currentTarget.value)}
   onClick={e=>{try{e.currentTarget.showPicker?.();}catch{/* native picker fallback */}}}/>
 </span>;
}
