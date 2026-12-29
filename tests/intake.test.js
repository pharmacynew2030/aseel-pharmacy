import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeBarcode,validateIntake,parseCsv} from '../functions/product-intake.js';
test('retain GTIN leading zeros, extract only GTIN from GS1; do not save serial numbers',()=>{
 assert.equal(normalizeBarcode('0123456789012'),'00123456789012');
 assert.equal(normalizeBarcode(']d201012345678901281725123121SERIAL'),'01234567890128');
 assert.equal(normalizeBarcode('123456789012'),normalizeBarcode('0123456789012'));
 assert.equal(normalizeBarcode('ABC123'),'');
});
test('unfinished image/barcode drafts allowed but publishing requires actual names, price, and category',()=>{
 const product={name:'',en:'',image:'https://image.invalid',barcode:'',price:0,category:'',visible:false};
 assert.equal(validateIntake(product),'');assert.ok(validateIntake({...product,visible:true}));
 assert.ok(validateIntake({...product,image:''}));
 assert.equal(validateIntake({...product,name:'منتج اختباري',en:'Test',price:500,category:'c',visible:true}),'');
});
test('CSV supports Arabic UTF-8 BOM, quoted fields, newline and leading zeros',()=>{
 assert.deepEqual(parseCsv('\ufeffالاسم,الباركود\r\n"أ,ب",0123456789012\r\n'),[['الاسم','الباركود'],['أ,ب','0123456789012']]);
 assert.deepEqual(parseCsv('name;price\n"a\nb";12'),[['name','price'],['a\nb','12']]);
 assert.throws(()=>parseCsv('"unterminated'));
});
