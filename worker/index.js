import {loadStorefront,cachedStorefront,evictStorefront} from './storefront.js';
import {createPush} from './web-push.js';
import {createService} from '../functions/service.js';
import {installCategoryCatalog} from '../functions/category-catalog.js';
import {firestore,increment} from './firestore.js';
import {googleCredentials,HttpsError} from './google-auth.js';
const error=(code,message)=>{throw new HttpsError(code,message)};
const statuses={'unauthenticated':401,'permission-denied':403,'invalid-argument':400,'failed-precondition':409,'already-exists':409,'not-found':404,'resource-exhausted':429,'unavailable':503,'internal':500};
// Accept the usual copied Cloudinary cloud-name formats without leaking credentials.
const cleanSetting=value=>typeof value==='string'?value.trim().replace(/^(['"])([\s\S]*)\1$/,'$2').trim():'';
export function cloudinaryName(value){
 let name=cleanSetting(value).replace(/^(?:CLOUDINARY_CLOUD_NAME|CLOUDINARY_URL)\s*=\s*/i,'');
 name=cleanSetting(name);
 if(name.startsWith('cloudinary://')){
  try{name=new URL(name).hostname}catch{return ''}
 }else if(name.startsWith('https://res.cloudinary.com/')){
  try{name=new URL(name).pathname.split('/')[1]||''}catch{return ''}
 }
 return /^[A-Za-z0-9_-]+$/.test(name)?name:'';
}
const imageConfig=env=>({cloud:cloudinaryName(env.CLOUDINARY_CLOUD_NAME),apiKey:cleanSetting(env.CLOUDINARY_API_KEY),secret:cleanSetting(env.CLOUDINARY_API_SECRET)});
const secureImage=(url,cloud)=>{try{const u=new URL(url);return !!cloud&&u.origin==='https://res.cloudinary.com'&&u.pathname.startsWith('/'+cloud+'/image/upload/')&&!u.username&&!u.password}catch{return false}};
async function readBody(req,max){
 if(Number(req.headers.get('content-length'))>max)error('invalid-argument','حجم البيانات أكبر من المسموح');
 const reader=req.body?.getReader();if(!reader)return new Uint8Array();
 const chunks=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();error('invalid-argument','حجم البيانات أكبر من المسموح')}chunks.push(value)}
 const result=new Uint8Array(size);let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.length}return result;
}
async function upload(req,env,fetcher){
 const {cloud,apiKey,secret}=imageConfig(env);
 if(!cloud)error('failed-precondition','اسم حساب Cloudinary غير صحيح أو غير موجود');
 if(!apiKey||!secret)error('failed-precondition','مفاتيح خدمة الصور غير مكتملة');
 if(req.headers.get('content-type')!=='image/webp')error('invalid-argument','ارفع صورة WebP مضغوطة');
 const bytes=await readBody(req,500000);
 if(bytes.length<20||String.fromCharCode(...bytes.slice(0,4))!=='RIFF'||String.fromCharCode(...bytes.slice(8,12))!=='WEBP')error('invalid-argument','ملف الصورة غير صالح');
 const params={overwrite:'false',public_id:'aseel/'+crypto.randomUUID(),timestamp:String(Math.floor(Date.now()/1000))};
 const signature=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(Object.keys(params).sort().map(k=>k+'='+params[k]).join('&')+secret)));
 const form=new FormData();for(const [k,v] of Object.entries(params))form.append(k,v);form.append('signature',Array.from(signature,b=>b.toString(16).padStart(2,'0')).join(''));form.append('api_key',apiKey);form.append('file',new Blob([bytes],{type:'image/webp'}),'photo.webp');
 const res=await fetcher('https://api.cloudinary.com/v1_1/'+cloud+'/image/upload',{method:'POST',body:form});
 const d=await res.json();if(!res.ok||!secureImage(d.secure_url,cloud))error('failed-precondition','تعذر رفع الصورة، راجع حصة Cloudinary وإعدادات الصور');
 return {url:d.secure_url};
}
// Dependency injection only in tests; deployment uses Google OAuth and real Firestore.
export function createWorker(deps={}){
 let categoriesInstalled=false;
 const build=(env,ctx)=>{
  const g=deps.google||googleCredentials(env,deps.fetcher);
  const db=firestore({project:g.project,accessToken:g.accessToken,base:deps.firestoreBase,fetcher:deps.fetcher});
  const push=createPush({db,fetcher:deps.fetcher||fetch});
  const onNotices=notices=>{
   const work=push.sendNotices(notices).catch(e=>console.warn('Background notifications unavailable',e.code||e.name));
   if(ctx?.waitUntil)ctx.waitUntil(work);
  };
  return {g,db,service:createService({db,auth:g.auth,HttpsError,increment,push,onNotices,demoToolsEnabled:false,validImage:u=>secureImage(u,cloudinaryName(env.CLOUDINARY_CLOUD_NAME))})};
 };
 return {
  async fetch(req,env,ctx){
   const url=new URL(req.url);
   if(req.method==='GET'&&url.pathname==='/'&&env.ASSETS){url.pathname='/index.html';return env.ASSETS.fetch(new Request(url,req))}
   const origin=req.headers.get('origin'),allowed=(env.ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean),cors=origin&&(allowed.includes(origin)||origin===url.origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin'}:{};
   const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...cors};
   const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
   if(origin&&!cors['Access-Control-Allow-Origin'])return reply({error:{message:'Origin not allowed'}},403);
   const path=new URL(req.url).pathname;
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors,'Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'3600'}});
   if(path==='/health'&&req.method==='GET')return reply({service:'aseel-api',version:'0.6.19',webPush:true,configured:!!(env.FIREBASE_SERVICE_ACCOUNT&&imageConfig(env).cloud&&imageConfig(env).apiKey&&imageConfig(env).secret),imageService:!imageConfig(env).cloud?'invalid-cloud-name':!imageConfig(env).apiKey||!imageConfig(env).secret?'missing-credentials':'configured'});
   const homeCache=deps.storefrontCache??globalThis.caches?.default;
   if(path==='/storefront'&&req.method==='GET'){
    try{
     const {response,hit}=await cachedStorefront({origin:url.origin,cache:homeCache,ctx,load:async()=>{const {g,db}=build(env,ctx);await g.accessToken();return loadStorefront(db)}});
     return new Response(response.body,{status:200,headers:{...headers,'Cache-Control':'public, max-age=5','X-Storefront-Cache':hit?'HIT':'MISS'}});
    }catch(e){console.warn('Storefront bootstrap unavailable',e.code||e.name);return reply({error:{message:'تعذر تحميل واجهة المتجر مؤقتاً'}},503)}
   }
   if(req.method!=='POST'||!['/api','/upload'].includes(path))return reply({error:{message:'Not found'}},404);
   try{
    const bearer=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];if(!bearer)error('unauthenticated','سجّل الدخول أولاً');
    const {g,service}=build(env,ctx),auth=await g.verifyToken(bearer);
    if(path==='/upload'){await service.authorizeUpload(auth.uid);return reply({result:await upload(req,env,deps.fetcher||fetch)})}
    let data;try{data=JSON.parse(new TextDecoder().decode(await readBody(req,512000)))}catch(e){if(e instanceof HttpsError)throw e;error('invalid-argument','بيانات الطلب غير صالحة')}
    if(!data||typeof data!=='object'||Array.isArray(data))error('invalid-argument','بيانات الطلب غير صالحة');
    const result=await service.api({auth,data});
    if(data.action==='catalogChanges'||data.action==='setDemoMode')await evictStorefront(homeCache,url.origin);
    return reply({result});
   }catch(e){if(!(e instanceof HttpsError))console.error('Worker operation failure',e.code||e.name);return reply({error:{code:e instanceof HttpsError?e.code:'internal',message:e instanceof HttpsError?e.message:'تعذر الاتصال بالخادم، حاول لاحقاً'}},e instanceof HttpsError?statuses[e.code]||400:500)}
  },
  async scheduled(_event,env,ctx){
   const {g,db,service}=build(env,ctx);
   ctx.waitUntil(service.expireOrders());
   if(g.project==='aseel-pharmacy'&&!categoriesInstalled)ctx.waitUntil(installCategoryCatalog(db,increment).then(async result=>{categoriesInstalled=result.done;if(result.done)await evictStorefront(deps.storefrontCache??globalThis.caches?.default,'https://aseel-pharmacy.pharmacynew2030.workers.dev')}));
  }
 };
}
export default createWorker();
