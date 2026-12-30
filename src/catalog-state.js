// Keep the catalogue in a loading state while the initial realtime version arrives.
export const catalogPending=(spec,configured)=>Boolean(spec&&configured);

// A single request for the current page; route changes invalidate earlier responses.
export function createPageGate(){
 let current=null;
 return {
  start(key){if(current?.key===key)return null;current={key};return current},
  owns(token){return current===token},
  finish(token){if(current===token)current=null},
  reset(){current=null},
 };
}
