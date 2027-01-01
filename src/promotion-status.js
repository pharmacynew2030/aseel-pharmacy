// Administrative display states only. Discount eligibility and storefront
// visibility remain governed by their existing rules.
export function offerStatus(offer,now=Date.now()){
 if(!offer)return 'missing';
 const start=offer.start?Date.parse(offer.start):null;
 const end=offer.end?Date.parse(offer.end):null;
 // Expiry is more informative than the manual switch, even when disabled.
 if(end!==null&&Number.isFinite(end)&&now>end)return 'expired';
 if(offer.enabled===false)return 'disabled';
 if((start!==null&&!Number.isFinite(start))||(end!==null&&!Number.isFinite(end))||
    (start!==null&&end!==null&&start>end))return 'invalid';
 if(start!==null&&now<start)return 'scheduled';
 return 'active';
}
export function bannerStatus(banner,offers,homeVisible=true,now=Date.now()){
 const offer=offers.find(o=>o.id===banner.offerId);
 const linked=offerStatus(offer,now);
 if(linked==='expired')return {phase:'expired',reason:'linked-expired'};
 if(!banner.enabled)return {phase:'disabled',reason:'banner-disabled'};
 if(linked!=='active')return {phase:linked,reason:'linked-'+linked};
 if(offer.demo)return {phase:'hidden',reason:'linked-demo'};
 if(!homeVisible)return {phase:'hidden',reason:'home-hidden'};
 return {phase:'active',reason:''};
}
// Existing active() accepts the exact end instant, so expiry starts at end + 1 ms.
export function nextPromotionBoundary(offers,now=Date.now()){
 let next=Infinity;
 for(const offer of offers){
  const start=offer.start?Date.parse(offer.start):NaN;
  const end=offer.end?Date.parse(offer.end)+1:NaN;
  for(const at of [start,end])if(Number.isFinite(at)&&at>now&&at<next)next=at;
 }
 return next===Infinity?null:next;
}
