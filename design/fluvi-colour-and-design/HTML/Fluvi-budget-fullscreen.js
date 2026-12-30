(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const svgNS = "http://www.w3.org/2000/svg";
  const {effects} = window.fluviHeaderData;
  const model = window.fluviHeaderModel;
  const fluid = window.fluviFluidEffects;
  const layerModel = window.fluviBudgetLayers;
  const allEffects = [...fluid.modes, ...effects];
  const defaults = effect => Object.fromEntries(effect.controls.map(control => [control.key ?? control.id,control.value]));
  const effectValues = new Map(allEffects.map(effect => [effect.id,defaults(effect)]));
  const preferencesKey = "fluvi-budget-fluid-effects-v1";
  function readPreferences() {
    try { return JSON.parse(localStorage.getItem(preferencesKey) ?? "{}") ?? {}; }
    catch { return {}; }
  }
  const saved = readPreferences();
  for (const effect of fluid.modes) {
    const values = effectValues.get(effect.id);
    for (const {key,min,max} of effect.controls) {
      const value = saved.values?.[effect.id]?.[key];
      if (Number.isFinite(value)) values[key] = model.clamp(value,min,max);
    }
  }
  const formatter = new Intl.NumberFormat("hu-HU");
  const money = value => formatter.format(value) + " Ft";
  const demo = window.fluviBudgetDemo;
  const categories = demo.categories.map(category => ({...category,kind:"category",colors:model.categoryColors(category.color)}));
  const sorted = [...categories].sort((a,b) => b.share - a.share);
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const state = {
    category:categories[2], ledger:"expense", filter:true,
    position:73, width:41, effect:allEffects.find(effect => effect.id === saved.selected) ?? fluid.modes[0],
    playing:!motionPreference.matches, palette:null, layers:layerModel.normalize(saved.layers), impulseAt:0
  };
  const avatars = new Map();
  const partnerBack = $("partner-back");
  let partnerView = false;
  const header = $("budget-header");
  const wave = $("corner-wave");
  const canvas = $("wave-canvas");
  const maskToggle = $("header-mask");
  const squeezeToggle = $("header-squeeze");
  squeezeToggle.checked = saved.squeeze === true;
  const white = "#FFFFFF";
  let sample, settings = effectValues.get(state.effect.id);
  const field = window.fluviBudgetField.mount({canvas,wave,lineLayer:$("wave-lines"),surface:header,onError:message => {
    $("effect-status").hidden = !message;
    $("effect-status").textContent = message ?? "";
  }});
  const inComparison = window.parent !== window && new URLSearchParams(location.search).has("compare");
  function publishField() {
    if (inComparison) window.parent.postMessage({type:"fluvi-budget-field",effect:state.effect.id,
      settings,playing:state.playing,position:state.position,width:state.width,layers:state.layers,impulseAt:state.impulseAt}, "*");
  }
  window.addEventListener("message", event => {
    if (!inComparison || event.source !== window.parent) return;
    if (event.data?.type === "fluvi-set-budget-palette") {
      state.palette = window.fluviBudgetField.palettes.get(event.data.paletteId) ?? null;
      updateWindow();
    }
  });

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function icon(name) {
    const svg = document.createElementNS(svgNS,"svg");
    const use = document.createElementNS(svgNS,"use");
    svg.setAttribute("aria-hidden","true");
    use.setAttribute("href","#i-"+name);
    svg.append(use);
    return svg;
  }

  function categoryButton(category, className) {
    const button = element("button",className);
    button.type = "button";
    button.dataset.category = category.key;
    button.style.setProperty("--category",category.color);
    button.style.setProperty("--category-wash",model.perceptualMix(white,category.color,.115));
    button.addEventListener("click",() => {
      selectCategory(category);
      if (className === "legend-item") $("legend").querySelector('[aria-pressed="true"]').focus();
    });
    return button;
  }

  function buildCategories() {
    for (const category of categories) {
      const avatar = categoryButton(category,"avatar");
      avatar.setAttribute("aria-label",category.name);
      avatar.append(icon(category.icon));
      avatars.set(category.key,avatar);
      $("avatars").append(avatar);
    }
  }
  function setPartnerView(open) {
    partnerView = open;
    renderDistribution();
    (open ? partnerBack : $("legend").querySelector(".partner-arrow")).focus();
  }
  partnerBack.addEventListener("click",() => setPartnerView(false));
  function renderDistribution() {
    const category = state.category;
    const total = partnerView ? category.actual : 621800;
    const remainder = {name:"További 4",share:11,color:"#9daace"};
    const parts = partnerView ? demo.partnerBreakdown(category.key,total,category.color) : [...sorted,remainder];
    partnerBack.hidden = !partnerView;
    $("breakdown-title").textContent = partnerView ? `${category.name} · Partnerek` : "Kiadások megoszlása";
    $("legend").setAttribute("aria-label",partnerView ? "Partnerek részesedése" : "Kiadási arányok");
    $("chart").nextElementSibling.querySelector("strong").textContent = money(total);
    $("chart").replaceChildren();
    $("legend").replaceChildren();
    let offset = 0;
    for (const part of parts) {
      const segment = document.createElementNS(svgNS,"circle");
      const lineLength = part.share - Math.min(1.15,part.share*.2);
      const attrs = {
        cx:60, cy:60, r:49, pathLength:100, fill:"none",
        stroke:part.color, "stroke-width":part === category ? 19 : 14,
        "stroke-dasharray":lineLength+" "+(100-lineLength),
        "stroke-dashoffset":-offset, transform:"rotate(-90 60 60)"
      };
      for (const [name,value] of Object.entries(attrs)) segment.setAttribute(name,value);
      $("chart").append(segment);
      offset += part.share;

      const row = element("li",part.amount === undefined ? "legend-row" : "legend-row partner-row");
      const item = part.key ? categoryButton(part,"legend-item") : element("span","other");
      if (part.key) item.setAttribute("aria-pressed",String(part === category));
      item.style.setProperty("--category",part.color);
      item.append(element("i","dot"),element("span","",part.name),element("span","",demo.spendShare(part.share)));
      if (partnerView) item.append(element("small","",money(part.amount)));
      row.append(item);
      if (part === category) {
        row.style.setProperty("--category-wash",item.style.getPropertyValue("--category-wash"));
        row.append(demo.partnerArrow(part.name,() => setPartnerView(true)));
      }
      $("legend").append(row);
    }
  }

  function selectCategory(category) {
    state.category = category;
    $("category-name").textContent = category.name;
    $("category-percent").textContent = category.share + "%";
    $("limit-remaining").textContent = `${money(category.limit - category.actual)} maradt`;
    for (const [key,avatar] of avatars) {
      const active = key === category.key;
      avatar.setAttribute("aria-pressed",String(active));
    }
    renderDistribution();
    updateWindow();
    renderLedger();
  }

  function renderLedger() {
    const isExpense = state.ledger === "expense";
    const term = $("transaction-search").value.trim().toLocaleLowerCase("hu");
    const income = {name:"Bevétel",transaction:"Demo jóváírás",icon:"plus",color:"#51a83a",actual:25000,amount:25000};
    const entries = isExpense ? (state.filter ? [state.category] : categories) : [income];
    const filtered = entries.filter(row => (row.name+" "+row.transaction).toLocaleLowerCase("hu").includes(term));
    const monthTotal = isExpense ? (state.filter ? state.category.actual : 621800) : income.actual;
    $("ledger-total").textContent = money(monthTotal);
    $("transaction-count").textContent = filtered.length+" tétel";
    $("filter-category").disabled = !isExpense;
    $("filter-category").setAttribute("aria-pressed",String(isExpense && state.filter));
    for (const button of document.querySelectorAll("[data-ledger]")) {
      button.setAttribute("aria-pressed",String(button.dataset.ledger === state.ledger));
    }
    const list = $("transactions");
    list.replaceChildren();
    if (!filtered.length) {
      list.append(element("li","empty","Nincs találat."));
      return;
    }
    list.append(element("li","day",isExpense ? "Május" : "Május 28."));
    for (const entry of filtered) {
      const row = element("li","transaction");
      const mark = element("span","transaction-mark");
      mark.style.setProperty("--category",entry.color);
      mark.append(icon(entry.icon));
      const detail = element("span");
      detail.append(element("strong","",entry.transaction),element("small","",entry.name));
      const amount = element("span",isExpense ? "amount" : "amount positive");
      amount.append(element("strong","",(isExpense ? "−" : "+") + money(entry.amount)));
      row.append(mark,detail,amount,icon("edit"));
      list.append(row);
    }
  }

  function updateWindow() {
    // Scale progress never enters the geometry or the CSS mask.
    const palette = state.palette ?? state.category;
    sample = model.sampleWindow(palette,state.position,state.width);
    const [a,middle,b] = sample.colors;
    window.fluviBudgetField.applyColors(header,wave,state.palette ? middle : state.category.color,sample);
    $("position-value").value = state.position + "%";
    $("width-value").value = state.width + "%";
    const stops = palette.colors.map((color,index) => `${color} ${model.positionFor(palette,index)}%`);
    $("scale").style.background = `linear-gradient(90deg,${stops.join(",")})`;
    const [left,,right] = sample.positions;
    $("scale-window").style.left = left + "%";
    $("scale-window").style.right = 100 - right + "%";
    $("sample").textContent = [a,middle,b].join(" · ")+"  /  "+left+"–"+right+"%";

    requestDraw();
  }

  function requestDraw() {
    header.toggleAttribute("data-squeezed",maskToggle.checked && squeezeToggle.checked);
    field.update({effect:state.effect,settings,sample,playing:state.playing,spatialMask:maskToggle.checked,
      squeeze:squeezeToggle.checked,layers:state.layers,impulseAt:state.impulseAt});
    publishField();
  }

  function setEffect(spec) {
    state.effect = spec;
    settings = effectValues.get(spec.id);
    $("effect").value = spec.id;
    renderEffectControls();
    requestDraw();
  }

  function savePreferences() {
    const values = Object.fromEntries(fluid.modes.map(effect => [effect.id,effectValues.get(effect.id)]));
    try { localStorage.setItem(preferencesKey,JSON.stringify({selected:state.effect.id,values,layers:state.layers,squeeze:squeezeToggle.checked})); }
    catch { /* The preview also works without local storage. */ }
  }

  function updateLayerButtons() {
    $("add-layer").disabled = state.layers.length >= layerModel.limit;
    $("trigger-layers").disabled = !state.layers.some(layer => layer.motion === "momentary" && layer.strength > 0);
  }

  function setLayers(layers, focusIndex) {
    state.layers = layers;
    state.impulseAt = 0;
    renderLayers();
    const row = $("layer-list").children[focusIndex];
    (row?.querySelector("select") ?? $("add-layer")).focus();
    savePreferences();
    requestDraw();
  }

  function renderLayers() {
    const list = $("layer-list");
    list.replaceChildren();
    for (const [index, layer] of state.layers.entries()) {
      const row = element("div","distortion-layer");
      row.setAttribute("role","group");
      row.setAttribute("aria-label",`${index+1}. torzítóréteg`);
      const selectors = element("div","layer-selectors");
      function selector(key, label, options) {
        const select = element("select");
        select.setAttribute("aria-label",`${index+1}. réteg ${label}`);
        for (const [value,name] of options) select.add(new Option(name,value));
        select.value = layer[key];
        select.addEventListener("change", () => {
          layer[key] = select.value;
          state.impulseAt = 0;
          updateLayerButtons();
          savePreferences();
          requestDraw();
        });
        return select;
      }
      selectors.append(selector("type","effektje",layerModel.types.map(type => [type.id,type.label])),
        selector("motion","indítása",[["continuous","Folyamatos"],["momentary","Pillanatnyi"]]));
      const ranges = element("div","layer-selectors");
      for (const [key,label] of [["strength","Erősség"],["speed","Sebesség"]]) {
        const control = element("label","layer-range",label);
        const input = element("input");
        Object.assign(input,{type:"range",min:0,max:100,value:layer[key]});
        input.addEventListener("input", () => {
          layer[key] = input.valueAsNumber;
          updateLayerButtons();
          requestDraw();
        });
        input.addEventListener("change", savePreferences);
        control.append(input);
        ranges.append(control);
      }
      const actions = element("div","layer-order");
      for (const [offset,symbol,label] of [[-1,"↑","Fel"],[1,"↓","Le"],[0,"×","Törlés"]]) {
        const destination = index + offset;
        const button = element("button","",symbol);
        button.type = "button";
        button.setAttribute("aria-label",`${index+1}. réteg · ${label}`);
        button.disabled = destination < 0 || destination >= state.layers.length;
        button.addEventListener("click", () => {
          const next = [...state.layers];
          next.splice(index,1);
          if (offset) next.splice(destination,0,layer);
          setLayers(next, Math.min(destination,next.length-1));
        });
        actions.append(button);
      }
      row.append(selectors,ranges,actions);
      list.append(row);
    }
    updateLayerButtons();
  }

  function renderEffectControls() {
    const container = $("effect-parameters");
    container.replaceChildren();
    $("effect-reset").hidden = state.effect.group !== "fluid";
    if (state.effect.group !== "fluid") return;
    for (const {key,label,min,max} of state.effect.controls) {
      const control = element("label","control");
      const heading = element("span");
      const value = element("output","",settings[key]+"%");
      heading.append(element("b","",label),value);
      const input = element("input");
      Object.assign(input,{type:"range",id:"fluid-"+key,min,max,step:1,value:settings[key]});
      value.htmlFor = input.id;
      input.addEventListener("input",() => {
        settings[key] = input.valueAsNumber;
        value.value = settings[key]+"%";
        requestDraw();
      });
      input.addEventListener("change",savePreferences);
      control.append(heading,input);
      container.append(control);
    }
  }

  window.mountBudgetDisclosure($("toggle-header"), $("expanded"));
  maskToggle.addEventListener("change", () => {
    header.toggleAttribute("data-full-field", !maskToggle.checked);
    squeezeToggle.disabled = !maskToggle.checked;
    requestDraw();
  });
  squeezeToggle.addEventListener("change", () => { savePreferences(); requestDraw(); });
  $("add-layer").addEventListener("click", () => {
    const index = state.layers.length;
    if (index < layerModel.limit) setLayers([...state.layers,layerModel.defaults(index)],index);
  });
  $("trigger-layers").addEventListener("click", () => {
    $("settings").close();
    state.impulseAt = Date.now();
    requestDraw();
  });

  for (const button of document.querySelectorAll("[data-ledger]")) button.addEventListener("click",() => {
    state.ledger = button.dataset.ledger;
    renderLedger();
  });
  $("filter-category").addEventListener("click",() => { state.filter = !state.filter; renderLedger(); });
  $("transaction-search").addEventListener("input",renderLedger);
  $("open-settings").addEventListener("click",() => $("settings").showModal());
  $("nav-settings").addEventListener("click",() => $("settings").showModal());
  for (const key of ["position","width"]) {
    $(key).value = state[key];
    $(key).addEventListener("input",event => {
      state[key] = event.currentTarget.valueAsNumber;
      updateWindow();
    });
  }
  for (const [label,choices] of [["Folyékony színmezők",fluid.modes],["Korábbi effektek",effects]]) {
    const group = element("optgroup");
    group.label = label;
    for (const effect of choices) group.append(new Option(effect.label,effect.id));
    $("effect").append(group);
  }
  $("effect").addEventListener("change",event => {
    setEffect(allEffects.find(effect => effect.id === event.target.value));
    savePreferences();
  });
  $("effect-reset").addEventListener("click",() => {
    Object.assign(settings,defaults(state.effect));
    renderEffectControls();
    savePreferences();
    requestDraw();
  });
  $("play-motion").checked = state.playing;
  $("play-motion").addEventListener("change",event => {
    state.playing = event.currentTarget.checked;
    requestDraw();
  });
  motionPreference.addEventListener("change",event => {
    state.playing = !event.matches;
    $("play-motion").checked = state.playing;
    requestDraw();
  });

  buildCategories();
  renderLayers();
  demo.renderLimitTrack($("limit-track"));
  selectCategory(state.category);
  setEffect(state.effect);
})();
