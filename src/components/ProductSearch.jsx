import React,{useEffect,useId,useRef,useState} from 'react';
import {Search,ChevronLeft,ChevronRight} from 'lucide-react';
import {useCatalogPage} from '../catalog';
import {suggestionTerm,suggestionSpec,visibleSuggestions,nextSuggestion,SUGGESTION_DELAY} from '../search-suggestions';
import {Photo} from './shared';

export default function ProductSearch({value,onChange,onSearch,onPick,version,route,english}){
 const t=(ar,en)=>english?en:ar;
 const id=useId(),listId=id+'-results',box=useRef(null),input=useRef(null);
 const [open,setOpen]=useState(false),[settled,setSettled]=useState(''),[active,setActive]=useState(-1);
 const term=suggestionTerm(value),canSuggest=term.length>=2;
 const expanded=open&&canSuggest;
 const spec=expanded&&settled===term?suggestionSpec(term):null;
 const listing=useCatalogPage(spec,version);
 const rows=spec?visibleSuggestions(listing.rows):[];
 const busy=expanded&&(!spec||listing.busy);
 const selection=active>=0&&active<rows.length?active:-1;

 useEffect(()=>{
  setActive(-1);
  if(!expanded){setSettled('');return}
  const timer=setTimeout(()=>setSettled(term),SUGGESTION_DELAY);
  return()=>clearTimeout(timer);
 },[term,expanded,version]);

 useEffect(()=>{setOpen(false);setActive(-1)},[route]);
 useEffect(()=>{
  if(!open)return;
  const close=e=>{if(!box.current?.contains(e.target)){setOpen(false);setActive(-1)}};
  document.addEventListener('pointerdown',close);
  return()=>document.removeEventListener('pointerdown',close);
 },[open]);

 const close=()=>{setOpen(false);setActive(-1);input.current?.blur()};
 const pick=p=>{close();onPick(p.id)};
 const fullSearch=()=>{close();onSearch(value.trim())};
 const handleKey=e=>{
  if(e.nativeEvent?.isComposing)return;
  if(e.key==='Escape'&&open){e.preventDefault();setOpen(false);setActive(-1);return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   if(!canSuggest)return;
   e.preventDefault();setOpen(true);
   if(rows.length){
    const next=nextSuggestion(selection,e.key==='ArrowDown'?1:-1,rows.length);
    setActive(next);
    document.getElementById(listId+'-'+next)?.scrollIntoView({block:'nearest'});
   }
  }
  if(e.key==='Enter'&&expanded&&selection!==-1){e.preventDefault();pick(rows[selection])}
 };

 return <div className="search-box" ref={box} onBlur={e=>{
  if(!e.currentTarget.contains(e.relatedTarget)){setOpen(false);setActive(-1)}
 }}>
  <form className="search" role="search" onSubmit={e=>{e.preventDefault();fullSearch()}}>
   <Search aria-hidden="true"/>
   <input ref={input} value={value} onChange={e=>{onChange(e.target.value);setOpen(true);setActive(-1)}}
    onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)} onKeyDown={handleKey}
    role="combobox" aria-label={t('ابحث عن منتج','Search products')} aria-autocomplete="list"
    aria-expanded={expanded} aria-controls={expanded?listId:undefined}
    aria-activedescendant={expanded&&selection!==-1?listId+'-'+selection:undefined}
    autoComplete="off" autoCorrect="off" enterKeyHint="search" maxLength={120}
    placeholder={t('ابحث عن منتج...','Search products...')}/>
   <button type="submit">{t('بحث','Search')}</button>
  </form>
  {expanded&&<div className="search-suggestions">
   {busy&&<div className="suggestion-message" role="status">{t('جارٍ البحث...','Searching...')}</div>}
   {!busy&&listing.error&&<div className="suggestion-message" role="status">{t('تعذر تحميل الاقتراحات.','Suggestions could not be loaded.')}</div>}
   {!busy&&!listing.error&&!rows.length&&<div className="suggestion-message" role="status">{t('لا توجد منتجات مطابقة','No matching products')}</div>}
   <div id={listId} role="listbox" aria-label={t('المنتجات المطابقة','Matching products')} className="suggestion-list">
    {rows.map((p,i)=><button type="button" role="option" tabIndex={-1} key={p.id} id={listId+'-'+i}
     aria-selected={i===selection} className={'suggestion-row'+(i===selection?' selected':'')}
     onMouseDown={e=>e.preventDefault()} onClick={()=>pick(p)}>
     <Photo image={p.image} asset={p.asset}/>
     <span className="suggestion-name"><strong>{english?p.en||p.name:p.name||p.en}</strong>
      {p.outOfStock===true&&<span className="suggestion-stock">{t('نفدت الكمية','Out of stock')}</span>}
     </span>
     {english?<ChevronRight size={17} aria-hidden="true"/>:<ChevronLeft size={17} aria-hidden="true"/>}
    </button>)}
   </div>
   {(rows.length>0||listing.error)&&<button type="button" className="suggestion-all" onClick={fullSearch}>{t('عرض كل نتائج البحث','View all search results')}</button>}
  </div>}
 </div>;
}
