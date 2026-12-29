import test from 'node:test';
import assert from 'node:assert/strict';
import {base64url,decode64,validEndpoint,validateSubscription,encryptPush,newVapid,vapidAuthorization,sendWebPush,pushPayload} from '../worker/web-push.js';
const enc=new TextEncoder(),dec=new TextDecoder();
const concat=(...xs)=>Buffer.concat(xs.map(x=>Buffer.from(x)));
async function derive(ikm,salt,info,len){const k=await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']);return crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},k,len*8)}
async function device(){
 const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),pub=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)),auth=crypto.getRandomValues(new Uint8Array(16));
 return {pair,pub,auth,subscription:{endpoint:'https://fcm.googleapis.com/fcm/send/example',keys:{p256dh:base64url(pub),auth:base64url(auth)}}};
}
test('Web push encryption decrypts on subscriber device, including Arabic content',async()=>{
 const {pair,pub,auth,subscription}=await device(),payload={title:'خرج للتوصيل',route:'order/a'};
 const encrypted=await encryptPush(subscription,payload),salt=encrypted.slice(0,16),rs=new DataView(encrypted.buffer).getUint32(16),len=encrypted[20],ephemeral=encrypted.slice(21,21+len),cipher=encrypted.slice(21+len);
 assert.equal(rs,4096);assert.equal(len,65);
 const ep=await crypto.subtle.importKey('raw',ephemeral,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const shared=await crypto.subtle.deriveBits({name:'ECDH',public:ep},pair.privateKey,256);
 const ikm=await derive(shared,auth,concat(enc.encode('WebPush: info\0'),pub,ephemeral),32);
 const key=await derive(ikm,salt,enc.encode('Content-Encoding: aes128gcm\0'),16),nonce=await derive(ikm,salt,enc.encode('Content-Encoding: nonce\0'),12);
 const aes=await crypto.subtle.importKey('raw',key,'AES-GCM',false,['decrypt']),plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce},aes,cipher));
 assert.equal(plain.at(-1),2);assert.deepEqual(JSON.parse(dec.decode(plain.slice(0,-1))),payload);
});
test('VAPID signature, recipient audience, short expiry and safe endpoint verification',async()=>{
 const k=await newVapid(),endpoint='https://web.push.apple.com/example',auth=await vapidAuthorization(endpoint,k,'https://example.com');
 const [token,pub]=auth.replace('vapid t=','').split(', k='),parts=token.split('.');assert.equal(pub,k.publicKey);
 const claims=JSON.parse(dec.decode(decode64(parts[1])));assert.equal(claims.aud,'https://web.push.apple.com');assert(claims.exp<Math.floor(Date.now()/1000)+86400);
 const publicKey=await crypto.subtle.importKey('raw',decode64(pub),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 assert(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},publicKey,decode64(parts[2]),enc.encode(parts[0]+'.'+parts[1])));
 for(const bad of ['https://evil.example/abc','https://fcm.googleapis.com.evil.example/a','http://fcm.googleapis.com/a','https://fcm.googleapis.com:444/a','https://name:secret@fcm.googleapis.com/a','https://127.0.0.1/a'])assert(!validEndpoint(bad));
 assert(validEndpoint(endpoint));assert(validEndpoint('https://updates.push.services.mozilla.com/wpush/v2/example'));
 const {subscription}=await device();await validateSubscription(subscription);
 await assert.rejects(validateSubscription({...subscription,keys:{...subscription.keys,auth:'bad'}}));
 const result=await sendWebPush(subscription,{title:'New order'},k,'https://example.com',async(url,options)=>{
  assert.equal(url,subscription.endpoint);assert.equal(options.redirect,'error');assert.equal(options.headers['Content-Encoding'],'aes128gcm');assert.equal(options.headers.TTL,'300');assert(options.body.length>100);return new Response(null,{status:201});
 });assert(result.ok);
});
test('Push contains no personal notes, customer contact details, prices or order contents',()=>{
 const n={id:'1',orderId:'a',recipient:'customer',title:'خرج للتوصيل',body:'private address and personal message',demo:false};
 const d=pushPayload(n,{mode:'customer',lang:'en'});assert.equal(d.title,'Out for delivery');assert.equal(d.route,'order/a');assert(!JSON.stringify(d).includes('private'));
 assert.equal(pushPayload({...n,demo:true},{mode:'customer',lang:'ar'}).title,'اختبار · خرج للتوصيل');
});
