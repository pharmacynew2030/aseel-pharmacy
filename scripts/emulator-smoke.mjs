import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {initializeApp as initClient,deleteApp} from 'firebase/app';
import {getAuth as clientAuth,connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';
import {getFirestore as clientFirestore,connectFirestoreEmulator,doc,getDoc,setDoc,collection,query,where,onSnapshot,getDocs} from 'firebase/firestore';
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';
const require=createRequire(new URL('../functions/package.json',import.meta.url));
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
process.env.GCLOUD_PROJECT='demo-aseel';
const {getAuth}=require('firebase-admin/auth'),{getFirestore}=require('firebase-admin/firestore');
const {api}=await import('../functions/index.js');const db=getFirestore(),adminAuth=getAuth();const express=require('express');const expressApp=express();expressApp.use(express.json());expressApp.all('/demo-aseel/me-central2/api',api);const server=expressApp.listen(5001,'127.0.0.1');
const cfg={projectId:'demo-aseel',apiKey:'demo-key',authDomain:'demo-aseel.firebaseapp.com',appId:'1:123:web:demo'};
const apps=[];
const unique=Date.now().toString(36);
const email=role=>role+'-'+unique+'@test.invalid',pass='emulator-only-test-password';
async function seed(role,phone){
 const u=await adminAuth.createUser({email:email(role),password:pass,...(phone?{phoneNumber:phone}:{})});return u.uid;
}
async function client(role){
 const app=initClient(cfg,role+'-'+unique);apps.push(app);const auth=clientAuth(app),fire=clientFirestore(app),fn=getFunctions(app,'me-central2');connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(fire,'127.0.0.1',8080);connectFunctionsEmulator(fn,'127.0.0.1',5001);await signInWithEmailAndPassword(auth,email(role),pass);return {app,auth,fire,api:async(action,params={})=>(await httpsCallable(fn,'api')({action,...params})).data};
}
const cPhone='+966500000101',otherPhone='+966500000102';
const ownerId=await seed('owner'),employeeId=await seed('employee'),customerId=await seed('customer',cPhone),otherId=await seed('other',otherPhone);
await db.doc('staff/'+ownerId).set({name:'Owner',role:'owner',username:'owner',permissions:[],active:true});
await db.doc('staff/'+employeeId).set({name:'Employee',role:'employee',username:'employee',permissions:['products'],active:true});
const owner=await client('owner'),employee=await client('employee'),customer=await client('customer'),other=await client('other');
const settings={name:'صيدلية أسيل الدواء الطبية',nameEn:'Aseel',logo:'',phone:'+966500000103',branch:{lat:26.3,lng:43.9},deliveryReady:true,radiusKm:5,deliveryFee:1000,freeThreshold:10000,payments:[{id:'cash',label:'الدفع عند الاستلام',enabled:true},{id:'card',label:'الدفع بالبطاقة البنكية عند التوصيل',enabled:true}]};
const cat={id:'skin',name:'العناية',en:'Care',parent:null,image:''};
const prod=(id,price,visible=true)=>({id,name:'منتج '+id,en:'Product '+id,price,category:'skin',visible,image:'',description:'',brand:''});
const coupon=(id,phone,value)=>({id,name:id,phone,type:'percent',value,min:0,enabled:true,categories:[],products:[]});
try{
 await owner.api('catalogChanges',{changes:[{collection:'settings',id:'main',value:settings},{collection:'categories',id:'skin',value:cat},...['p1','p2','draft'].map((id,i)=>({collection:'products',id,value:prod(id,i===0?5000:6000,i!==2)})),{collection:'coupons',id:'general',value:coupon('general','',10)},{collection:'coupons',id:'private',value:coupon('private',cPhone,30)}]});
 await assert.rejects(employee.api('catalogChanges',{changes:[{collection:'settings',id:'main',value:settings}]}));
 await assert.rejects(setDoc(doc(customer.fire,'products','p1'),{price:1}));
 await assert.rejects(getDoc(doc(other.fire,'coupons','private')));
 await assert.rejects(getDoc(doc(customer.fire,'products','draft')));
 assert((await getDoc(doc(customer.fire,'coupons','private'))).exists());
 await customer.api('profile',{name:'Test customer',whatsappOptIn:false});
 await other.api('profile',{name:'Other'});
 await assert.rejects(customer.api('addresses',{addresses:[{id:'outside',name:'Outside',lat:0,lng:0}]}),/خارج نطاق/);
 await customer.api('addresses',{addresses:[{id:'home',name:'Home',lat:26.3,lng:43.9}]});
 await assert.rejects(customer.api('submit',{requestId:'bad',cart:[{id:'p1',qty:1}],addressId:'home',payment:'mada'}));
 let received=false;
 const live=new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{stop();reject(Error('Realtime listener timed out'))},15000);const stop=onSnapshot(query(collection(owner.fire,'orders')),snap=>{if(snap.docs.some(d=>d.data().userId===customerId)){received=true;clearTimeout(timeout);stop();resolve()}},reject)});
 const request={requestId:'first',cart:[{id:'p1',qty:1},{id:'p2',qty:1}],addressId:'home',payment:'cash'};
 const order=await customer.api('submit',request);await live;assert(received);
 const repeat=await customer.api('submit',request);assert.equal(repeat.id,order.id);
 const ref=doc(customer.fire,'orders',order.id);
 let snap=await getDoc(ref);assert.equal(snap.data().status,'review');assert.equal(snap.data().bill.coupon.id,'private');assert.equal(snap.data().bill.total,7700);
 await assert.rejects(getDoc(doc(other.fire,'orders',order.id)));
 await assert.rejects(other.api('respond',{orderId:order.id,accept:true}));
 await assert.rejects(employee.api('transition',{orderId:order.id,next:'accepted'}));
 await owner.api('amend',{orderId:order.id,cart:[{id:'p1',qty:1}],note:'الصنف الثاني غير متوفر'});
 snap=await getDoc(ref);assert.equal(snap.data().revision.expiresAt-snap.data().history.at(-1).at,300000);
 assert.equal(snap.data().revision.reason,'تم تعديل الطلب من قبل الصيدلية لعدم توفر المنتج أو الكمية المطلوبة');
 const notice=await getDocs(query(collection(customer.fire,'notifications'),where('recipient','==',customerId)));assert(notice.docs.some(n=>n.data().title.startsWith('تم تعديل الطلب')));
 await customer.api('respond',{orderId:order.id,accept:true});
 for(const next of ['accepted','delivery','delivered'])await owner.api('transition',{orderId:order.id,next});
 await customer.api('review',{orderId:order.id,service:5,comment:'Test',items:[{id:'p1',stars:4,comment:'Test product'}]});
 await assert.rejects(customer.api('review',{orderId:order.id,service:5,items:[{id:'p1',stars:4}]}));
 assert.equal((await getDoc(ref)).data().review.items[0].stars,4);
 assert((await getDocs(collection(customer.fire,'ratings'))).docs.some(r=>r.data().productId==='p1'));
 const late=await customer.api('submit',{...request,requestId:'late'});
 await owner.api('amend',{orderId:late.id,cart:[{id:'p1',qty:1}],note:''});
 await db.doc('orders/'+late.id).update({'revision.expiresAt':Date.now()-20});
 const res=await customer.api('respond',{orderId:late.id,accept:true});assert.equal(res.status,'cancelled');
 console.log('PASS: Firebase emulator real-time orders, authorization, pricing, coupon privacy, address radius, duplicate prevention, 5-minute expiry, revision, delivery and review.');
}finally{await Promise.all(apps.map(a=>deleteApp(a)));await db.terminate();server.close();}
