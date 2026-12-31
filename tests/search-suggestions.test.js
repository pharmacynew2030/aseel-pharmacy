import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestionSpec,suggestionTerm,visibleSuggestions,nextSuggestion,SUGGESTION_LIMIT,SUGGESTION_DELAY} from '../src/search-suggestions.js';
import {searchKeys} from '../src/catalog-keys.js';

test('suggestions use the same bilingual, indexed catalogue query, with a small limit',()=>{
 assert.equal(suggestionSpec('  '),null);
 assert.equal(suggestionSpec('ب'),null);
 assert.equal(suggestionSpec('P'),null);
 const product={name:'حفاضات أطفال بامبرز بيبي دراي',en:'Pampers Baby Dry',brand:'Pampers'};
 for(const text of ['بام','PAM','  أَطـفال  ','Baby D']){
  const spec=suggestionSpec(text);
  assert.deepEqual(spec,{visible:true,size:6,search:suggestionTerm(text)});
  assert.ok(searchKeys(product).includes(spec.search));
 }
 assert.ok(SUGGESTION_DELAY>=200);
 assert.ok(suggestionTerm('a'.repeat(80)).length<=40);
});

test('suggestions omit demos, drafts and duplicates; preserve visible out-of-stock products',()=>{
 const rows=[{id:'draft',visible:false},{id:'demo',visible:true,demo:true},{id:'sold',visible:true,outOfStock:true},{id:'sold',visible:true,outOfStock:true},...Array.from({length:10},(_,i)=>({id:'p'+i,visible:true}))];
 const shown=visibleSuggestions(rows);
 assert.equal(shown.length,SUGGESTION_LIMIT);
 assert.equal(shown[0].id,'sold');
 assert.equal(shown[0].outOfStock,true);
 assert.ok(shown.every(p=>p.visible&&!p.demo));
 assert.equal(new Set(shown.map(p=>p.id)).size,shown.length);
});

test('keyboard navigation wraps, and never selects an absent result',()=>{
 assert.equal(nextSuggestion(-1,1,0),-1);
 assert.equal(nextSuggestion(-1,1,6),0);
 assert.equal(nextSuggestion(-1,-1,6),5);
 assert.equal(nextSuggestion(0,-1,6),5);
 assert.equal(nextSuggestion(5,1,6),0);
 assert.equal(nextSuggestion(2,1,6),3);
 assert.equal(nextSuggestion(8,1,3),0);
});
