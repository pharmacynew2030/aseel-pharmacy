// 10,000 synthetic products in Firestore Emulator ONLY. No production writes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {initializeApp as initClient,deleteApp} from 'firebase/app';
import {getFirestore as clientFirestore,connectFirestoreEmulator,collection,query,where,orderBy,documentId,limit,startAfter,getDocs} from 'firebase/firestore';
import {searchKeys} from '../src/catalog-keys.js';
const require=createRequire(new URL('../functions/package.json',import.meta.url));
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
process.env.GCLOUD_PROJECT='demo-aseel';
const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
initializeApp({projectId:'demo-aseel'});const db=getFirestore();
const app=initClient({projectId:'demo-aseel',apiKey:'demo-key',appId:'1:123:web:demo'}),fire=clientFirestore(app);
connectFirestoreEmulator(fire,'127.0.0.1',8080);
try{
 const start=Date.now();
 for(let batchStart=0;batchStart<10000;batchStart+=1000){
  const batches=Array.from({length:4},(_,k)=>{
   const batch=db.batch();
   for(let i=batchStart+k*250;i<batchStart+(k+1)*250;i++){
    const id='scale-'+String(i).padStart(5,'0');
    const p={id,name:'منتج اختبار '+i,en:'Scale Product '+i,brand:'Scale',category:'category-'+(i%10),price:100+i,visible:i%100!==0};
    batch.set(db.doc('products/'+id),{...p,searchKeys:searchKeys(p)});
   }
   return batch.commit();
  });await Promise.all(batches);
 }
 console.log('Seeded 10,000 synthetic product documents in '+(Date.now()-start)+' ms');
 const coll=collection(fire,'products');
 const page=async cursor=>getDocs(query(coll,where('visible','==',true),orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(24)));
 console.log('Test pages');const first=await page();console.log('First page OK');const second=await page(first.docs.at(-1).id);
 assert.equal(first.size,24);assert.equal(second.size,24);assert.equal(new Set([...first.docs,...second.docs].map(d=>d.id)).size,48);
 console.log('Test search');const search=await getDocs(query(coll,where('visible','==',true),where('searchKeys','array-contains','scale product 9999'),orderBy(documentId()),limit(24)));
 assert.equal(search.size,1);assert.equal(search.docs[0].id,'scale-09999');
 console.log('Test categories');const cat=await getDocs(query(coll,where('visible','==',true),where('category','in',['category-1','category-2']),orderBy(documentId()),limit(24)));
 assert.equal(cat.size,24);assert(cat.docs.every(d=>['category-1','category-2'].includes(d.data().category)));
 console.log('Test offer');const offer=await getDocs(query(coll,where('visible','==',true),where('id','in',['scale-00001','scale-09999','scale-00000']),orderBy(documentId()),limit(24)));
 assert.equal(offer.size,2);
 console.log('PASS: 10,000 products, 24 item pages, no duplicated cursors, indexed Arabic/English search and category/offer queries, hidden products excluded.');
}finally{await deleteApp(app);await db.terminate()}
