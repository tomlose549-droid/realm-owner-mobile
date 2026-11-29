// Browser-page zoom is separate from the world's own pointer-based map zoom.
// Also update an older cached HTML entry without reloading or touching saves.
export function configureMobileViewport(doc=document){
 const viewport=doc.querySelector('meta[name="viewport"]');
 if(viewport)viewport.setAttribute('content','width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no');
 const stop=event=>{if(event.cancelable)event.preventDefault();};
 // Safari supplies gesture events independently of Pointer Events. Do not cancel
 // touchstart/touchend: native dialog scrolling, repeated taps and two-hand input
 // must continue to receive their original events.
 for(const type of ['gesturestart','gesturechange'])doc.addEventListener(type,stop,{passive:false});
 return ()=>{for(const type of ['gesturestart','gesturechange'])doc.removeEventListener(type,stop);};
}
