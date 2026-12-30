import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readPhotoBatch,PHOTO_BATCH_SCHEMA,sameImportedProduct} from '../functions/photo-batch.js';
const categories=[{id:'root',name:'Main',parent:null},{id:'leaf',name:'Leaf',parent:'root'}];
const image=Buffer.from('RIFF1234WEBP0123456789012345').toString('base64');
const sample={id:'aseel-stock-123456789012345678901234',name:'Test product',en:'Test product English',price:1250,brand:'Brand',category:'leaf',category_path:['Main','Leaf'],image_webp:image};
const batch=(...products)=>({schema:PHOTO_BATCH_SCHEMA,products});
test('import validates exact category path, price, unique product and compressed WebP',()=>{
 const [r]=readPhotoBatch(batch(sample),categories);
 assert.equal(r.product.price,1250);assert.equal(r.product.category,'leaf');assert.equal(r.product.visible,true);
 assert.throws(()=>readPhotoBatch(batch({...sample,category_path:['Other','Leaf']}),categories),/القسم/);
 assert.throws(()=>readPhotoBatch(batch({...sample,price:0}),categories));
 assert.throws(()=>readPhotoBatch(batch(sample,{...sample,id:'aseel-stock-223456789012345678901234'}),categories),/متكرر/);
 assert.throws(()=>readPhotoBatch(batch({...sample,image_webp:'abc'}),categories));
 assert.equal(sameImportedProduct({...r.product,image:'https://res.cloudinary.com/cloud/image/upload/x.webp'},r.product),true);
 assert.equal(sameImportedProduct({...r.product,price:1400,image:'https://res.cloudinary.com/cloud/image/upload/x.webp'},r.product),false);
});
