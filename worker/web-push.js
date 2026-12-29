// RFC 8291 / 8188 encrypted Web Push, with RFC 8292 VAPID authentication.
// Chrome's browser push service (FCM), Firefox, Safari and Edge require no paid provider.
const enc=new TextEncoder();
const bytes=s=>enc.encode(s);
export const base64url=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export function decode64(s){if(typeof s!=='string'||! /^[A-Za-z0-9_-]+$/.test(s))throw Error('Invalid key');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0))}
const concat=(...xs)=>{const v=new Uint8Array(xs.reduce((s,x)=>s+x.length,0));let i=0;for(const x of xs){v.set(x,i);i+=x.length}return v};
const p256={name:'ECDH',namedCurve:'P-256'};
async function hkdf(ikm,salt,info,length){const k=await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},k,length*8))}
export function validEndpoint(endpoint){
 try{const u=new URL(endpoint);return typeof endpoint==='string'&&endpoint.length<=2048&&u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&(
   u.hostname==='fcm.googleapis.com'||u.hostname==='updates.push.services.mozilla.com'||u.hostname==='web.push.apple.com'||u.hostname.endsWith('.push.apple.com')||u.hostname.endsWith('.notify.windows.com')||u.hostname==='wns.windows.com')&&u.pathname.length>1;
 }catch{return false}
}
export async function validateSubscription(s){
 if(!s||!validEndpoint(s.endpoint)||typeof s.keys?.p256dh!=='string'||typeof s.keys?.auth!=='string')throw Error('Invalid subscription');
 const p=decode64(s.keys.p256dh),a=decode64(s.keys.auth);
 if(p.length!==65||p[0]!==4||a.length!==16)throw Error('Invalid subscription keys');
 await crypto.subtle.importKey('raw',p,p256,false,[]);
 return {endpoint:s.endpoint,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}};
}
export async function encryptPush(subscription,payload){
 const plaintext=bytes(JSON.stringify(payload));if(plaintext.length>3000)throw Error('Push payload too long');
 const ua=decode64(subscription.keys.p256dh),auth=decode64(subscription.keys.auth);
 const key=await crypto.subtle.generateKey(p256,true,['deriveBits']);
 const as=new Uint8Array(await crypto.subtle.exportKey('raw',key.publicKey));
 const pub=await crypto.subtle.importKey('raw',ua,p256,false,[]);
 const shared=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:pub},key.privateKey,256));
 const ikm=await hkdf(shared,auth,concat(bytes('WebPush: info\0'),ua,as),32);
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const cek=await hkdf(ikm,salt,bytes('Content-Encoding: aes128gcm\0'),16),nonce=await hkdf(ikm,salt,bytes('Content-Encoding: nonce\0'),12);
 const aes=await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']);
 const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},aes,concat(plaintext,new Uint8Array([2]))));
 const size=new Uint8Array(4);new DataView(size.buffer).setUint32(0,4096);
 return concat(salt,size,new Uint8Array([as.length]),as,encrypted);
}
export async function newVapid(){
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 return {publicKey:base64url(await crypto.subtle.exportKey('raw',pair.publicKey)),privateKey:base64url(await crypto.subtle.exportKey('pkcs8',pair.privateKey))};
}
export async function vapidAuthorization(endpoint,key,subject){
 const jwt=[{typ:'JWT',alg:'ES256'},{aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:subject}].map(x=>base64url(bytes(JSON.stringify(x)))).join('.');
 const privateKey=await crypto.subtle.importKey('pkcs8',decode64(key.privateKey),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},privateKey,bytes(jwt));
 return 'vapid t='+jwt+'.'+base64url(signature)+', k='+key.publicKey;
}
export async function sendWebPush(subscription,payload,key,subject,fetcher=fetch){
 if(!validEndpoint(subscription.endpoint))throw Error('Invalid push endpoint');
 const [body,authorization]=await Promise.all([encryptPush(subscription,payload),vapidAuthorization(subscription.endpoint,key,subject)]);
 return fetcher(subscription.endpoint,{method:'POST',redirect:'error',headers:{Authorization:authorization,'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'300',Urgency:'high'},body});
}
const HOUR=3600000,DAY=24*HOUR;
const docId=async endpoint=>base64url(await crypto.subtle.digest('SHA-256',bytes(endpoint)));
const AR_EN={'طلب جديد بانتظار المراجعة':'New order awaiting review','طلبك تحت المراجعة':'Your order is under review','تم تعديل الطلب من قبل الصيدلية لعدم توفر المنتج أو الكمية المطلوبة':'The pharmacy has revised your order','وافق العميل على تعديل الطلب':'Customer accepted the order revision','تم إلغاء الطلب':'Order cancelled','انتهت مهلة الموافقة':'Approval deadline expired','تقييم جديد لطلب تم تسليمه':'New order review','تم قبول الطلب':'Order accepted','خرج للتوصيل':'Out for delivery','تم التسليم':'Delivered','قيد المراجعة':'Under review','بانتظار موافقة العميل':'Awaiting customer approval','وافق العميل على التعديل':'Customer accepted the revision','تم استلام الطلب من قبل المتجر':'Order accepted'};
export function pushPayload(n,subscription){
 const en=subscription.lang==='en',title=en?(AR_EN[n.title]||'Order status updated'):n.title;
 return {id:n.id,mode:subscription.mode,title:(n.demo?(en?'Test · ':'اختبار · '):'')+title,body:en?'Open Aseel Pharmacy to view details.':'افتح متجر أسيل الدواء للاطلاع على التفاصيل.',route:n.orderId?(n.recipient==='admin'&&n.title.includes('تقييم')?'reviews':'order/'+n.orderId):'notifications',test:false};
}
export function createPush({db,fetcher=fetch,subject='https://aseel-pharmacy.pharmacynew2030.workers.dev'}){
 const keys=db.collection('private').doc('webPushVapid'),subs=db.collection('pushSubscriptions');
 let keyPromise;
 async function key(){
  if(!keyPromise)keyPromise=(async()=>{const s=await keys.get();if(s.exists)return s.data();const generated=await newVapid();return db.runTransaction(async t=>{const old=await t.get(keys);if(old.exists)return old.data();t.create(keys,generated);return generated})})().catch(e=>{keyPromise=null;throw e});
  return keyPromise;
 }
 async function register(uid,mode,lang,subscription){
  const clean=await validateSubscription(subscription),id=await docId(clean.endpoint);
  await subs.doc(id).set({...clean,uid,mode,lang:lang==='en'?'en':'ar',recipient:mode==='admin'?'admin':uid,expiresAt:Date.now()+180*DAY});
  return {ok:true,id};
 }
 async function remove(uid,endpoint){
  if(!validEndpoint(endpoint))throw Error('Invalid endpoint');
  const ref=subs.doc(await docId(endpoint));
  await db.runTransaction(async t=>{const old=await t.get(ref);if(old.exists&&old.data().uid===uid)t.delete(ref)});
  return {ok:true};
 }
 async function eligible(s){
  if(s.expiresAt<Date.now())return false;
  if(s.mode==='admin'){const staff=(await db.collection('staff').doc(s.uid).get()).data();return !!staff?.active&&(staff.role==='owner'||staff.permissions?.includes('notifications'))}
  return s.mode==='customer'&&s.recipient===s.uid;
 }
 async function deliver(d,payload,keyValue){
  const s=d.data();
  if(!await eligible(s))return false;
  const response=await sendWebPush(s,payload,keyValue,subject,fetcher);
  if(response.status===404||response.status===410){
   await db.runTransaction(async t=>{const current=await t.get(d.ref);if(current.exists&&current.data().uid===s.uid&&current.data().expiresAt===s.expiresAt)t.delete(d.ref)});
   return false;
  }
  return response.ok;
 }
 async function sendNotices(notices){
  for(const notice of notices){
   // Firestore/in-page notification is already committed, even if push cannot be sent.
   const ds=await subs.where('recipient','==',notice.recipient).limit(12).get();if(!ds.size)continue;
   const k=await key();await Promise.allSettled(ds.docs.map(d=>deliver(d,pushPayload(notice,d.data()),k)));
  }
 }
 async function test(uid,endpoint,mode){
  if(!validEndpoint(endpoint))throw Error('Invalid endpoint');
  const d=await subs.doc(await docId(endpoint)).get();
  if(!d.exists||d.data().uid!==uid||d.data().mode!==mode)return {ok:false};
  const en=d.data().lang==='en';
  const ok=await deliver(d,{id:crypto.randomUUID(),mode,title:en?'Aseel Pharmacy — test notification':'أسيل الدواء — إشعار تجريبي',body:en?'Notifications are enabled on this device.':'الإشعارات مفعلة على هذا الجهاز.',route:'notifications',test:true},await key());return {ok};
 }
 return {publicKey:async()=>({publicKey:(await key()).publicKey}),register,remove,sendNotices,test};
}
