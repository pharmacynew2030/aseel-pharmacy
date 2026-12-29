export function normalizeBarcode(value){
 const text=String(value??'').trim();
 if(!text)return '';
 if(/^\d{8}$|^\d{12,14}$/.test(text))return text.padStart(14,'0');
 const gs1=text.match(/^(?:\]d2|\]C1)?(?:\(01\)|01)(\d{14})(?:.*)$/s);
 if(gs1)return gs1[1];
 return '';
}
export function validateIntake(p){
 if(p.barcode&&!normalizeBarcode(p.barcode))return 'الباركود غير صالح؛ استخدم 8 أو 12–14 رقماً';
 if(!p.name?.trim()&&!p.en?.trim()&&!p.image&&!p.barcode)return 'أضف اسماً أو صورة أو باركود على الأقل';
 if(p.visible&&(!p.name?.trim()||!p.en?.trim()||!Number.isSafeInteger(p.price)||p.price<1||!p.category))return 'قبل النشر: أدخل الاسم بالعربية والإنجليزية والسعر والقسم';
 return '';
}
export function parseCsv(text){
 const source=String(text).replace(/^\uFEFF/,'');const delim=source.split(/\r?\n/,1)[0].includes(';')?';':',';let rows=[],row=[],field='',quoted=false;
 for(let i=0;i<source.length;i++){const ch=source[i];if(ch==='"'){if(quoted&&source[i+1]==='"'){field+='"';i++}else if(!field||quoted)quoted=!quoted;else throw Error('راجع علامات التنصيص في CSV')}else if(!quoted&&ch===delim){row.push(field);field=''}else if(!quoted&&(ch==='\n'||ch==='\r')){if(ch==='\r'&&source[i+1]==='\n')i++;row.push(field);if(row.some(v=>v.trim()))rows.push(row);row=[];field=''}else field+=ch}
 if(quoted)throw Error('علامة تنصيص غير مغلقة في CSV');row.push(field);if(row.some(v=>v.trim()))rows.push(row);return rows
}
