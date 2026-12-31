import {normalizeSearch} from './catalog-keys.js';

export const SUGGESTION_LIMIT=6;
export const SUGGESTION_DELAY=250;

// Reuse the indexed catalogue search, never fetch the entire catalogue for typing.
export const suggestionTerm=value=>normalizeSearch(value).slice(0,40);
export function suggestionSpec(value){
 const search=suggestionTerm(value);
 return search.length>=2?{visible:true,size:SUGGESTION_LIMIT,search}:null;
}
export function visibleSuggestions(rows){
 return [...new Map(rows.filter(p=>p.visible===true&&!p.demo).map(p=>[p.id,p])).values()].slice(0,SUGGESTION_LIMIT);
}
export function nextSuggestion(current,direction,count){
 if(count<=0)return -1;
 if(current<0||current>=count)return direction<0?count-1:0;
 return (current+direction+count)%count;
}
