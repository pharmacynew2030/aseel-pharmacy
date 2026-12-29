export const testCategory='aseel-test-category';
export const testBranch={lat:26.3,lng:43.9};
export const testAddress={id:'aseel-test-address',name:'موقع اختبار — لا يوجد توصيل فعلي',lat:testBranch.lat,lng:testBranch.lng};
export function demoSettings(settings){return settings.demoMode?{...settings,branch:testBranch,deliveryReady:true,radiusKm:5,deliveryFee:500,freeThreshold:10000}:settings}
export const demoProducts=[
 ['baby','مستلزمات العناية بالطفل','Baby care essentials',3900,1],['hygiene','مجموعة العناية الشخصية','Personal care set',2500,2],['firstaid','مجموعة الإسعافات الأولية','First aid supplies',3200,4],['skin','مجموعة العناية بالبشرة','Skincare set',2900,5],['diapers','حفاضات أطفال','Baby diapers',4500,7],['wash','مجموعة الاستحمام','Bath care set',1900,2]
].map(([key,name,en,price,asset])=>({id:'aseel-test-'+key,name:'تجريبي — '+name,en:'DEMO — '+en,price,category:testCategory,description:'بيانات اختبار فقط، ليست للبيع.',descriptionEn:'Test data only. Not for sale.',brand:'',barcode:'',image:'',images:[],asset,demo:true}));
