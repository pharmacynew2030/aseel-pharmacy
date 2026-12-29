import {useSyncExternalStore} from 'react';
import raw from './locale.tsv?raw';
const dictionary=new Map(raw.trim().split('\n').map(line=>line.split('\t')));
const key='aseel-language-'+(globalThis.location?.pathname.endsWith('admin.html')?'admin':'customer');
let current='ar';try{current=localStorage.getItem(key)==='en'?'en':'ar'}catch{}
const listeners=new Set();
function apply(){if(globalThis.document){document.documentElement.lang=current;document.documentElement.dir=current==='en'?'ltr':'rtl'}}
apply();
export const language=()=>current;
export function setLanguage(value){current=value==='en'?'en':'ar';try{localStorage.setItem(key,current)}catch{}apply();listeners.forEach(fn=>fn())}
export function useLanguage(){return useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},language,language)}
export const locale=()=>language()==='en'?'en-SA':'ar-SA';
export function tr(value){
 if(current!=='en'||typeof value!=='string'||!value)return value;
 const s=value.trim();if(dictionary.has(s))return value.replace(s,dictionary.get(s));
 if(!/[\u0600-\u06ff]/.test(s))return value;
 // Translate only known sentence fragments at the start or end of dynamic system messages.
 const patterns=[
  [/^أضف (.+) للحصول على توصيل مجاني$/,(_,n)=>'Add '+n+' to earn free delivery'],
  [/^قراءة النص: (.+)$/,(_,n)=>'Reading text: '+n],
  [/^رفع وحفظ (\d+) من (\d+)$/,(_,a,b)=>'Uploading and saving '+a+' of '+b],
  [/^حفظ (\d+) من (\d+)$/,(_,a,b)=>'Saving '+a+' of '+b],
  [/^تم حفظ (\d+) مسودة$/,(_,a)=>'Saved '+a+' draft(s)'],
  [/^تم استيراد (\d+) مسودة منتج$/,(_,a)=>'Imported '+a+' product drafts'],
  [/^تم حفظ (\d+) مسودة\. (.+) — يمكنك إعادة المحاولة للصور المتبقية\.$/,(_,a,b)=>'Saved '+a+' drafts. '+tr(b)+' — retry the remaining photos.'],
  [/^حُفظ (\d+) منتج\. (.+)$/,(_,a,b)=>'Saved '+a+' products. '+tr(b)],
  [/^خصم كوبون (.+)$/,(_,n)=>'Coupon discount '+n],
  [/^سجل العميل: (.+)$/,(_,n)=>'Customer history: '+n],
  [/^تعذرت قراءة النص من الصورة: (.+)$/,(_,n)=>'Cannot read image text: '+n],
  [/^الأعمدة المطلوبة: (.+)$/,(_,n)=>'Required columns: '+n.split('، ').map(tr).join(', ')],
 ];
 for(const [pattern,fn] of patterns)if(pattern.test(s))return value.replace(s,s.replace(pattern,fn));
 return value;
}
export const nameOf=x=>x?(current==='en'?(x.en||x.nameEn||x.titleEn||tr(x.name||x.title||'')):(x.name||x.title||x.en||x.nameEn||'')):'';
