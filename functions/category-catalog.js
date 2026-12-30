// The owner's approved, bilingual category tree. The id is stable even if names
// or images are later edited from the admin. All subcategories are text-only.
const ORIGIN='https://aseel-pharmacy.pharmacynew2030.workers.dev';
const prefix='aseel-cat-';
const makeId=key=>prefix+key;
export const categoryImageUrl=key=>ORIGIN+'/assets/categories/'+key+'.webp';
const definitions=[
 ['otc','الأدوية اللاوصفية','OTC Medicines',[]],
 ['baby','العناية بالطفل والأم','Mother & Baby Care',[
  ['milk','حليب الأطفال والأغذية المناسبة','Infant Formula & Nutrition',[
   ['similac','سيميلاك','Similac'],
   ['isilac','إيزيلاك','Isilac'],
   ['humana','هيومانا','Humana'],
   ['pediasure','بيدياشور','PediaSure'],
   ['ronalac','رونالاك','Ronalac'],
   ['tobramil','توبراميل','Tobramil'],
   ['s26','إس-26','S-26'],
   ['cerelac','سيريلاك','Cerelac'],
   ['nan','نان','NAN'],
   ['primalac','بريمالاك','Primalac'],
   ['bebelac','بيبيلاك','Bebelac'],
   ['aptamil','أبتاميل','Aptamil'],
   ['biomil','بايوميل','Biomil'],
   ['nuralac','نيورالاك (المراعي)','Nuralac (Almarai)'],
   ['fabimilk','فابي ميلك','Fabimilk'],
   ['blemil','بليميل','Blemil'],
   ['nido','نيدو','Nido'],
   ['swisslac','سويسلاك','Swisslac'],
   ['novalac','نوفالاك','Novalac']
  ]],
  ['diapers','حفاضات الأطفال','Baby Diapers',[
   ['fine','فاين','Fine'],
   ['bambi','بامبي','Bambi'],
   ['teemo','تيمو','Teemo'],
   ['huggies','هجيز','Huggies'],
   ['pampers','بامبرز','Pampers'],
   ['babyjoy','بيبي جوي','BabyJoy']
  ]]
 ]],
 ['vitamins','الفيتامينات والمكملات','Vitamins & Supplements',[
  ['hair','فيتامينات الشعر','Hair Vitamins'],
  ['multi','الفيتامينات المتعددة','Multivitamins'],
  ['weight','التحكم بالوزن','Weight Management'],
  ['pregnancy','فيتامينات الحمل','Prenatal Vitamins'],
  ['bones','العظام والمفاصل','Bones & Joints'],
  ['immunity','المناعة','Immunity'],
  ['kids','فيتامينات الأطفال',"Children's Vitamins"],
  ['sexual','الصحة الجنسية','Sexual Health']
 ]],
 ['beauty','العناية التجميلية','Beauty Care',[
  ['makeup','المكياج ولوازم المكياج','Makeup & Accessories'],
  ['skin','العناية بالبشرة','Skincare'],
  ['nails','العناية بالأظافر','Nail Care'],
  ['lips','العناية بالشفاه','Lip Care']
 ]],
 ['personal','العناية الشخصية','Personal Care',[
  ['shower','جل الاستحمام','Shower Gel'],
  ['cream','كريمات ولوشن الجسم واليدين','Body & Hand Creams and Lotions'],
  ['fragrance','معطرات الجسم','Body Fragrances'],
  ['scrub','مقشرات الوجه والجسم','Face & Body Scrubs'],
  ['deodorant','مزيلات العرق','Deodorants']
 ]],
 ['women','العناية النسائية',"Women's Care",[
  ['pads','فوط صحية','Sanitary Pads'],
  ['razors','شفرات وأمواس نسائية',"Women's Razors & Blades"],
  ['hair-removal','مزيلات الشعر','Hair Removal'],
  ['intimate','العناية الحميمة','Intimate Care']
 ]],
 ['men','العناية الرجالية',"Men's Care",[
  ['razors','شفرات وأمواس الحلاقة الرجالية',"Men's Razors & Blades"],
  ['condoms','الواقيات الذكرية','Condoms'],
  ['lubricants','المزلقات الطبية','Medical Lubricants']
 ]],
 ['hair','العناية بالشعر','Hair Care',[
  ['shampoo','شامبو وبلسم الشعر','Shampoo & Conditioner'],
  ['dyes','صبغات الشعر والذقن','Hair & Beard Dyes'],
  ['oils','زيوت وكريمات الشعر','Hair Oils & Creams'],
  ['masks','ماسك وسيرم الشعر','Hair Masks & Serums']
 ]],
 ['oral','العناية بالفم والأسنان','Oral & Dental Care',[
  ['brush','فرش الأسنان','Toothbrushes'],
  ['paste','معجون الأسنان','Toothpaste'],
  ['floss','خيوط وسلكات الأسنان','Dental Floss & Interdental Picks'],
  ['rinse','غسول الفم','Mouthwash'],
  ['fresh','معطرات الفم','Breath Fresheners']
 ]],
 ['senior','العناية بكبار السن','Senior Care',[
  ['underpads','مفارش صحية','Underpads'],
  ['diapers','حفاضات كبار السن','Adult Diapers']
 ]],
 ['medical','الأجهزة والمستلزمات الطبية','Medical Devices & Supplies',[
  ['devices','أجهزة طبية','Medical Devices'],
  ['bandages','لصقات الجروح','Adhesive Bandages'],
  ['gauze','شاش وقطن طبي','Medical Gauze & Cotton'],
  ['masks','كمامات وقفازات طبية','Medical Masks & Gloves'],
  ['body-support','مشدات الجسم','Body Supports & Braces'],
  ['mobility','كراسي الحمام وعربات كبار السن','Shower Chairs & Wheelchairs']
 ]]
];
export function categoryRows(){
 const result=[];
 function walk(items,parentKey=null){
  items.forEach(([key,name,en,children=[]],i)=>{
   const full=parentKey?parentKey+'-'+key:key;
   result.push({id:makeId(full),name,en,parent:parentKey?makeId(parentKey):null,image:parentKey?'':categoryImageUrl(key),asset:null,sort:(i+1)*10});
   walk(children,full);
  });
 }
 walk(definitions);
 return result;
}
const approvedImages=new Set(definitions.map(([key])=>categoryImageUrl(key)));
export const isCategoryArtwork=url=>approvedImages.has(url);

// A scheduled, server-side, one-time transaction. No public mutation endpoint.
// Never overwrite another category, delete anything, or recreate an entry
// deliberately removed by the owner later. All 79 entries commit atomically.
export async function installCategoryCatalog(db,increment){
 const categories=db.collection('categories'),meta=db.collection('catalogMeta').doc('main');
 return db.runTransaction(async t=>{
  const prior=await t.get(meta);
  if(prior.data()?.categoryInstallation?.done)return prior.data().categoryInstallation;
  const existing=await t.get(categories);
  const rows=categoryRows(),current=new Map(existing.docs.map(d=>[d.id,d.data()]));
  const same=(a,b)=>a?.name===b.name&&a?.en===b.en&&a?.parent===b.parent;
  const conflicts=rows.filter(row=>current.has(row.id)?!same(current.get(row.id),row):
   [...current.entries()].some(([id,c])=>id!==row.id&&c.parent===row.parent&&(c.name?.trim()===row.name||c.en?.trim().toLowerCase()===row.en.toLowerCase())));
  if(conflicts.length)throw Error('Category installation stopped: existing category conflicts with the approved tree');
  let inserted=0;
  for(const row of rows)if(!current.has(row.id)){t.create(categories.doc(row.id),row);inserted++}
  const result={done:true,inserted,total:rows.length,roots:rows.filter(c=>!c.parent).length,at:Date.now()};
  t.set(meta,{version:increment(1),categoryInstallation:result},{merge:true});
  return result;
 });
}
