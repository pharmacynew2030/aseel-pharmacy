// Shared with the Functions package. Arabic/English prefix search; no external search bill.
export function normalizeSearch(value=''){
 return String(value).normalize('NFKC').toLowerCase().replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ـ/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
}
export function searchKeys(product){
 const keys=new Set();
 for(const value of [product.name,product.en,product.brand]){
  const words=normalizeSearch(value).split(' ').filter(Boolean);
  for(let i=0;i<words.length;i++){
   const phrase=words.slice(i).join(' ').slice(0,40);
   for(let n=1;n<=phrase.length;n++)if(phrase[n-1]!==' ')keys.add(phrase.slice(0,n));
  }
 }
 return [...keys];
}
export function normalizePhone(raw){
 const p=String(raw||'').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/\s|\(|\)|-/g,'').replace(/^00/,'+');
 if(/^05\d{8}$/.test(p))return '+966'+p.slice(1);
 if(/^5\d{8}$/.test(p))return '+966'+p;
 if(/^9665\d{8}$/.test(p))return '+'+p;
 if(/^\+[1-9]\d{8,14}$/.test(p))return p;
 throw Error('أدخل رقم جوال صحيحاً مع مفتاح الدولة');
}
