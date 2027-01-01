(() => {
  "use strict";

  const surfaces = new WeakMap();
  const markedPoints = new WeakMap();
  const guide = document.getElementById("merleg-chart-guide");
  const horizontalGuide = document.getElementById("merleg-chart-guide-horizontal");
  const anchor = document.getElementById("merleg-chart-tip-anchor");
  const tooltip = document.getElementById("merleg-chart-tip");
  const tooltipText = document.getElementById("merleg-chart-tip-text");
  let selection;
  let revealedScroll;

  function clearSelection() {
    selection?.target?.classList.remove("merleg-chart-target-selected");
    selection?.surface?.classList.remove("merleg-chart-bars-selected");
    selection = null;
    guide.hidden = horizontalGuide.hidden = true;
  }

  function hide() {
    clearSelection();
    tooltip.hidden = anchor.hidden = true;
  }

  function show({label,x,y,baselineY,yAxisX,target,surface}) {
    clearSelection();
    selection = {target,surface};
    target?.classList.add("merleg-chart-target-selected");
    if (target?.hasAttribute("data-chart-bar")) surface?.classList.add("merleg-chart-bars-selected");
    if (baselineY !== undefined && baselineY !== y) {
      guide.style.left = `${x}px`;
      guide.style.top = `${Math.min(y,baselineY)}px`;
      guide.style.height = `${Math.abs(baselineY-y)}px`;
      guide.hidden = false;
    }
    if (yAxisX !== undefined && yAxisX !== x) {
      horizontalGuide.style.left = `${Math.min(x,yAxisX)}px`;
      horizontalGuide.style.top = `${y}px`;
      horizontalGuide.style.width = `${Math.abs(x-yAxisX)}px`;
      horizontalGuide.hidden = false;
    }
    const bounds = document.querySelector(".merleg .top").getBoundingClientRect();
    tooltip.hidden = false;
    tooltipText.textContent = label;
    const {width,height} = tooltip.getBoundingClientRect();
    const left = Math.max(bounds.left + 6,Math.min(x - width/2,bounds.right - width - 6));
    const top = y - height - 9 >= bounds.top + 6 ? y - height - 9 : Math.min(y + 9,bounds.bottom - height - 6);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(bounds.top + 6,top)}px`;
    anchor.style.left = `${x}px`;
    anchor.style.top = `${y}px`;
    anchor.hidden = false;
  }

  function mark(node,label) {
    node.dataset.chartTip = label;
    return node;
  }

  function bar(node,label) {
    node.dataset.chartBar = "";
    return mark(node,label);
  }

  function bind(surface,resolve,{keyboard,focus} = {}) {
    if (selection?.surface === surface) hide();
    surface.dataset.chartSurface = "";
    surfaces.set(surface,{resolve,keyboard,focus});
    if (keyboard) surface.setAttribute("tabindex","0");
  }

  function points(svg,samples,{bounds,axis = "x",baseline,yAxis,viewport} = {}) {
    let active = 0;
    function at(index) {
      const sample = samples[index];
      const matrix = svg.getScreenCTM();
      if (!sample || !matrix) return null;
      const point = new DOMPoint(sample.x,sample.y).matrixTransform(matrix);
      const baselineY = baseline === undefined ? undefined : new DOMPoint(sample.x,baseline).matrixTransform(matrix).y;
      const yAxisX = yAxis === undefined ? undefined : new DOMPoint(yAxis,sample.y).matrixTransform(matrix).x;
      return {label:sample.label,x:point.x,y:point.y,baselineY,yAxisX,target:sample.target,surface:svg};
    }
    function showActivePoint() {
      let point = at(active);
      if (viewport && point) {
        const {left,right} = viewport.getBoundingClientRect();
        if (point.x < left || point.x > right) {
          viewport.scrollLeft += point.x - (left+right)/2;
          revealedScroll = {viewport,left:viewport.scrollLeft};
          point = at(active);
        }
      }
      if (point) show(point);
    }
    for (const [index,{target}] of samples.entries()) {
      if (!target) continue;
      markedPoints.set(target,()=>{
        active = index;
        return at(index);
      });
    }
    bind(svg,event=>{
      const matrix = svg.getScreenCTM();
      if (!matrix || !samples.length) return null;
      const {x,y} = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
      if (bounds && (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom)) return null;
      let closestDistance = Infinity;
      let closestY = Infinity;
      for (const [index,sample] of samples.entries()) {
        const distanceY = Math.abs(y-sample.y);
        const distance = axis === "x" ? Math.abs(x-sample.x) : Math.hypot(x-sample.x,distanceY);
        if (distance < closestDistance || (distance === closestDistance && distanceY < closestY)) {
          active = index;
          closestDistance = distance;
          closestY = distanceY;
        }
      }
      return at(active);
    },{
      focus:()=>{
        if (viewport) {
          const {left,right} = viewport.getBoundingClientRect();
          const point = at(active);
          if (point && (point.x < left || point.x > right)) {
            const firstVisible = samples.findIndex((_,index)=>{
              const candidate = at(index);
              return candidate && candidate.x >= left && candidate.x <= right;
            });
            if (firstVisible >= 0) active = firstVisible;
          }
        }
        showActivePoint();
      },
      keyboard:event=>{
        const offset = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1,Enter:0," ":0}[event.key];
        if (offset === undefined || !samples.length) return;
        event.preventDefault();
        active = (active+offset+samples.length)%samples.length;
        showActivePoint();
      }
    });
  }

  document.addEventListener("click",event=>{
    if (tooltip.contains(event.target)) {
      hide();
      return;
    }
    const target = event.target.closest("[data-chart-tip]");
    if (target) {
      show(markedPoints.get(target)?.() ?? {label:target.dataset.chartTip,x:event.clientX,y:event.clientY,
        target,surface:target.closest("[data-chart-surface]")});
      return;
    }
    const surface = event.target.closest("[data-chart-surface]");
    const point = surfaces.get(surface)?.resolve(event);
    if (point) show({...point,surface});
    else hide();
  });
  document.addEventListener("focusin",event=>{
    const surface = surfaces.get(event.target);
    if (surface?.focus && event.target.matches(":focus-visible")) surface.focus();
  });
  document.addEventListener("keydown",event=>{
    if (event.key === "Escape") hide();
    else surfaces.get(event.target)?.keyboard?.(event);
  });
  document.addEventListener("scroll",event=>{
    if (revealedScroll?.viewport === event.target && revealedScroll.left === event.target.scrollLeft) {
      revealedScroll = undefined;
      return;
    }
    hide();
  },true);
  window.addEventListener("resize",hide);

  window.fluviMerlegChartTips = {bar,bind,hide,mark,points};
})();
