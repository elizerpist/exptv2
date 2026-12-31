(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const legacy = $("legacy");
  const px = value => `${value}px`;
  const decimal = new Intl.NumberFormat("hu-HU", {maximumFractionDigits:2});
  const money = value => `${decimal.format(value)} Ft`;

  // DashboardLayoutMetrics.reference and DashboardGeometryResolver, at 412×892.
  const viewport = {width:412, height:892, safeBottom:0};
  const comparison = document.querySelector(".comparison");
  const comparisonScroll = document.querySelector(".comparison-scroll");
  const actualSize = $("actual-size");
  const legacyOnly = new URLSearchParams(location.search).get("view") === "legacy";
  if (legacyOnly) {
    document.body.dataset.view = "legacy";
    document.title = "Régi Fluvi · Budget";
    comparisonScroll.setAttribute("aria-label", "Régi Fluvi interaktív előnézet");
    comparisonScroll.removeAttribute("tabindex");
  }
  function fitPreviews() {
    const top = document.querySelector(".screen-slot").getBoundingClientRect().top + window.scrollY;
    const gap = parseFloat(getComputedStyle(comparison).columnGap);
    const count = legacyOnly ? 1 : comparison.children.length;
    const fitHeight = (window.innerHeight - top - (legacyOnly ? 0 : 20)) / viewport.height;
    const fitWidth = (comparisonScroll.clientWidth - (count - 1) * gap - (legacyOnly ? 0 : 2)) / (count * viewport.width);
    const fit = Math.min(fitHeight, fitWidth);
    const minimumScale = legacyOnly ? 0 : .60;
    const scale = actualSize.getAttribute("aria-pressed") === "true" ? 1 : Math.max(minimumScale, Math.min(1, fit));
    comparison.style.setProperty("--preview-scale", scale);
    comparison.style.setProperty("--preview-width", px(viewport.width * scale));
    comparison.style.setProperty("--preview-height", px(viewport.height * scale));
  }
  actualSize.addEventListener("click", () => {
    actualSize.setAttribute("aria-pressed", String(actualSize.getAttribute("aria-pressed") !== "true"));
    fitPreviews();
  });
  window.addEventListener("resize", fitPreviews);
  fitPreviews();

  const layoutDesigns = window.fluviLayoutDesigns;
  const designPicker = $("comparison-design");
  const merlegPreview = $("merleg-preview");
  const panelsPreview = $("panels-preview");
  const panelsDesign = layoutDesigns.find("hybrid-panels");
  const headerColorPicker = $("hybrid-header-color");
  const designParameters = new URLSearchParams(location.search);
  const designView = {
    mode:designParameters.get("mode"),
    period:designParameters.get("period"),
    collapsed:designParameters.get("collapsed") === "1",
    headerColor:layoutDesigns.initialHeaderColor()
  };
  headerColorPicker.querySelector(`[value="${designView.headerColor}"]`).checked = true;
  let savedDesign;
  try { savedDesign = localStorage.getItem("fluvi-comparison-design"); } catch {}
  const choices = layoutDesigns.designs.filter(design => design !== panelsDesign);
  const requestedDesign = choices.find(design => design.id === designParameters.get("design"));
  const initialDesign = requestedDesign ?? choices.find(design => design.id === savedDesign) ?? layoutDesigns.find("original");
  for (const design of choices) designPicker.add(new Option(design.label,design.id));
  designPicker.value = initialDesign.id;
  function updateDesignLinks(design) {
    const url = layoutDesigns.previewUrl(design,designView);
    $("comparison-design-link").setAttribute("href",url);
    $("panels-link").setAttribute("href",layoutDesigns.previewUrl(panelsDesign,designView));
    $("layout-variants-link").href = `Fluvi-layout-valtozatok.html?headerColor=${designView.headerColor}`;
    if (!legacyOnly) {
      try { history.replaceState(null,"",layoutDesigns.comparisonUrl(design,designView)); } catch {}
    }
    return url;
  }
  function showMerlegDesign(design) {
    const url = updateDesignLinks(design);
    merlegPreview.title = `${design.label} interaktív előnézete`;
    if (merlegPreview.getAttribute("src") !== url) merlegPreview.setAttribute("src",url);
    try { localStorage.setItem("fluvi-comparison-design",design.id); } catch {}
  }
  designPicker.addEventListener("change",() => showMerlegDesign(layoutDesigns.find(designPicker.value)));
  showMerlegDesign(initialDesign);
  panelsPreview.setAttribute("src",layoutDesigns.previewUrl(panelsDesign,designView));

  const gutter = 17;
  const contentWidth = 378;
  const gap = 11;
  const headerTop = 104;
  const headerHeight = 126;
  const collapsedHeaderHeight = 104;
  const headerBottom = headerTop + headerHeight;
  const avatarHeight = 72;
  const dotGap = 4;
  const dotHeight = 6;
  const actionHeight = 52;
  const summaryHeight = 59;
  const handleHeight = 20;
  const ledgerInset = gap / 4;
  const countHeight = 17;
  const searchHeight = 46;
  // Budget uses the segmented Summary, so there is no separate refinement rail.
  const railFootprint = 52 + 6;
  const reclaimedCoreSpace = (11 - 6) + (28 - 24);
  const baseChartHeight = 208 + reclaimedCoreSpace + railFootprint;
  const avatarTop = headerBottom + gap;
  const chartTop = avatarTop + avatarHeight + gap;
  const baseLogBoxTop = chartTop + baseChartHeight + dotGap + dotHeight + gap
    + actionHeight + gap + summaryHeight + gap + handleHeight;

  // DashboardFlatBottomNavStretchLayout. Keep the count lane above the flat bar.
  const navScale = viewport.width / 428;
  const navHeight = 75 * navScale;
  const navTop = viewport.height - viewport.safeBottom - navHeight;
  const baseCountBottom = baseLogBoxTop + ledgerInset + countHeight;
  const desiredGain = navTop - (baseCountBottom + gap);
  const countSafeGain = navTop - baseCountBottom - Math.max(countHeight, gap);
  const stretch = Math.max(0, Math.min(24 * navScale, desiredGain, countSafeGain));
  const chartHeight = baseChartHeight + stretch;
  const cardBottom = chartTop + chartHeight;
  const actionTop = cardBottom + dotGap + dotHeight + gap;
  const summaryTop = actionTop + actionHeight + gap;
  const handleTop = summaryTop + summaryHeight + gap;
  const logBoxTop = handleTop + handleHeight;

  const bounds = {
    "header-top":headerTop, "header-height":headerHeight, "mother-height":cardBottom - headerTop,
    "avatar-top":avatarTop - headerTop, "chart-top":chartTop - headerTop,
    "chart-height":chartHeight, "dots-top":cardBottom + (dotGap + gap) / 2,
    "action-top":actionTop, "summary-top":summaryTop, "handle-top":handleTop,
    "logbox-top":logBoxTop
  };
  const collapsedActionTop = headerTop + collapsedHeaderHeight + gap;
  const collapsedSummaryTop = collapsedActionTop + actionHeight + gap;
  const collapsedHandleTop = collapsedSummaryTop + summaryHeight + gap;
  const collapsedBounds = {...bounds,
    "header-height":collapsedHeaderHeight, "mother-height":collapsedHeaderHeight,
    "action-top":collapsedActionTop, "summary-top":collapsedSummaryTop,
    "handle-top":collapsedHandleTop, "logbox-top":collapsedHandleTop + handleHeight
  };
  window.mountBudgetDisclosure($("legacy-toggle"), $("legacy-expanded"), expanded => {
    for (const [key, value] of Object.entries(expanded ? bounds : collapsedBounds)) {
      legacy.style.setProperty(`--${key}`, px(value));
    }
    legacy.toggleAttribute("data-collapsed", !expanded);
    legacy.querySelector(".allocation").setAttribute("aria-hidden", String(!expanded));
    $("legacy-transactions").parentElement.scrollTop = 0;
  });

  for (const [label, ...measurements] of [
    ["Arculati blokk",28,52,252,42],
    ["Budget-fejléc",gutter,headerTop,contentWidth,headerHeight],
    ["Keretfelosztás",gutter+16,headerBottom-4-7,contentWidth-32,7],
    ["Avatarsor sávja",gutter,avatarTop,contentWidth,avatarHeight],
    ["Kategóriaeloszlás",gutter,chartTop,contentWidth,chartHeight],
    ["Közös kártya",gutter,headerTop,contentWidth,cardBottom-headerTop],
    ["Bevételek / Kiadások sávja",gutter,actionTop,contentWidth,actionHeight],
    ["Havi összesítő",gutter,summaryTop,contentWidth,summaryHeight],
    ["Fogantyú sávja",gutter,handleTop,contentWidth,handleHeight],
    ["Tranzakciószám",gutter,logBoxTop+ledgerInset,contentWidth,countHeight],
    ["Kereső",gutter,logBoxTop+ledgerInset+countHeight+gap,contentWidth,searchHeight],
    ["Alsó navigáció",0,navTop,viewport.width,navHeight]
  ]) {
    const row = $("geometry-rows").insertRow();
    row.insertCell().textContent = label;
    for (const measurement of measurements) row.insertCell().textContent = decimal.format(measurement);
  }

  const demo = window.fluviBudgetDemo;
  const categories = demo.categories.map(category => ({...category}));
  const remainder = {name:"További 4", color:"#aab4cf", share:11};
  const ordered = [...categories].sort((a,b) => b.share-a.share).concat(remainder);
  let selected = categories[2];
  let direction = "expense";
  let ascending = false;
  let partnerView = false;
  const fieldSurface = $("legacy-header");
  const wave = $("legacy-field");
  const maskToggle = $("legacy-mask");
  const budgetField = window.fluviBudgetField;
  const field = budgetField.mount({canvas:$("legacy-wave-canvas"),wave,
    lineLayer:$("legacy-wave-lines"),surface:fieldSurface});
  const effects = [...window.fluviFluidEffects.modes, ...window.fluviHeaderData.effects];
  const model = window.fluviHeaderModel;
  let fieldConfig, sample, previousWindow, activePalette = null;

  function updateField() {
    if (!fieldConfig) return;
    const {effect,settings,playing,position,width,layers,impulseAt} = fieldConfig;
    const windowKey = `${activePalette?.id ?? selected.id}/${position}/${width}`;
    if (previousWindow !== windowKey) {
      previousWindow = windowKey;
      const palette = activePalette ?? {kind:"category",colors:model.categoryColors(selected.color)};
      sample = model.sampleWindow(palette,position,width);
      budgetField.applyColors(fieldSurface,wave,activePalette ? sample.colors[1] : selected.color,sample);
      wave.dataset.sampled = "";
    }
    field.update({effect,settings,sample,playing,spatialMask:maskToggle.checked,layers,impulseAt});
  }
  maskToggle.addEventListener("change", () => {
    wave.toggleAttribute("data-full-field", !maskToggle.checked);
    updateField();
  });

  const currentFluvi = $("new-fluvi");
  const syncHeaderColor = () => {
    if (designPicker.value === "hybrid") layoutDesigns.sendHeaderColor(merlegPreview,designView.headerColor);
    layoutDesigns.sendHeaderColor(panelsPreview,designView.headerColor);
  };
  merlegPreview.addEventListener("load",syncHeaderColor);
  panelsPreview.addEventListener("load",syncHeaderColor);
  headerColorPicker.addEventListener("change", event => {
    designView.headerColor = event.target.value;
    syncHeaderColor();
    updateDesignLinks(layoutDesigns.find(designPicker.value));
  });
  syncHeaderColor();
  window.addEventListener("message", event => {
    const data = event.data;
    if (event.source !== currentFluvi.contentWindow || data?.type !== "fluvi-budget-field") return;
    const effect = effects.find(item => item.id === data.effect);
    if (!effect || !Number.isFinite(data.position) || !Number.isFinite(data.width)) return;
    const settings = Object.fromEntries(effect.controls.map(control => {
      const key = control.key ?? control.id;
      const value = data.settings?.[key];
      return [key, Number.isFinite(value) ? model.clamp(value,control.min,control.max) : control.value];
    }));
    fieldConfig = {effect,settings,playing:data.playing === true,position:data.position,width:data.width,
      layers:window.fluviBudgetLayers.normalize(data.layers),impulseAt:Number.isFinite(data.impulseAt) ? data.impulseAt : 0};
    updateField();
  });
  function syncPalette() {
    currentFluvi.contentWindow.postMessage({type:"fluvi-set-budget-palette",paletteId:activePalette?.id ?? null}, "*");
  }
  currentFluvi.addEventListener("load", syncPalette);
  syncPalette();

  const paletteReset = $("category-palette");
  const paletteList = $("palette-list");
  const familyButtons = [...document.querySelectorAll("[data-palette-family]")];
  function refreshPaletteChoices() {
    paletteReset.setAttribute("aria-pressed", String(!activePalette));
    for (const choice of paletteList.children) {
      choice.setAttribute("aria-pressed", String(choice.dataset.palette === activePalette?.id));
    }
  }

  function selectPalette(palette) {
    activePalette = palette;
    refreshPaletteChoices();
    updateField();
    syncPalette();
  }

  function showPalettes(family) {
    for (const button of familyButtons) button.setAttribute("aria-pressed", String(button === family));
    paletteList.setAttribute("aria-label", `${family.textContent} színskálák`);
    const rows = budgetField.paletteGroups[family.dataset.paletteFamily].map(palette => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "palette-choice";
      button.dataset.palette = palette.id;
      const label = document.createElement("span");
      label.className = "palette-label";
      label.textContent = [palette.label, palette.variantLabel].filter(Boolean).join(" · ");
      const slots = document.createElement("span");
      slots.className = "palette-slots";
      slots.setAttribute("aria-hidden", "true");
      for (const color of palette.colors) {
        const swatch = document.createElement("i");
        swatch.style.setProperty("--swatch", color);
        swatch.title = color;
        slots.append(swatch);
      }
      button.append(label,slots);
      button.addEventListener("click", () => selectPalette(palette));
      return button;
    });
    paletteList.replaceChildren(...rows);
    paletteList.scrollTop = 0;
    refreshPaletteChoices();
  }
  for (const button of familyButtons) button.addEventListener("click", () => showPalettes(button));
  paletteReset.addEventListener("click", () => selectPalette(null));
  showPalettes(familyButtons[0]);

  const svgNS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, parent) {
    const element = document.createElementNS(svgNS, tag);
    for (const [key,value] of Object.entries(attrs)) element.setAttribute(key,value);
    if (parent) parent.append(element);
    return element;
  }

  function makeAvatars() {
    for (const category of categories) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "avatar";
      button.setAttribute("aria-label",category.name);
      button.style.setProperty("--tone", category.color);
      button.style.setProperty("--light", `color-mix(in srgb, ${category.color} 60%, white)`);
      button.style.setProperty("--deep", `color-mix(in srgb, ${category.color} 70%, #172554)`);
      button.style.setProperty("--progress", `${Math.min(100, 100*category.actual/category.limit)}%`);
      const face = document.createElement("span");
      face.className = "avatar-face";
      svg("use", {href:`#${category.icon}`}, svg("svg", {"aria-hidden":"true"}, face));
      button.append(face);
      button.addEventListener("click", () => choose(category));
      $("legacy-avatars").append(button);
      category.button = button;
    }
  }

  const legacyPartnerBack = $("legacy-partner-back");
  function chartParts() {
    return partnerView ? demo.partnerBreakdown(selected.key,selected.actual,selected.color) : ordered;
  }
  function setPartnerView(open) {
    partnerView = open;
    drawChart();
    updateLegend();
    (open ? legacyPartnerBack : $("legacy-legend").querySelector(".partner-arrow")).focus();
  }
  legacyPartnerBack.addEventListener("click",() => setPartnerView(false));
  function drawChart() {
    const donut = $("legacy-donut");
    donut.setAttribute("aria-label",partnerView ? `${selected.name} · ${money(selected.actual)} · Partnerek` : "A kiadások százalékos eloszlása");
    donut.replaceChildren();
    const defs = svg("defs", {}, donut);
    const shade = svg("radialGradient", {id:"donut-shadow"}, defs);
    svg("stop", {"stop-color":"#506486", "stop-opacity":.22}, shade);
    svg("stop", {offset:1,"stop-color":"#506486", "stop-opacity":0}, shade);
    svg("ellipse", {cx:75,cy:134,rx:70,ry:14,fill:"url(#donut-shadow)"}, donut);
    const faces = [];
    let offset = 0;
    for (const [index, category] of chartParts().entries()) {
      const gradient = svg("linearGradient", {id:`slice-${index}`,x1:"0%",y1:"0%",x2:"0%",y2:"100%"}, defs);
      svg("stop", {"stop-color":`color-mix(in srgb, ${category.color} 58%, white)`}, gradient);
      svg("stop", {offset:1,"stop-color":category.color}, gradient);
      const attrs = {
        cx:75, cy:75, r:54, fill:"none", stroke:category.color, "stroke-width":25,
        pathLength:100, "stroke-dasharray":`${category.share-.55} ${100-category.share+.55}`,
        "stroke-dashoffset":-offset, "stroke-linecap":"butt"
      };
      const angle = `rotate(-90 75 75)`;
      svg("circle", {...attrs, stroke:`color-mix(in srgb, ${category.color} 74%, #2b3d64)`,
        transform:`translate(0 11) translate(0 4) scale(1 .86) ${angle}`}, donut);
      faces.push({...attrs, stroke:`url(#slice-${index})`, transform:`translate(0 4) scale(1 .86) ${angle}`});
      offset += category.share;
    }
    faces.forEach(attrs => svg("circle", attrs, donut));
  }

  function updateLegend() {
    const list = $("legacy-legend");
    const title = partnerView ? `${selected.name} · Partnerek` : "Kategóriák eloszlása";
    $("legacy-chart-title").textContent = title;
    $("legacy-chart").setAttribute("aria-label",title);
    $("legacy-rank-title").textContent = partnerView ? money(selected.actual) : "Kategóriák";
    $("rank").hidden = partnerView;
    legacyPartnerBack.hidden = !partnerView;
    list.replaceChildren();
    const parts = chartParts();
    const rows = ascending && !partnerView ? [...parts].reverse() : parts;
    for (const part of rows) {
      const row = document.createElement("div");
      row.className = partnerView ? "legend-row partner-row" : "legend-row";
      row.style.setProperty("--tone",part.color);
      const item = document.createElement(part.key ? "button" : "div");
      item.className = "legend-item";
      if (part.key) {
        item.type = "button";
        item.setAttribute("aria-pressed", String(part === selected));
        item.addEventListener("click", () => {
          choose(part);
          list.querySelector('[aria-pressed="true"]').focus();
        });
      }
      const dot = document.createElement("i");
      dot.className = "legend-dot";
      const name = document.createElement("span");
      name.textContent = part.name;
      const share = document.createElement("b");
      share.textContent = demo.spendShare(part.share);
      item.append(dot,name,share);
      if (partnerView) {
        const amount = document.createElement("small");
        amount.textContent = money(part.amount);
        item.append(amount);
      }
      row.append(item);
      if (part === selected) row.append(demo.partnerArrow(part.name,() => setPartnerView(true)));
      list.append(row);
    }
  }

  function choose(category) {
    selected = category;
    const center = categories.indexOf(selected);
    for (const [index, item] of categories.entries()) {
      item.button.style.order = (index - center + 2 + categories.length) % categories.length;
      item.button.setAttribute("aria-pressed", String(item === selected));
    }
    $("target-name").textContent = selected.name;
    $("target-amount").textContent = `${money(selected.actual)} / ${money(selected.limit)}`;
    $("target-remaining").textContent = `${money(selected.limit - selected.actual)} maradt`;
    updateLedger();
    if (partnerView) drawChart();
    updateLegend();
    updateField();
  }

  function updateLedger() {
    const query = $("legacy-search").value.trim().toLocaleLowerCase("hu");
    const visible = direction === "expense" && `${selected.name} ${selected.transaction}`.toLocaleLowerCase("hu").includes(query);
    $("ledger-amount").textContent = money(visible ? query ? selected.amount : selected.actual : 0);
    $("ledger-count").textContent = `${visible ? query ? 1 : selected.count : 0} tétel`;
    const list = $("legacy-transactions");
    list.replaceChildren();
    if (!visible) return;
    const row = document.createElement("li");
    const mark = document.createElement("span");
    mark.className = "legacy-transaction-mark";
    mark.style.color = selected.color;
    mark.style.background = `color-mix(in srgb, ${selected.color} 15%, white)`;
    svg("use", {href:`#${selected.icon}`}, svg("svg", {"aria-hidden":"true"}, mark));
    const copy = document.createElement("span");
    const title = document.createElement("b");
    title.textContent = selected.transaction;
    const category = document.createElement("small");
    category.textContent = selected.name;
    copy.append(title, category);
    const amount = document.createElement("b");
    amount.textContent = `−${money(selected.amount)}`;
    row.append(mark, copy, amount);
    list.append(row);
  }

  demo.renderLimitTrack($("partition"));

  const toggles = [...legacy.querySelectorAll("[data-direction]")];
  toggles.forEach(button => button.addEventListener("click", () => {
    direction = button.dataset.direction;
    if (direction === "income" && partnerView) {
      partnerView = false;
      drawChart();
    }
    toggles.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    updateLedger();
    updateLegend();
    $("legacy-chart").classList.toggle("empty", direction === "income");
  }));
  $("rank").addEventListener("click", () => {
    ascending = !ascending;
    updateLegend();
  });
  $("legacy-search").addEventListener("input", updateLedger);
  makeAvatars();
  choose(selected);
  drawChart();
})();
