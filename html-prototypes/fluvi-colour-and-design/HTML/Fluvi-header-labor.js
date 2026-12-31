(() => {
  "use strict";
  const data = window.fluviHeaderData;
  const limitedScales = window.fluviLimitedHeaderScales;
  const lines = window.fluviLines;
  const fluid = window.fluviFluidEffects;
  const {clamp, lerp, sampleScale, sampleWindow, categoryColors, createRenderer} = window.fluviHeaderModel;
  const $ = id => document.getElementById(id);
  const node = (tag, className = "", text = "") => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  };
  const format = new Intl.NumberFormat("hu-HU", {maximumFractionDigits: 3}).format;
  const allPalettes = new Map();
  const rows = new Map();
  // Design alternatives, kept separate from the Flutter app's catalog IDs.
  const revisedGradients = [
    ["red",     "Vörös",     "#C91F43", "#E63250", "#F25166"],
    ["coral",   "Korall",    "#F45A50", "#FF786A", "#FF9680"],
    ["orange",  "Narancs",   "#F57720", "#FF9138", "#FFAB56"],
    ["gold",    "Arany",     "#E9B900", "#F6D42D", "#FFE66D"],
    ["green",   "Zöld",      "#159651", "#22B66B", "#49CD8B"],
    ["teal",    "Türkiz",    "#07977F", "#12B69B", "#40D3B7"],
    ["cyan",    "Cián",      "#079FBB", "#1BB7D2", "#4DD8ED"],
    ["blue",    "Kék",       "#256BD5", "#3385E6", "#65ABFA"],
    ["indigo",  "Indigó",    "#3945B7", "#4B4CCB", "#6854DB"],
    ["amethyst","Ametiszt",  "#8951E8", "#9A55D8", "#B477ED"],
    ["magenta", "Magenta",   "#A324A8", "#BE36C3", "#D64ED1"],
    ["pink",    "Rózsaszín", "#E83C86", "#F05296", "#FA78AE"],
    ["gray",    "Szürke",    "#64748B", "#7C8CA3", "#94A3B8"]
  ];
  const compactGradients = [
    ["coral",   "Korallpiros", "#FF3B4F", "#FF5268", "#FF6B7D"],
    ["orange",  "Narancs",     "#FF8C1A", "#FFA12B", "#FFB340"],
    ["yellow",  "Aranysárga",  "#F4DF24", "#F7EA45", "#FFF06A"],
    ["emerald", "Smaragdzöld", "#15BD6F", "#12B980", "#13AD8E"],
    ["cyan",    "Cián",        "#1AC3C8", "#1BB7D2", "#22ABD8"],
    ["blue",    "Kék",         "#3D7EF2", "#496DEB", "#555EE4"],
    ["purple",  "Lila",        "#7C4DFF", "#8B45ED", "#9A3DDB"],
    ["pink",    "Rózsaszín",   "#E43EC4", "#F04AB6", "#FB56A8"],
    ["copper",  "Rézbarna",    "#A66B42", "#B88255", "#CEA079"],
    ["slate",   "Palaszürke",  "#64748B", "#7C8CA3", "#94A3B8"]
  ];
  // The ten middle colors are spaced around the OKLCH hue circle.
  const spectrumGradients = [
    ["watermelon", "Dinnyepiros",  "#E1556D", "#F86874", "#FF9993"],
    ["peach",      "Baracknarancs","#EE813C", "#FF9849", "#FFC391"],
    ["yellow",     "Napsárga",     "#EABB23", "#F7D240", "#FFF3AC"],
    ["lime",       "Limezöld",     "#97BC38", "#9ED258", "#B6ED98"],
    ["mint",       "Mentazöld",    "#2AB26F", "#2DC78A", "#6FDFB5"],
    ["turquoise",  "Türkiz",       "#00B3A9", "#23C6C3", "#76DDE1"],
    ["sky",        "Égkék",        "#00A4CD", "#27B6EA", "#7ACEFD"],
    ["cornflower", "Búzakék",      "#467FE0", "#638FF6", "#92AAFE"],
    ["violet",     "Ibolya",       "#8F70D5", "#A97FE6", "#C79FEE"],
    ["raspberry",  "Málnapink",    "#CB5DB4", "#E56EBF", "#FA95CB"]
  ];
  // The seven horizontal bands in each column of the supplied screenshot,
  // sampled from the dominant color in the interior of each band.
  const rainbowBands = [
    ["pink",   "Pink",      "#FD25A2", "#FD2BA6", "#FC35B2", "#FE40BA", "#FE4AC7", "#FF53CF", "#FD58D1"],
    ["coral",  "Korall",    "#FE546F", "#FF5673", "#FF6481", "#FE768E", "#FF829D", "#FF8CAB", "#FF8DB1"],
    ["orange", "Narancs",   "#FE9955", "#FFA15C", "#FFAC6A", "#FFBC71", "#FDC676", "#FFD382", "#FFD77F"],
    ["lime",   "Lime",      "#BFF059", "#C4F462", "#CAF56F", "#D7F47E", "#D8F78F", "#DAF898", "#E0F8A0"],
    ["green",  "Zöld",      "#6FEE61", "#7FF271", "#93F27C", "#A1F28B", "#AAF399", "#B8F2A5", "#BAF2A9"],
    ["teal",   "Türkiz",    "#24EFC0", "#2FEDCB", "#41EDD5", "#5DEEE1", "#68EBE5", "#79EEE8", "#7FF1E7"],
    ["cyan",   "Cián",      "#26CDFA", "#37CAFD", "#51CBFC", "#6DCEFB", "#82D1FA", "#96D8FB", "#9CD8FC"],
    ["blue",   "Égkék",     "#478FFB", "#4F8FFB", "#6494FA", "#7E9BF9", "#8E9BFB", "#A49FF9", "#A8A4F8"],
    ["indigo", "Kékeslila", "#3C68EB", "#5069EA", "#636CEF", "#796EF0", "#8873F4", "#9875F7", "#9C77F8"],
    ["violet", "Ibolya",    "#433DBB", "#4943C1", "#504ACE", "#5F53D1", "#6F59D7", "#785EDB", "#7B5FD8"]
  ];
  function categoryPalettes(set, prefix, gradients) {
    return gradients.map(([key,label,...gradient]) => ({
      id:prefix+key, budgetSet:set, label, gradient, color:gradient[1], mode:"budget", kind:"category",
      colors:categoryColors(gradient[1])
    }));
  }
  function limitedPalettes(budgetSet, gradients, {foreground, rows}) {
    const categories = new Map(gradients.map(([key, label, ...gradient]) => [gradient[1], {key, gradient}]));
    return rows.map(({name, canonical, stops, min}) => {
      const {key, gradient} = categories.get(canonical);
      return {
        id: budgetSet + "-" + key,
        budgetSet,
        label: name,
        gradient,
        color: canonical,
        colors: stops,
        mode: "budget",
        kind: "category",
        foreground,
        contrast: min
      };
    });
  }
  const paletteGroups = {
    catalog: [{id:"cool", label:"Cool", mode:"budget", kind:"cool", colors:data.cool}, ...data.categories.map(({id,color}) => ({
      id, color, label:id === "fallback" ? "Tartalékskála" : id, mode:"budget", kind:"category", colors:categoryColors(color)
    }))],
    revised: categoryPalettes("revised","budget12-",revisedGradients),
    compact: categoryPalettes("compact","budget10-",compactGradients),
    limited10: limitedPalettes("limited10", compactGradients, limitedScales[10]),
    limited12: limitedPalettes("limited12", revisedGradients, limitedScales[12]),
    spectrum: categoryPalettes("spectrum", "spectrum-", spectrumGradients),
    rainbow: rainbowBands.map(([key, label, ...bands]) => {
      const gradient = [bands[0], bands[3], bands[6]];
      const source = {colors: bands.slice().reverse(), kind: "category"};
      return {
        id: "rainbow-" + key, budgetSet: "rainbow", mode: "budget", kind: "category",
        label, gradient, color: gradient[1],
        colors: Array.from({length: 10}, (_, index) => sampleScale(source, 100 * index / 9))
      };
    }),
    mind: data.mind.map(spec => ({...spec, mode:"mind", kind:"mind"})),
    heat: data.heat.map(spec => ({...spec, mode:"mind", kind:"heat"})),
    balance: data.balance.map(spec => ({...spec, mode:"balance", kind:"balance"}))
  };
  const defaults = controls => Object.fromEntries(controls.map(c => [c.id, c.value]));
  const effects = [...data.effects, ...fluid.modes.map(spec => ({...spec, family:"fluid",
    controls:spec.controls.map(control => ({...control,id:control.key,step:1,unit:"%"}))
  }))];
  const effectValues = new Map(effects.map(spec => [spec.id, defaults(spec.controls)]));
  const channel = () => ({
    enabled:true, selected:"wanderingMist", rotation:false, rotationSpeed:28, center:50, width:68,
    settings:new Map(data.portal.map(spec => [spec.id, defaults(spec.controls)])), phases:new Map()
  });
  const state = {
    mode:"budget", palettes:{budget:"cool", mind:"mind-current", balance:"softRainbow-saturated"},
    budgetSet:"catalog", categories:{
      catalog:"color_01", revised:paletteGroups.revised[0].id, compact:paletteGroups.compact[0].id,
      limited10:paletteGroups.limited10[0].id, limited12:paletteGroups.limited12[0].id,
      spectrum:paletteGroups.spectrum[0].id, rainbow:paletteGroups.rainbow[0].id
    }, windows:{
      cool:{position:50,width:28}, category:{position:50,width:28}, mind:{position:50,width:28},
      heat:{position:50,width:28}, balance:{position:50,width:15}
    },
    foreground:Object.fromEntries([["budget",50],["mind",75],["balance",100]].map(([mode, opacity]) => [mode, {
      opacity, text:"soft", chart:"soft", icon:"soft", veil:mode === "balance" ? "white" : "soft", showsVeil:true
    }])),
    iconSize:0, family:"classicReference", effect:"dualTide",
    orientation:{enabled:false, angle:112, sweep:70, speed:.08, phase:0},
    inner:channel(), background:channel(),
    tap:defaults(data.tap), tapReference:false, paused:matchMedia("(prefers-reduced-motion: reduce)").matches,
    elapsed:0, phase:0, pulseAt:-Infinity, linePhase:0, fieldMoving:true, linesMoving:true,
    clean:false, chartVisible:false, lines:lines.settings(lines.presets[0]),
    lineWarp:{enabled:false, stretch:146, mix:67, reach:27}
  };

  const families = [
    ["classicReference","Klasszikus effektek · referencia"],
    ["fullFieldFlow","Teljes mező áramlás"],
    ["spaceFabricWarp","Térszövet torzítás"],
    ["fluid","Folyékony színmezők"]
  ];
  const foregrounds = [["white","Fehér"],["black","Fekete"],["soft","Lágyított"]];
  const colorCss = {white:"#FFFFFF", black:"#000000", soft:"#14213AD1"};
  const limitedInk = {text:"soft", icon:"soft"};
  const inkColor = (palette, value) => value === "soft" ? palette.foreground ?? colorCss.soft : colorCss[value];
  const header = $("preview-header");
  const canvas = $("header-canvas");
  const fallback = $("fallback-field");
  const tapState = {pointer:null, point:null, ripples:[], trails:[], release:null, velocity:0};
  let renderer = null, fluidRenderer = null, rendererFailed = false, inView = false;
  let fluidError = false, fluidTime = 0;
  let animation = 0, lastTime = null, sample, fieldDirty = true;
  let compileRetry = 0;
  let compileSince = null;
  let lineScene, drawLines;
  const thumbnails = [];
  let rasterizeLines;

  function paletteName(palette) {
    return [palette.label, palette.variantLabel].filter(Boolean).join(" · ");
  }
  const selectedPalette = () => allPalettes.get(state.palettes[state.mode]);

  const budgetTabs = [...document.querySelectorAll(".budget-tabs [role=tab]")];
  const gradientButtons = new Map();
  function showBudgetSet(set) {
    state.budgetSet = set;
    for (const tab of budgetTabs) {
      const active = tab.dataset.set === set;
      tab.tabIndex = active ? 0 : -1;
      tab.setAttribute("aria-selected",String(active));
      $(tab.getAttribute("aria-controls")).hidden = !active;
    }
  }
  for (const [index,tab] of budgetTabs.entries()) {
    tab.addEventListener("click",() => selectPalette(state.categories[tab.dataset.set]));
    tab.addEventListener("keydown",event => {
      const count = budgetTabs.length;
      const next = {ArrowLeft:(index+count-1)%count,ArrowRight:(index+1)%count,Home:0,End:count-1}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      budgetTabs[next].focus({preventScroll:true});
      budgetTabs[next].click();
    });
  }

  function previewPalette(id) {
    selectPalette(id);
    if (matchMedia("(max-width: 900px)").matches) $("teszt").scrollIntoView();
  }

  function addGradient(palette) {
    const [a,m,b] = palette.gradient;
    // CategoryGradientToken uses stops 0, .52, 1. Display left to right.
    const background = "linear-gradient(90deg, "+a+", "+m+" 52%, "+b+")";
    const button = node("button","gradient-choice");
    button.type = "button";
    button.style.setProperty("--gradient",background);
    const codes = node("span","gradient-hex");
    for (const hex of palette.gradient) codes.append(node("span","",hex));
    const name = node("b","",palette.label);
    if (palette.id === "budget10-copper" || palette.id === "budget10-slate") {
      name.append(node("span","new-color","Új"));
    }
    button.append(name,node("i"),codes);
    button.addEventListener("click",() => previewPalette(palette.id));
    gradientButtons.set(palette.id,button);
    $(palette.budgetSet+"-panel").querySelector(".gradient-grid").append(button);
    return background;
  }

  function buildPalettes() {
    for (const [family, palettes] of Object.entries(paletteGroups)) {
      const container = $(family + "-scales");
      for (const palette of palettes) {
        allPalettes.set(palette.id, palette);
        const row = node("button", "palette-row");
        row.type = "button";
        row.dataset.palette = palette.id;
        const label = node("span", "palette-label");
        const text = node("span");
        text.append(node("b", "", palette.label));
        if (palette.variantLabel) text.append(node("small", "", palette.variantLabel));
        if (palette.foreground) {
          text.append(node("small", "", palette.contrast.replace(".", ",") + ":1"));
        }
        if (palette.color) {
          const chip = node("i", "identity");
          chip.style.background = palette.gradient && !palette.foreground ? addGradient(palette) : palette.color;
          chip.setAttribute("aria-hidden", "true");
          label.append(chip);
        }
        label.append(text);
        const strip = node("span", "slots");
        strip.style.setProperty("--columns", Math.min(10, palette.colors.length));
        palette.colors.forEach((color, i) => {
          const slot = node("span", "slot");
          slot.title = `${i + 1}. slot · ${color}`;
          const swatch = node("i");
          swatch.style.setProperty("--slot", color);
          slot.append(swatch, node("small", "", color));
          strip.append(slot);
        });
        row.append(label, strip);
        row.addEventListener("click", () => previewPalette(palette.id));
        rows.set(palette.id, row);
        container.append(row);
      }
    }
  }

  function selectPalette(id) {
    const palette = allPalettes.get(id);
    state.mode = palette.mode;
    state.palettes[palette.mode] = id;
    if (palette.mode === "budget") {
      showBudgetSet(palette.budgetSet ?? "catalog");
      if (palette.kind === "category") state.categories[state.budgetSet] = id;
    }
    updateSelection();
  }

  function field(label, control) {
    const wrapper = node("label", "field");
    wrapper.append(node("span", "", label), control);
    return wrapper;
  }

  function range(id, label, min, max, step, value, unit, onInput, disabled = false) {
    const input = node("input");
    Object.assign(input, {type:"range", id, min, max, step, disabled});
    input.value = value;
    const output = node("output");
    output.htmlFor = id;
    output.textContent = format(value) + unit;
    const line = node("span", "field-label");
    line.append(node("span", "", label), output);
    const wrapper = node("label", "field");
    wrapper.append(line, input);
    input.addEventListener("input", () => {
      output.textContent = format(input.valueAsNumber) + unit;
      onInput(input.valueAsNumber);
    });
    return wrapper;
  }

  function dropdown(id, label, options, value, onChange, disabled = false) {
    const input = node("select");
    Object.assign(input, {id, disabled});
    options.forEach(([key, text]) => input.add(new Option(text, key)));
    input.value = value;
    input.addEventListener("change", () => onChange(input.value));
    return field(label, input);
  }

  function checkbox(id, label, checked, onChange, disabled = false) {
    const input = node("input");
    Object.assign(input, {type:"checkbox", id, checked, disabled});
    input.addEventListener("change", () => onChange(input.checked));
    const wrapper = node("label", "toggle");
    wrapper.append(input, node("span", "", label));
    return wrapper;
  }

  function button(label, action, disabled = false) {
    const control = node("button", "small-button", label);
    Object.assign(control, {type:"button", disabled});
    control.addEventListener("click", action);
    return control;
  }

  function applyCombo(preset, keepField) {
    state.lines = lines.settings(preset);
    state.linePhase = 0;
    state.linesMoving = true;
    if (!keepField) {
      const palette = allPalettes.get(preset.palette);
      state.windows[palette.kind] = {position:preset.position, width:preset.width};
      const ink = preset.light ? "white" : "soft";
      Object.assign(state.foreground[palette.mode], {opacity:preset.opacity,text:ink,icon:ink,chart:ink});
      const effect = data.effects.find(e => e.id === preset.effect);
      selectEffect(effect);
      effectValues.set(effect.id, defaults(effect.controls));
      state.fieldMoving = true;
      state.orientation.enabled = false;
      state.inner = channel();
      if (preset.inner) state.inner.selected = preset.inner;
      state.background = channel();
      state.phase = state.elapsed = 0;
      state.pulseAt = -Infinity;
      tapState.trails = [];
      tapState.ripples = [];
      tapState.release = null;
      selectPalette(preset.palette);
      effectControls();
      portalControls("inner");
      portalControls("background");
    }
    lineControls();
    refreshLines();
    requestDraw();
  }

  function buildCombos() {
    for (const preset of lines.presets) {
      const card = node("button","combo-card");
      card.dataset.combo = preset.id;
      card.type = "button";
      const frame = node("span","combo-thumb");
      const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
      svg.classList.add("line-layer");
      frame.setAttribute("aria-hidden","true");
      const palette = allPalettes.get(preset.palette);
      const colors = sampleWindow(palette,preset.position,preset.width);
      const effect = data.effects.find(e => e.id === preset.effect);
      if (preset.ribbon) {
        frame.style.background = "linear-gradient(123deg, " + colors.colors.join(", ") + ")";
      } else {
        const preview = node("img");
        preview.src = "Fejlec/"+preset.id+".png";
        preview.alt = "";
        frame.append(preview);
      }
      frame.append(svg);
      const caption = node("span","combo-caption");
      caption.append(node("b","",preset.name),node("small","",effect.label));
      card.append(frame,caption);
      const scene = lines.scene(lines.settings(preset),colors.colors);
      const draw = lines.mount(svg,scene,"card-"+preset.id+"-");
      draw(0);
      thumbnails.push({draw,period:preset.period});
      card.addEventListener("click", () => {
        applyCombo(preset,$("keep-background").checked);
        if (matchMedia("(max-width: 900px)").matches) $("teszt").scrollIntoView();
      });
      $(preset.ribbon ? "ribbon-grid" : "combo-grid").append(card);
    }
  }

  let galleryVisible = false, galleryTime = 0, galleryLast = null, galleryRaf = 0;
  function galleryTick(now) {
    galleryRaf = 0;
    if (!galleryVisible || state.paused) { galleryLast = null; return; }
    const dt = galleryLast === null ? 0 : now - galleryLast;
    if (dt >= 50 || galleryLast === null) {
      galleryTime += dt / 1000;
      galleryLast = now;
      for (const card of thumbnails) card.draw((galleryTime / card.period) % 1);
    }
    galleryRaf = requestAnimationFrame(galleryTick);
  }
  function updateGallery() {
    if (galleryVisible && !state.paused && !galleryRaf) galleryRaf = requestAnimationFrame(galleryTick);
  }

  function refreshLines() {
    lineScene = lines.scene(state.lines,sample.colors);
    const {shape,mirror} = state.lines;
    header.dataset.caption = shape === "silk" ? "center" :
      mirror && ["arc","orb","portal","fold"].includes(shape) ? "right" : "left";
    drawLines = lines.mount($("line-layer"),lineScene,"live-");
    drawLines(state.linePhase);
    for (const card of document.querySelectorAll("[data-combo]")) {
      card.setAttribute("aria-pressed", String(card.dataset.combo === state.lines.shape));
    }
    $("save-svg").disabled = !lineScene.paths.length;
    $("save-json").disabled = state.lines.shape === "none";
    const gradient = lineScene.gradients.wash;
    if (gradient) {
      $("line-light").value = gradient.colors[2];
      $("line-tint").value = gradient.colors[0];
    }
    $("line-contrast").disabled = state.lines.mode !== "relative" || shape === "none";
    if (state.lineWarp.enabled) requestDraw();
  }

  function showWarpControls() {
    const show = state.family !== "fluid" && state.lineWarp.enabled && state.lines.shape !== "none";
    $("warp-sliders").hidden = !show;
    $("warp-details").hidden = !show;
  }

  function lineWarpControls() {
    const warp = state.lineWarp;
    const slider = (key, label, min, max) => range(
      "line-warp-" + key, label, min, max, 1, warp[key], "%", value => {
        warp[key] = value;
        requestDraw();
      });
    $("warp-sliders").replaceChildren(
      slider("stretch","Hosszirányú nyújtás",0,240),
      slider("mix","Színkeverés",0,100)
    );
    $("warp-controls").replaceChildren(
      slider("reach","Hatótáv a fejléc magasságához képest",8,46),
      node("p","hint","A háttér színei a mozgó szalagon belül, a görbe mentén terülnek szét.")
    );
    showWarpControls();
  }

  function lineControls() {
    const opts = state.lines;
    const off = opts.shape === "none";
    const shapes = [["none","Kikapcsolva"],...lines.presets.map(p => [p.id,p.name])];
    const shape = dropdown("line-shape","Vonalforma",shapes,opts.shape,id => {
      opts.shape = id;
      lineControls();
      refreshLines();
      $("line-shape").focus({preventScroll:true});
      requestDraw();
    });
    const colors = node("div","line-pickers");
    colors.append(dropdown("line-mode","Vonalszínek",[
      ["custom","Saját"],["relative","Palettakövető"],["palette","A és B"],["white","Fehér"],["dark","Sötét"]
    ],opts.mode,mode => { opts.mode = mode; refreshLines(); },off));
    ["Fény színe","Árnyalat"].forEach((label,i) => {
      const input = node("input");
      Object.assign(input,{type:"color",title:label,id:i ? "line-tint" : "line-light",value:opts.colors[i],disabled:off});
      input.setAttribute("aria-label",label);
      input.addEventListener("input",() => {
        opts.colors = [$("line-light").value,$("line-tint").value];
        $("line-mode").value = opts.mode = "custom";
        refreshLines();
      });
      colors.append(input);
    });
    $("line-selectors").replaceChildren(shape,colors);
    const slider = (key,label,min,max,unit,disabled=off) => range("line-"+key,label,min,max,1,opts[key],unit,value => {
      opts[key] = value;
      refreshLines();
      requestDraw();
    },disabled);
    $("line-sliders").replaceChildren(slider("amount","Alakváltozás",0,160,"%"),slider("period","Ciklusidő",4,40," mp"));
    $("layer-options").replaceChildren(
      checkbox("field-motion","Háttérmozgás",state.fieldMoving,v => { state.fieldMoving = v; requestDraw(); }),
      checkbox("line-motion","Vonalmozgás",state.linesMoving,v => { state.linesMoving = v; requestDraw(); },off),
      checkbox("line-mirror","Tükrözés",opts.mirror,v => { opts.mirror = v; refreshLines(); },off),
      checkbox("line-warp-enabled","Szalagtorzítás",state.lineWarp.enabled,v => {
        state.lineWarp.enabled = v;
        showWarpControls();
        requestDraw();
      },off || state.family === "fluid")
    );
    $("line-controls").replaceChildren(slider("opacity","Fedettség",0,100,"%"),
      slider("weight","Vonalvastagság",30,300,"%"),slider("fill","Szalagkitöltés",0,180,"%"),
      slider("contrast","Tónuskülönbség",0,100,"%",off || opts.mode !== "relative"),
      range("line-phase","Fázis",0,100,1,Math.round(state.linePhase*100),"%",value => {
        state.linesMoving = $("line-motion").checked = false;
        state.linePhase = value/100;
        drawLines(state.linePhase);
        if (state.lineWarp.enabled) requestDraw();
      },off));
    lineWarpControls();
  }

  function exportCombo() {
    const portal = c => ({
      enabled:c.enabled, effect:c.selected, settings:c.settings.get(c.selected), phase:c.phases.get(c.selected) ?? 0,
      rotation:c.rotation, rotationSpeed:c.rotationSpeed, center:c.center, width:c.width
    });
    const palette = selectedPalette();
    const effect = effectSpec();
    const foreground = {...state.foreground[state.mode]};
    if (palette.foreground) {
      Object.assign(foreground, limitedInk, {
        textColor: inkColor(palette, limitedInk.text),
        iconColor: inkColor(palette, limitedInk.icon)
      });
    }
    return {
      version:1, lines:{...lineScene,phase:state.linePhase,moving:state.linesMoving,options:state.lines},
      lineWarp:{...state.lineWarp},
      field:{source:effect.group === "fluid" ? "Fluvi-fluid-effects.js" : "exptv2@02abfd5f7061fb03282531c55fda17769523a6eb",mode:state.mode,
        palette:palette.id,window:state.windows[palette.kind],sample,moving:state.fieldMoving,
        ...(palette.gradient ? {categoryGradient:palette.gradient,categoryScale:palette.colors} : {}),
        family:state.family,effect:state.effect,shaderId:effect.shaderId,settings:effectValues.get(state.effect),
        elapsed:state.elapsed,phase:effect.group === "fluid" ? fluidTime : state.phase,orientation:state.orientation,inner:portal(state.inner),background:portal(state.background),
        tap:state.tapReference ? {...state.tap,...tapReference} : state.tap,
        foreground,iconSize:state.iconSize}
    };
  }
  function saveFile(type,extension,content) {
    const a = node("a");
    const url = URL.createObjectURL(new Blob([content],{type}));
    a.href = url;
    a.download = "fluvi-"+state.lines.shape+"."+extension;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url),5000);
  }
  $("save-json").addEventListener("click",() => saveFile("application/json","json",JSON.stringify(exportCombo())));
  $("save-svg").addEventListener("click",() => {
    const svg = $("line-layer").cloneNode(true);
    svg.removeAttribute("id");
    svg.removeAttribute("class");
    svg.setAttribute("width","480");
    svg.setAttribute("height","160");
    saveFile("image/svg+xml","svg",new XMLSerializer().serializeToString(svg));
  });
  $("clean-preview").addEventListener("click",() => {
    state.clean = !state.clean;
    $("clean-preview").setAttribute("aria-pressed",String(state.clean));
    drawForeground();
  });
  $("chart-visible").addEventListener("change", event => {
    state.chartVisible = event.target.checked;
    drawForeground();
  });

  function paletteControls() {
    const palette = selectedPalette();
    const {position, width} = state.windows[palette.kind];
    const controls = [];
    if (state.mode === "budget") {
      controls.push(dropdown("source", "Budget Header szín", [
        ["cool","Cool"], ...budgetTabs.map(tab => [tab.dataset.set,"Kategória · "+tab.textContent])
      ], palette.kind === "cool" ? "cool" : state.budgetSet,
        source => selectPalette(source === "cool" ? "cool" : state.categories[source])));
      if (palette.kind === "category") {
        const categories = paletteGroups[state.budgetSet].filter(p => p.kind === "category");
        controls.push(dropdown("category-select", "Kategória", categories.map(p => [p.id, p.label]),
          palette.id, selectPalette));
      }
    } else if (state.mode === "mind") {
      const options = [...paletteGroups.mind, ...paletteGroups.heat].map(p => [p.id, paletteName(p)]);
      controls.push(dropdown("mind-palette", "Mind paletta", options, palette.id, selectPalette));
    } else {
      const variants = paletteGroups.balance.filter(p => p.family === palette.family);
      const families = paletteGroups.balance.filter(p => p.variant === "original");
      controls.push(dropdown("balance-palette", "Balance paletta", families.map(p => [p.family, p.label]), palette.family, family => {
        const candidates = paletteGroups.balance.filter(p => p.family === family);
        selectPalette((candidates.find(p => p.variant === palette.variant) ?? candidates[0]).id);
      }));
      controls.push(dropdown("balance-variant", "Színerősség", variants.map(p => [p.id,p.variantLabel]), palette.id, selectPalette, variants.length === 1));
    }
    $("palette-window-controls").replaceChildren(
      range("palette-position", "Pozíció", 0, 100, 1, position, "%", value => {
        state.windows[palette.kind].position = value;
        updateSample();
      }),
      range("palette-width", "Ablakszélesség", 10, 100, 1, width, "%", value => {
        state.windows[palette.kind].width = value;
        updateSample();
      })
    );
    if (palette.kind === "heat") controls.push(node("p", "hint tuning-note", "Mind hőtérkép-paletta a fejléc anyagán kipróbálva."));
    $("palette-controls").replaceChildren(...controls);
  }

  function drawForeground() {
    const {mode, iconSize} = state;
    const palette = selectedPalette();
    const style = state.foreground[mode];
    const ink = palette.foreground ? limitedInk : style;
    const copy = {budget:["Fennmaradó keret","31 800 Ft"],mind:["Havi pontszám","80 / 100"],balance:["Havi nettó","+101 200 Ft"]}[mode];
    if (mode === "mind" && palette.kind === "mind") copy[1] = state.windows.mind.position + " / 100";
    $("preview-label").textContent = copy[0];
    $("preview-value").textContent = copy[1];
    $("preview-label").parentElement.style.color = inkColor(palette, ink.text);
    $("preview-label").parentElement.hidden = state.clean;
    const icon = $("mode-icon");
    icon.hidden = state.clean;
    icon.style.color = inkColor(palette, ink.icon);
    icon.style.setProperty("--mode-icon-size", 20 * (1 + iconSize / 100) + "px");
    if (icon.dataset.mode !== mode) {
      icon.replaceChildren($("icon-" + mode).content.cloneNode(true));
      icon.dataset.mode = mode;
    }
    const chart = $("preview-chart");
    $("chart-switch").hidden = state.clean || mode === "budget";
    chart.toggleAttribute("hidden", state.clean || !state.chartVisible || mode === "budget");
    chart.style.color = colorCss[style.chart];
    const path = mode === "mind" ? "M2 39L17 37L26 43L46 29L58 35L72 23L84 26L98 19L110 22L126 11L148 7"
      : "M2 38L13 39L21 48L29 48L38 8L49 11L59 7L70 12L84 14L97 18L108 18L120 22L129 28L148 31";
    $("chart-path").setAttribute("d", path);
    $("chart-veil").style.color = colorCss[style.veil];
    $("chart-area").setAttribute("d", style.showsVeil ? path + "L148 54H2Z" : "");
  }

  function foregroundControls() {
    const style = state.foreground[state.mode];
    const palette = selectedPalette();
    const fields = node("div", "two-fields");
    const addColor = (name, label) => {
      const ink = palette.foreground ? limitedInk : style;
      const options = palette.foreground
        ? [["soft", "Limited · " + palette.foreground], ...foregrounds.filter(([key]) => key !== "soft")]
        : foregrounds;
      fields.append(dropdown("foreground-" + name, label, options, ink[name], value => {
        ink[name] = value;
        drawForeground();
      }));
    };
    addColor("icon", "Ikon színe");
    addColor("text", "Szöveg színe");
    if (state.mode !== "budget") {
      addColor("chart", "Vonaldiagram színe");
      addColor("veil", "Fátyol színe");
    }
    const controls = [
      range("icon-size", "Módikon mérete", 0, 100, 1, state.iconSize, "%", value => {
        state.iconSize = value;
        drawForeground();
      }), fields
    ];
    if (state.mode !== "budget") controls.push(checkbox("veil-enabled", "Vonal alatti fátyol", style.showsVeil, value => {
      style.showsVeil = value;
      drawForeground();
    }));
    const modeLabel = {budget:"Budget",mind:"Mind",balance:"Balance"}[state.mode];
    controls.push(range("material-opacity", modeLabel + " áttetszőség", 0, 100, 1, style.opacity, "%", value => {
      style.opacity = value;
      refreshFallback();
      requestDraw();
    }));
    $("foreground-controls").replaceChildren(...controls);
  }

  const effectSpec = () => effects.find(effect => effect.id === state.effect);
  function selectEffect(effect) {
    if (effect.id === state.effect) return;
    fluidRenderer?.releaseSimulation();
    state.family = effect.family;
    state.effect = effect.id;
    fluidTime = 0;
    fluidError = false;
    lastTime = null;
    if (sample) refreshFallback();
    if (!rendererFailed) $("render-status").hidden = true;
    const warpToggle = $("line-warp-enabled");
    if (warpToggle) {
      warpToggle.disabled = state.lines.shape === "none" || state.family === "fluid";
      showWarpControls();
    }
  }
  function controlsFor(prefix, specs, values, callback, disabled = false) {
    return specs.map(control => range(prefix + control.id, control.label, control.min, control.max, control.step,
      values[control.id], control.unit, value => {
        values[control.id] = value;
        callback();
      }, disabled));
  }

  function effectControls() {
    const effect = effectSpec();
    const options = effects.filter(spec => spec.family === state.family);
    const label = {classicReference:"Effekt",fullFieldFlow:"Áramlás típusa",spaceFabricWarp:"Térszövet típusa",fluid:"Színáramlás típusa"}[state.family];
    $("animation-selectors").replaceChildren(
      dropdown("animation-family", "Animációs család", families, state.family, family => {
        selectEffect(effects.find(spec => spec.family === family && spec.shaderId !== 0));
        effectControls();
        $("animation-family").focus({preventScroll:true});
        requestDraw();
      }),
      dropdown("effect", label, options.map(spec => [spec.id,spec.label]), state.effect, id => {
        selectEffect(effects.find(spec => spec.id === id));
        effectControls();
        $("effect").focus({preventScroll:true});
        requestDraw();
      })
    );
    const values = effectValues.get(effect.id);
    const primary = effect.controls.filter(c => c.id === "strength" || c.id === "speed");
    const extra = effect.controls.filter(c => c.id !== "strength" && c.id !== "speed");
    $("animation-sliders").replaceChildren(...controlsFor("effect-", primary, values, requestDraw));

    const controls = [];
    if (effect.group === "fluid") controls.push(node("p", "hint tuning-note", "A folyékony színmező a kijelölt palettaablak összes köztes színpontját használja. A vonalréteg külön animálható. A szalagtorzítás és a portáleffektek a klasszikus háttérrenderelőhöz tartoznak."));
    if (state.family === "classicReference") controls.push(node("p", "hint tuning-note", "Referencia mozgás · 69d109"));
    if (state.family === "fullFieldFlow") {
      const direction = state.orientation;
      controls.push(checkbox("orientation-enabled", "Színirány sodródás", direction.enabled, value => {
        direction.enabled = value;
        effectControls();
        $("orientation-enabled").focus({preventScroll:true});
        requestDraw();
      }));
      if (direction.enabled) {
        for (const [key,label,max,step,unit] of [
          ["angle","Alapszög",360,1,"°"],["sweep","Szögkilengés",120,1,"°"],["speed","Szögmozgás sebesség",1,.01,""],["phase","Szögfázis",360,1,"°"]
        ]) {
          controls.push(range("orientation-" + key, label, 0, max, step, direction[key], unit, value => {
            direction[key] = value;
            requestDraw();
          }));
        }
      }
    }
    controls.push(...controlsFor("effect-", extra, values, requestDraw));
    $("effect-controls").replaceChildren(...controls);
  }

  const portalSpec = channel => data.portal.find(spec => spec.id === channel.selected);
  function portalControls(key) {
    const channel = state[key];
    const spec = portalSpec(channel);
    const values = channel.settings.get(spec.id);
    const row = node("div", "portal-row");
    row.append(checkbox(key + "-enabled", "Bekapcsolva", channel.enabled, value => {
      channel.enabled = value;
      portalControls(key);
      $(key + "-enabled").focus();
      requestDraw();
    }), dropdown(key + "-effect", "Effekt", data.portal.map(spec => [spec.id,spec.label]), channel.selected, id => {
      channel.selected = id;
      portalControls(key);
      $(key + "-effect").focus();
      requestDraw();
    }, !channel.enabled));
    const controls = [row, button("Aktív mód reset", () => {
      channel.settings.set(spec.id, defaults(spec.controls));
      if (key === "background" && spec.id === "solidA") [channel.center, channel.width] = [50, 68];
      portalControls(key);
      requestDraw();
    }, !channel.enabled)];
    if (key === "inner") {
      controls.push(checkbox(key + "-rotation", "Rotáció", channel.rotation, value => {
        channel.rotation = value;
        requestDraw();
      }, !channel.enabled));
    }
    const sliders = key === "inner" ? [["rotationSpeed","Rotáció sebesség",0]] : [["center","Közép",0],["width","Ablak",10]];
    for (const [keyName,label,min] of sliders) {
      controls.push(range(key + "-" + keyName, label, min, 100, 1, channel[keyName], "%", value => {
        channel[keyName] = value;
        requestDraw();
      }, !channel.enabled));
    }
    controls.push(...controlsFor(key + "-", spec.controls, values, requestDraw, !channel.enabled));
    $(key + "-controls").replaceChildren(...controls);
  }

  const tapReference = {dynamicTrailStrengthPercent:100, tapStartSizePercent:100, tapStrengthPercent:100, tapSpeedPercent:100, dragRippleLifetimeSeconds:.8};
  function tapControls() {
    const controls = [
      button("Pulzus indítása", () => { state.pulseAt = state.elapsed; requestDraw(); }),
      dropdown("tap-preset", "Érintési hullám", [["reference","Jelenlegi"],["custom","Saját"]],
        state.tapReference ? "reference" : "custom", value => {
          state.tapReference = value === "reference";
          tapControls();
          $("tap-preset").focus();
        })
    ];
    const fields = data.tap.filter(c => c.id in tapReference);
    for (const c of fields) {
      controls.push(range("tap-" + c.id, c.label, c.min, c.max, c.step, state.tapReference ? tapReference[c.id] : state.tap[c.id], c.unit, value => {
        state.tap[c.id] = value;
        if (state.tapReference) {
          state.tapReference = false;
          tapControls();
          $("tap-" + c.id).focus();
        }
      }));
    }
    $("tap-controls").replaceChildren(...controls);
  }

  function updateSelection() {
    const palette = selectedPalette();
    const focused = $("palette-controls").contains(document.activeElement) ? document.activeElement.id : "";
    for (const [id,row] of rows) row.setAttribute("aria-pressed", String(id === palette.id));
    for (const [id,button] of gradientButtons) button.setAttribute("aria-pressed", String(id === palette.id));
    document.querySelectorAll("[data-mode]").forEach(b => {
      if (b.tagName === "BUTTON") b.setAttribute("aria-pressed", String(b.dataset.mode === state.mode));
    });
    $("selected-palette").textContent = palette.foreground ? palette.label + " · Limited" : paletteName(palette);
    $("sample-track").style.background = `linear-gradient(90deg, ${palette.colors.map((c, i) => `${c} ${palette.positions?.[i] ?? i * 100 / (palette.colors.length - 1)}%`).join(", ")})`;
    paletteControls();
    if (focused) $(focused)?.focus({preventScroll:true});
    foregroundControls();
    updateSample();
  }

  function updateSample() {
    const palette = selectedPalette();
    const {position,width} = state.windows[palette.kind];
    sample = sampleWindow(palette, position, width);
    if (drawLines && ["palette","relative"].includes(state.lines.mode)) refreshLines();
    $("sample-probes").replaceChildren(...sample.colors.map((color, i) => {
      const probe = node("span", "probe");
      const swatch = node("i");
      swatch.style.background = color;
      probe.append(swatch, node("b", "", ["A","Közép","B"][i]), node("code", "", color));
      return probe;
    }));
    const [left, center, right] = sample.positions;
    $("sample-window").style.left = left + "%";
    $("sample-window").style.right = 100 - right + "%";
    $("sample-center").style.left = center + "%";
    $("sample-range").textContent = `${format(left)}–${format(right)}% · ${format(sample.slots)} színköz · ${palette.colors.length} slot`;
    drawForeground();
    refreshFallback();
    requestDraw();
  }

  function refreshFallback() {
    const stops = state.family === "fluid" ? sample.stops.map(({position,color}) => `${color} ${position*100}%`) : sample.colors;
    fallback.style.background = `linear-gradient(112deg in srgb, ${stops.join(", ")})`;
    fallback.style.opacity = state.foreground[state.mode].opacity / 100;
  }

  const smooth = t => { const x = clamp(t); return x * x * (3 - 2 * x); };
  function cubic(time, x1, y1, x2, y2) {
    const curve = (t,a,b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
    let lo = 0, hi = 1;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      if (curve(mid,x1,x2) < time) lo = mid;
      else hi = mid;
    }
    return curve((lo + hi) / 2,y1,y2);
  }

  function touchFrame() {
    const tuning = state.tapReference ? {...state.tap,...tapReference} : state.tap;
    const {elapsed} = state;
    const {release} = tapState;
    const age = event => (elapsed - event.started) * tuning.tapSpeedPercent / 100;
    const strength = tuning.tapStrengthPercent / 100;
    const trailStrength = tuning.dynamicTrailStrengthPercent / 100;
    tapState.ripples = tapState.ripples.filter(ripple => age(ripple) < 1.6848);
    tapState.trails = tapState.trails.filter(trail => elapsed - trail.started < tuning.dragRippleLifetimeSeconds);
    if (release && age(release) >= 1.74) tapState.release = null;
    let overlay = null;
    if (tapState.release) {
      const t = age(release);
      const fade = cubic(clamp(t / 1.56), .25, .1, .25, 1);
      const transform = cubic(clamp(t * 1000 / tuning.releaseDurationMs), .19, 1, .22, 1);
      overlay = {point:release.point, opacity:.96 * (1 - fade) * strength,
        scale:lerp(.8, 1.42, transform) - .8 * (1 - tuning.tapStartSizePercent / 100) * (1 - smooth(t / .18)),
        blur:lerp(7, 20, fade)};
    }
    return {
      live:tapState.pointer !== null && trailStrength > .0001 ? tapState.point : null, overlay, trailStrength,
      radius:tuning.rippleRadiusTravel, intensity:tuning.rippleIntensity * strength,
      light:tuning.pulseLight * strength, trailSize:tuning.trailSize,
      ripples:tapState.ripples.map(r => [...r.point, clamp(age(r) / 1.6848), 1]),
      trails:tapState.trails.map((r, i) => [...r.point, clamp((elapsed - r.started) / tuning.dragRippleLifetimeSeconds * .8), i === 0 ? -Math.abs(r.velocity) : r.velocity])
    };
  }

  function touchPoint(event, bounds) {
    return [(event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height];
  }
  const inBounds = point => point.every(axis => axis >= 0 && axis <= 1);
  function appendTrail(point, started, velocity) {
    tapState.trails.push({point,started,velocity});
    if (tapState.trails.length > 25) tapState.trails.shift();
  }
  canvas.addEventListener("pointerdown", event => {
    if (tapState.pointer !== null || event.button !== 0) return;
    tapState.pointer = event.pointerId;
    tapState.point = touchPoint(event, canvas.getBoundingClientRect());
    tapState.ts = event.timeStamp;
    tapState.emitted = state.elapsed;
    tapState.dragStart = tapState.point;
    tapState.dragging = false;
    tapState.breakPath = false;
    tapState.velocity = 0;
    canvas.setPointerCapture(event.pointerId);
    appendTrail(tapState.point, state.elapsed, -.0001);
    requestDraw();
  });
  canvas.addEventListener("pointermove", event => {
    if (event.pointerId !== tapState.pointer) return;
    const bounds = canvas.getBoundingClientRect();
    const point = touchPoint(event, bounds);
    if (!inBounds(point)) {
      tapState.breakPath = true;
      return;
    }
    const distance = (a,b) => Math.hypot((a[0]-b[0])*bounds.width,(a[1]-b[1])*bounds.height);
    const velocity = clamp(distance(point, tapState.point) / Math.max(1, event.timeStamp - tapState.ts || 8) * 1000, 0, 1200);
    tapState.velocity = tapState.velocity === 0 ? velocity : lerp(tapState.velocity, velocity, .36);
    tapState.ts = event.timeStamp;
    tapState.point = point;
    if (!tapState.dragging && distance(point, tapState.dragStart) < 5) { requestDraw(); return; }
    tapState.dragging = true;
    const last = tapState.trails.at(-1);
    if (!last || tapState.breakPath) {
      appendTrail(point, state.elapsed, -Math.max(.0001, tapState.velocity / 1200));
      tapState.breakPath = false;
    } else {
      const gap = distance(last.point, point);
      if (gap > .001) {
        const slow = state.elapsed - tapState.emitted >= .21 && gap >= 1;
        const count = slow ? 1 : Math.ceil(gap / 12);
        for (let i = 1; i <= count; i++) appendTrail(
          point.map((v, axis) => lerp(last.point[axis], v, i / count)),
          lerp(last.started, state.elapsed, i / count), Math.max(.0001, tapState.velocity / 1200)
        );
      }
    }
    tapState.emitted = state.elapsed;
    requestDraw();
  });
  for (const eventName of ["pointerup","pointercancel","lostpointercapture"]) {
    canvas.addEventListener(eventName, event => {
      if (event.pointerId !== tapState.pointer) return;
      tapState.pointer = null;
      const point = touchPoint(event, canvas.getBoundingClientRect());
      if (eventName === "pointerup" && inBounds(point)) {
        tapState.release = {point, started:state.elapsed};
        tapState.ripples.push(tapState.release);
        if (tapState.ripples.length > 10) tapState.ripples.shift();
      }
      requestDraw();
    });
  }

  function channelFrame(channel, delta) {
    const spec = portalSpec(channel);
    const values = channel.settings.get(spec.id);
    let phase = channel.phases.get(spec.id) ?? 0;
    if (channel.enabled && spec.animated) {
      phase += delta * (spec.id === "livingArchipelago" ? values.wanderSpeed : values.driftSpeed) / 24;
      channel.phases.set(spec.id, phase);
    }
    return {...channel,spec,values,phase};
  }

  function markFallback(error) {
    console.warn("Fluvi WebGL:", error);
    renderer = null;
    fluidRenderer = null;
    rendererFailed = true;
    canvas.hidden = true;
    canvas.removeAttribute("data-ready");
    header.removeAttribute("data-line-warp");
    fallback.hidden = false;
    $("render-status").hidden = false;
    $("render-status").textContent = "A háttéranimációhoz és a szalagtorzításhoz WebGL 2 szükséges.";
  }

  function disableLineWarp() {
    state.lineWarp.enabled = false;
    header.removeAttribute("data-line-warp");
    $("line-warp-enabled").checked = false;
    showWarpControls();
  }

  function requestDraw() {
    fieldDirty = true;
    scheduleFrame();
  }

  function scheduleFrame() {
    if (!inView || animation) return;
    animation = requestAnimationFrame(paint);
  }

  function paint(now) {
    animation = 0;
    if (!inView) { lastTime = null; return; }
    const effect = effectSpec();
    const isFluid = effect.group === "fluid";
    if (!isFluid && !renderer && !rendererFailed) {
      try {
        renderer = createRenderer(canvas);
      } catch (error) {
        markFallback(error);
      }
      lastTime = null;
    }
    if (!fieldDirty && (isFluid || state.lineWarp.enabled) && lastTime !== null && now - lastTime < 1000 / 30 - 2) {
      scheduleFrame();
      return;
    }
    const dt = state.paused || lastTime === null ? 0 : Math.min(.12, (now - lastTime) / 1000);
    const delta = state.fieldMoving ? dt : 0;
    lastTime = now;
    const moving = state.linesMoving && lineScene.paths.length && state.lines.amount !== 0;
    if (moving && dt) {
      state.linePhase = (state.linePhase + dt / lineScene.period) % 1;
      drawLines(state.linePhase);
      const slider = $("line-phase");
      const percent = Math.round(state.linePhase*100);
      if (slider.valueAsNumber !== percent) {
        slider.value = percent;
        slider.closest("label").querySelector("output").textContent = percent+"%";
      }
    }
    state.elapsed += delta;
    const settings = effectValues.get(effect.id);
    if (isFluid) fluidTime += delta * settings.speed / 42;
    else state.phase += delta * (settings.speed ?? 0);
    const inner = channelFrame(state.inner, isFluid ? 0 : delta);
    const background = channelFrame(state.background, isFluid ? 0 : delta);
    const pulse = clamp(1 - (state.elapsed - state.pulseAt) / 1.56);
    const warp = state.lineWarp;
    const warpActive = !isFluid && !!renderer && warp.enabled && (warp.stretch || warp.mix) && lineScene.paths.length > 0;
    // Keep a frozen shader frame under moving vectors until its inputs change.
    if (fieldDirty || state.fieldMoving || (warpActive && moving)) {
      let lineWarp = null;
      let warped = false;
      let drawn;
      if (warpActive) {
        lineWarp = () => {
          rasterizeLines ??= lines.createRasterizer();
          const ratio = Math.min(1.25, window.devicePixelRatio || 1);
          const width = Math.max(1, Math.round(header.clientWidth * ratio));
          const height = Math.max(1, Math.round(header.clientHeight * ratio));
          return {...warp, material:rasterizeLines(lineScene,state.linePhase,width,height)};
        };
      }
      try {
        const opacity = state.foreground[state.mode].opacity;
        if (isFluid && !rendererFailed && !fluidError) {
          fluidRenderer ??= fluid.createRenderer(canvas);
          if (effect.simulation === "fluid" && !fluidRenderer.hasFloatBuffers) {
            throw new Error("A folyadékszimulációhoz lebegőpontos WebGL 2 rendertextúra szükséges.");
          }
          drawn = fluidRenderer.draw({mode:effect,values:settings,sample,time:fluidTime,dt:delta,opacity,spatialMask:false});
        } else if (!isFluid && renderer) {
          warped = renderer.draw({elapsed:state.elapsed, phase:state.phase, sample, effect,
            settings, inner, background, orientation:state.orientation, opacity, tap:touchFrame(), pulse, lineWarp});
          drawn = warped === null ? null : !renderer.gl.isContextLost();
        }
      } catch (error) {
        if (isFluid) {
          fluidError = true;
          $("render-status").hidden = false;
          $("render-status").textContent = error.message || "A színáramlást nem tudta megjeleníteni a böngésző.";
        } else markFallback(error);
      }
      if (drawn === null) {
        compileSince ??= now;
        if (now - compileSince > 900) {
          $("render-status").hidden = false;
          $("render-status").textContent = "A háttéreffekt előkészítése folyamatban van.";
        }
        canvas.removeAttribute("data-ready");
        fallback.hidden = false;
        header.removeAttribute("data-line-warp");
        fieldDirty = true;
        lastTime = null;
        if (!compileRetry) {
          compileRetry = setTimeout(() => {
            compileRetry = 0;
            scheduleFrame();
          }, 85);
        }
        return;
      }
      if (compileSince !== null) {
        compileSince = null;
        if (!rendererFailed && !fluidError) $("render-status").hidden = true;
      }
      canvas.toggleAttribute("data-ready", drawn === true);
      fallback.hidden = drawn === true;
      if (warpActive && !warped) {
        disableLineWarp();
        if (!rendererFailed) {
          $("render-status").hidden = false;
          $("render-status").textContent = "A böngésző nem tudta megjeleníteni a szalagtorzítást. A háttér és a vonalréteg tovább fut.";
        }
      }
      header.toggleAttribute("data-line-warp", Boolean(warped));
      fieldDirty = false;
    }
    const active = effect.shaderId !== 0 || (inner.enabled && inner.spec.animated) ||
      (background.enabled && background.spec.animated) || pulse > 0 || tapState.pointer !== null ||
      tapState.ripples.length || tapState.trails.length || tapState.release;
    const canAnimate = isFluid ? !!fluidRenderer && !fluidError : !!renderer;
    if (!state.paused && (moving || (active && canAnimate && state.fieldMoving))) scheduleFrame();
    else lastTime = null;
  }

  function updatePlayback() {
    $("pause-motion").textContent = state.paused ? "Lejátszás" : "Szünet";
    $("pause-motion").setAttribute("aria-pressed", String(state.paused));
    updateGallery();
  }

  $("pause-motion").addEventListener("click", () => {
    state.paused = !state.paused;
    lastTime = null;
    updatePlayback();
    requestDraw();
  });
  document.querySelectorAll("button[data-mode]").forEach(button => button.addEventListener("click", () => {
    state.mode = button.dataset.mode;
    updateSelection();
  }));
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    disableLineWarp();
    markFallback("WebGL context lost");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    rendererFailed = false;
    fluidError = false;
    canvas.hidden = false;
    $("render-status").hidden = true;
    requestDraw();
  });
  document.addEventListener("visibilitychange", () => { lastTime = galleryLast = null; });

  buildPalettes();
  buildCombos();
  const initialPreset = location.hash === "#szalagok"
    ? lines.presets.find(preset => preset.id === "profile")
    : lines.presets[0];
  applyCombo(initialPreset,false);
  function openWarpExample() {
    if (location.hash !== "#szalagtorzitas") return;
    applyCombo(lines.presets.find(preset => preset.id === "profile"),false);
    state.windows.balance = {position:25, width:40};
    selectPalette("softRainbow-saturated");
    const flow = effectValues.get("freeFlow");
    flow.strength = 1;
    flow.speed = 1;
    effectControls();
    state.lines.amount = 140;
    state.lines.period = 6;
    state.lineWarp.enabled = true;
    lineControls();
    refreshLines();
  }
  function openBudgetTab() {
    budgetTabs.find(tab => "#"+tab.id === location.hash)?.click();
  }
  openBudgetTab();
  openWarpExample();
  window.addEventListener("hashchange",openBudgetTab);
  window.addEventListener("hashchange",openWarpExample);
  tapControls();
  updatePlayback();
  new ResizeObserver(requestDraw).observe(header);
  const stage = header.closest(".lab-stage");
  new ResizeObserver(() => $("teszt").style.setProperty("--stage-height", stage.offsetHeight + "px")).observe(stage);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (!inView) lastTime = null;
    requestDraw();
  }).observe(header);
  new IntersectionObserver(([entry]) => {
    galleryVisible = entry.isIntersecting;
    updateGallery();
  }).observe($("combo-title").closest(".combo-group"));
})();
