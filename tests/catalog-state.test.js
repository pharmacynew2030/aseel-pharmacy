import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogPending,createPageGate} from '../src/catalog-state.js';
import {calculate,productRatings} from '../src/domain.js';
test('initial catalog stays pending until the realtime version can be fetched',()=>{
 assert.equal(catalogPending({visible:true,size:6},true),true);
 assert.equal(catalogPending(null,true),false);
 assert.equal(catalogPending({visible:true},false),false);
});
test('rapid repeated load-more requests coalesce; old routes cannot overwrite new results',()=>{
 const gate=createPageGate();
 const a=gate.start('all');
 assert(a);assert.equal(gate.start('all'),null);
 gate.reset();const b=gate.start('milk');assert(b);assert.equal(gate.owns(a),false);
 gate.finish(a);assert.equal(gate.owns(b),true);
 gate.finish(b);assert(gate.start('milk'));
});
test('card-only computation preserves price, offer and rating with a large loaded catalog',()=>{
 const product={id:'p',name:'Milk',en:'Milk',price:10000,category:'leaf',visible:true,ratingCount:2,ratingSum:9};
 const data={products:[...Array.from({length:4000},(_,i)=>({id:'other'+i,price:100,visible:true})),product],categories:[{id:'root',parent:null},{id:'leaf',parent:'root'}],offers:[{id:'sale',type:'percent',value:10,enabled:true,categories:['root']}],coupons:[],settings:{freeThreshold:10000,deliveryFee:1000},ratings:[]};
 const one={...data,products:[product]};
 assert.deepEqual(calculate([{id:'p',qty:1}],data),calculate([{id:'p',qty:1}],one));
 assert.deepEqual(productRatings(data,'p'),productRatings(one,'p'));
});
