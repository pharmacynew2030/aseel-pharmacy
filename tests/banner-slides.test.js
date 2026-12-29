import test from 'node:test';
import assert from 'node:assert/strict';
import {bannerImageList,bannerImageFields,bannerSlides,validBannerImages,MAX_BANNER_IMAGES,BANNER_INTERVAL_MS} from '../functions/banner-slides.js';

test('Existing banners with a single image remain compatible',()=>{
 const banner={id:'a',image:'a.jpg',offerId:'offer-a'};
 assert.deepEqual(bannerImageList(banner),['a.jpg']);
 assert.deepEqual(bannerSlides([banner]),[{banner,image:'a.jpg',key:'a:0:a.jpg'}]);
 assert.equal(bannerSlides([{id:'empty'}]).length,1);
});
test('Banner images follow the saved sequence, including reorder and delete',()=>{
 const banner={id:'a',...bannerImageFields(['two','one','three','two'])};
 assert.deepEqual(banner,{id:'a',image:'two',images:['one','three']});
 assert.deepEqual(bannerSlides([banner,{id:'b',image:'four'}]).map(s=>s.image),['two','one','three','four']);
 assert.deepEqual(bannerImageFields(['three','two']),{image:'three',images:['two']});
 assert.deepEqual(bannerImageFields([]),{image:'',images:[]});
 assert.equal(BANNER_INTERVAL_MS,4000);
});
test('Reject invalid, oversized and untrusted banner image arrays',()=>{
 const valid=x=>x.startsWith('https://trusted.example/');
 const images=Array.from({length:MAX_BANNER_IMAGES},(_,i)=>'https://trusted.example/'+i);
 assert.equal(validBannerImages(bannerImageFields(images),valid),true);
 assert.equal(validBannerImages({image:images[0],images},valid),false);
 assert.equal(validBannerImages({image:images[0],images:['https://untrusted.example/a']},valid),false);
 assert.equal(validBannerImages({image:images[0],images:'x'},valid),false);
 assert.equal(validBannerImages({image:images[0],images:[null]},valid),false);
 assert.equal(validBannerImages({image:images[0]},valid),true);
});
