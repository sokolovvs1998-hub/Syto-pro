(function install(root){
  "use strict";
  function metrics({height,offsetTop=0,layoutHeight,scale=1,editing=false}){
    if(!Number.isFinite(layoutHeight)||layoutHeight<=0)throw Error("Invalid layout height");
    const h=Number.isFinite(height)&&height>0?Math.round(height):Math.round(layoutHeight);
    const zoomed=Math.abs(scale-1)>.05;
    const inset=zoomed?0:Math.max(0,Math.round(layoutHeight-h-Math.max(0,offsetTop)));
    return {height:h,inset,compact:!zoomed&&h<520,editing:!zoomed&&editing,zoomed};
  }
  function scrollDelta(field,area,margin=12){
    if(field.top<area.top+margin)return field.top-area.top-margin;
    if(field.bottom>area.bottom-margin)return field.bottom-area.bottom+margin;
    return 0;
  }
  root.SytoMobileLayout={metrics,scrollDelta};
})(globalThis);
