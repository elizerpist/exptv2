(() => {
  "use strict";
  const chartTips = window.fluviMerlegChartTips;
  function render(svg, hours, label) {
    svg.replaceChildren();
    svg.setAttribute("aria-label", label);
    function shape(tag, attributes, text) {
      const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
      if (text) node.textContent = text;
      svg.append(node);
      return node;
    }
    const samples = [];
    for (const {hour, color, label} of hours) {
      const slice = shape("circle", {
        class:"mind-clock-slice", "data-hour":hour, cx:120, cy:120, r:44,
        fill:"none", stroke:color, "stroke-width":88, "stroke-linecap":"butt",
        pathLength:24, "stroke-dasharray":".96 23.04", "stroke-dashoffset":-hour-.02,
        transform:"rotate(-90 120 120)"
      });
      chartTips.mark(slice,label);
      const angle = (hour+.5)*Math.PI/12-Math.PI/2;
      samples.push({x:120+60*Math.cos(angle),y:120+60*Math.sin(angle),label});
    }
    shape("circle", {cx:120, cy:120, r:90, class:"mind-clock-outline"});
    for (let hour = 0; hour < 24; hour += 2) {
      const angle = hour * Math.PI / 12 - Math.PI / 2;
      shape("text", {
        x:120 + 107 * Math.cos(angle), y:120 + 107 * Math.sin(angle),
        "text-anchor":"middle", "dominant-baseline":"central",
        class:hour % 6 === 0 ? "mind-clock-hour major" : "mind-clock-hour"
      }, String(hour).padStart(2, "0"));
    }
    shape("circle", {cx:120, cy:120, r:3, class:"mind-clock-hub"});
    chartTips.points(svg,samples,{axis:"nearest",bounds:{left:30,right:210,top:30,bottom:210}});
  }
  window.fluviMindClock = {render};
})();
