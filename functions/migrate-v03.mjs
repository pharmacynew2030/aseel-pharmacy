// Dry run by default. Run with owner Application Default Credentials, before launch.
import {initializeApp,applicationDefault} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {normalizePhone,searchKeys} from './catalog-keys.js';
const projectId='aseel-pharmacy';
if(process.env.GCLOUD_PROJECT&&process.env.GCLOUD_PROJECT!==projectId)throw Error('Wrong project');
const app=initializeApp({credential:applicationDefault(),projectId}),db=getFirestore(app),auth=getAuth(app),apply=process.argv.includes('--apply');
const [customers,coupons,products,ratings,registry]=await Promise.all(['customers','coupons','products','ratings','phoneOwners'].map(n=>db.collection(n).get()));
const owners=new Map(),problems=[];
for(const c of customers.docs){
 try{
  const phone=normalizePhone(c.data().phone);const existing=owners.get(phone);
  if(existing&&existing!==c.id)throw Error('duplicate phone');
  const u=await auth.getUser(c.id);
  if(!u.email)throw Error('account needs email or Google migration');
  owners.set(phone,c.id);
 }catch(e){problems.push({customerId:c.id,reason:e.code||e.message})}
}
for(const r of registry.docs)if(owners.has(r.id)&&owners.get(r.id)!==r.data().uid)problems.push({registryId:r.id,reason:'existing UID conflict'});
for(const c of coupons.docs)if(c.data().phone){try{if(!owners.has(normalizePhone(c.data().phone)))throw Error('no matching customer')}catch(e){problems.push({couponId:c.id,reason:e.message})}}
if(problems.length){console.error(JSON.stringify(problems,null,2));throw Error('Resolve migration conflicts before applying; no writes made.')}
console.log(JSON.stringify({mode:apply?'apply':'dry-run',customers:customers.size,coupons:coupons.size,products:products.size,ratings:ratings.size}));
if(apply){
 const stats=new Map();for(const r of ratings.docs){const {productId,stars}=r.data();const s=stats.get(productId)||{ratingSum:0,ratingCount:0};s.ratingSum+=stars;s.ratingCount++;stats.set(productId,s)}
 const writer=db.bulkWriter(),writes=[];
 for(const [phone,uid] of owners){writes.push(writer.set(db.collection('phoneOwners').doc(phone),{uid}),writer.update(db.collection('customers').doc(uid),{phone,email:(await auth.getUser(uid)).email}));}
 for(const c of coupons.docs){const phone=c.data().phone?normalizePhone(c.data().phone):'';writes.push(writer.update(c.ref,{phone,customerId:phone?owners.get(phone):''}));}
 for(const p of products.docs)writes.push(writer.update(p.ref,{id:p.id,searchKeys:searchKeys(p.data()),...(stats.get(p.id)||{ratingCount:0,ratingSum:0})}));
 const results=Promise.allSettled(writes);await writer.close();const outcomes=await results;if(outcomes.some(x=>x.status==='rejected'))throw Error('Some writes failed; review and rerun migration');await db.doc('catalogMeta/main').set({version:FieldValue.increment(1)},{merge:true});console.log('Migration finished');
}
await db.terminate();
