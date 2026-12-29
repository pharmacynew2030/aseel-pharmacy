// The first image uses the existing image field; the remaining images use
// the same images field as product galleries. Old single-image banners work unchanged.
export const MAX_BANNER_IMAGES=8;
export const BANNER_INTERVAL_MS=4000;
export function bannerImageList(banner={}){
 const extra=Array.isArray(banner.images)?banner.images:[];
 return [...new Set([banner.image,...extra].filter(x=>typeof x==='string'&&x.length))].slice(0,MAX_BANNER_IMAGES);
}
export function bannerImageFields(urls){
 const [image='',...images]=bannerImageList({images:urls});
 return {image,images};
}
export function validBannerImages(banner,validImage){
 const primary=banner.image,extra=banner.images===undefined?[]:banner.images;
 return (primary===undefined||primary===''||(typeof primary==='string'&&validImage(primary)))&&
  Array.isArray(extra)&&extra.length+(primary?1:0)<=MAX_BANNER_IMAGES&&
  extra.every(x=>typeof x==='string'&&x.length>0&&validImage(x));
}
export function bannerSlides(banners){
 return banners.flatMap(banner=>{
  const images=bannerImageList(banner);
  return (images.length?images:['']).map((image,i)=>({banner,image,key:banner.id+':'+i+':'+image}));
 });
}
