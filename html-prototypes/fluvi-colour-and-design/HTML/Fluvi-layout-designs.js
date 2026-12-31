(() => {
  "use strict";
  const designs = [
    {id:"original",label:"Eredeti Mérleg",description:"Az eredeti Mérlegskin."},
    {id:"original-tall",layout:"original",label:"Mérleg · Magas fejléc",description:"Nyitva a fejléc a Legutóbbi tételek címéig tölti ki a képernyőt."},
    {id:"full-tabs",label:"Teljes módválasztó",description:"A három mód külön sorban látható."},
    {id:"brand-icon",label:"Ikon a logósorban",description:"A húzható módváltó a kereső mellett van."},
    {id:"headline-icon",label:"Ikon az összeg mellett",description:"A húzható módváltó az összesítőhöz igazodik."},
    {id:"short-header",label:"Rövidebb fejléc",description:"Három fül, kompaktabb összesítő."},
    {id:"hybrid",label:"Fluvi × Mérleg",description:"Módváltó ikon a logósorban, Fluvi-színek és fehér tranzakciós kártya."},
    {id:"hybrid-panels",label:"Fluvi × Mérleg · Külön panelek",description:"Lenyíló fejléc, külön irányválasztó, összesítő és tétellista."}
  ];
  const find = id => designs.find(design => design.id === id);
  const isHybrid = id => id === "hybrid" || id === "hybrid-panels";
  const headerColorModes = ["card","indicator","none"];

  function initialHeaderColor() {
    const boundary = new URLSearchParams(location.search).get("headerColor");
    return headerColorModes.includes(boundary) ? boundary : "card";
  }

  function viewParameters({mode,period,collapsed,headerColor} = {}, design) {
    const parameters = new URLSearchParams();
    if (mode) parameters.set("mode",mode);
    if (period) parameters.set("period",period);
    if (collapsed) parameters.set("collapsed","1");
    if (isHybrid(design.id) && headerColor) parameters.set("headerColor",headerColor);
    return parameters;
  }

  function previewUrl(design,view) {
    const parameters = viewParameters(view,design);
    if (design.id !== "original") parameters.set("layout",design.id);
    const query = parameters.toString();
    return "Fluvi-budget-merleg.html" + (query ? "?" + query : "");
  }

  function comparisonUrl(design,view) {
    const parameters = viewParameters(view,design);
    parameters.set("design",design.id === "hybrid-panels" ? "hybrid" : design.id);
    if (view?.headerColor) parameters.set("headerColor",view.headerColor);
    return "Fluvi-budget-osszehasonlitas.html?" + parameters;
  }

  function mountHeaderColor(header, indicator, fallback = indicator) {
    function updateEdge() {
      if (header.dataset.headerColor !== "indicator") return;
      const {top,height} = header.getBoundingClientRect();
      if (!height) return;
      const edge = (indicator.hidden ? fallback : indicator).getBoundingClientRect().bottom;
      header.style.setProperty("--header-color-edge", `${(edge-top)*header.offsetHeight/height}px`);
    }

    function setBoundary(boundary) {
      if (!headerColorModes.includes(boundary)) return;
      header.dataset.headerColor = boundary;
      updateEdge();
    }

    const observer = new ResizeObserver(updateEdge);
    for (const element of new Set([header,indicator,fallback])) observer.observe(element);
    if (window.parent !== window) {
      window.addEventListener("message", event => {
        if (event.source === window.parent && event.data?.type === "fluvi-header-color") {
          setBoundary(event.data.boundary);
        }
      });
    }
    setBoundary(initialHeaderColor());
    return setBoundary;
  }

  function sendHeaderColor(frame, boundary) {
    frame.contentWindow.postMessage({type:"fluvi-header-color",boundary}, "*");
  }

  window.fluviLayoutDesigns = {designs,find,isHybrid,previewUrl,comparisonUrl,initialHeaderColor,mountHeaderColor,sendHeaderColor};
})();
