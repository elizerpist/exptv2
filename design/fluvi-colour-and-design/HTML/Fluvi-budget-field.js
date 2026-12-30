(() => {
  "use strict";
  const model = window.fluviHeaderModel;
  const lineModel = window.fluviLines;
  const fluid = window.fluviFluidEffects;
  const layerModel = window.fluviBudgetLayers;
  const data = window.fluviHeaderData;
  const paletteGroups = {
    mind:[...data.mind.map(spec => ({...spec,kind:"mind"})), ...data.heat.map(spec => ({...spec,kind:"heat"}))],
    balance:data.balance.map(spec => ({...spec,kind:"balance"}))
  };
  const palettes = new Map(Object.values(paletteGroups).flat().map(spec => [spec.id,spec]));
  const initialLine = lineModel.presets.find(preset => preset.id === "arc");
  const white = "#FFFFFF";
  const portal = {
    enabled:false, spec:window.fluviHeaderData.portal[0], center:50, width:30,
    rotation:false, rotationSpeed:0, phase:0, values:{}
  };
  const tap = {ripples:[], trails:[], overlay:null, live:null, radius:0, intensity:0, light:0, trailStrength:0, trailSize:0};
  const orientation = {enabled:false, angle:112, phase:0, sweep:0, speed:0};

  function applyColors(surface, wave, category, sample) {
    const [a,middle,b] = sample.colors;
    wave.style.setProperty("--wave-a",a);
    wave.style.setProperty("--wave-mid",middle);
    wave.style.setProperty("--wave-b",b);
    wave.style.setProperty("--wave-stops",sample.stops.map(({position,color}) => `${color} ${position*100}%`).join(", "));
    const base = model.perceptualMix(category,middle,.65);
    surface.style.setProperty("--base-start",model.perceptualMix(white,base,.25));
    surface.style.setProperty("--base-middle",model.perceptualMix(white,base,.185));
    surface.style.setProperty("--base-end",model.perceptualMix(white,base,.075));
  }

  function mount({canvas,wave,lineLayer,surface,onError}) {
    const renderers = new Map();
    let field, drawLines, fluidRenderer, composer, cancelFrame;
    let contextLost = false, failed = false, inView = false, dirty = true;
    let lastTime = null, pendingTimer = 0, elapsed = 0, phase = 0, impulseStarted = null;

    function scheduleFrame() {
      if (!field || cancelFrame || !inView || document.hidden) return;
      if (field.effect.group === "fluid") {
        const frame = requestAnimationFrame(paint);
        cancelFrame = () => cancelAnimationFrame(frame);
      } else {
        const timer = setTimeout(() => paint(performance.now()),32);
        cancelFrame = () => clearTimeout(timer);
      }
    }

    function requestDraw() {
      dirty = true;
      scheduleFrame();
    }

    function paint(now) {
      cancelFrame = null;
      if (!inView || document.hidden) { lastTime = null; return; }
      if (!dirty && lastTime !== null && now - lastTime < 1000 / 30 - 2) {
        scheduleFrame();
        return;
      }
      const {effect, settings, sample, playing, spatialMask = true, layers = [], impulseAt = 0} = field;
      const dt = playing && lastTime !== null ? Math.min(.05,(now-lastTime)/1000) : 0;
      lastTime = now;
      elapsed += dt;
      const isFluid = effect.group === "fluid";
      phase += dt * (isFluid ? settings.speed / 42 : settings.speed ?? 0);
      const requestAge = Date.now() - impulseAt;
      const age = impulseStarted === null ? 0 : now - impulseStarted;
      const pulseActive = (impulseStarted !== null || (requestAge >= 0 && requestAge < 6000)) &&
        age < layerModel.impulseMs && layers.some(layer => layer.motion === "momentary" && layer.strength > 0);
      const pulse = pulseActive ? Math.sin(Math.PI * age / layerModel.impulseMs) : 0;
      const activeLayers = layers.flatMap(({type,motion,strength,speed},index) => {
        const amount = strength/100 * (motion === "momentary" ? pulse : 1);
        const clock = motion === "momentary" ? age/1000 : elapsed;
        return amount > 0 ? [{type,strength:amount,time:clock*speed/50+index*.8}] : [];
      });
      const squeeze = spatialMask && Boolean(field.squeeze);
      const compose = activeLayers.length > 0 || pulseActive || squeeze;
      if (!isFluid) drawLines(elapsed / 16 % 1);
      if (!failed) {
        try {
          let target;
          let drawn;
          if (compose || layers.length) composer ??= layerModel.create(canvas);
          if (compose) target = composer.begin();
          if (target === null) {
            drawn = null;
          } else if (isFluid) {
            fluidRenderer ??= fluid.createRenderer(canvas);
            if (effect.simulation === "fluid" && !fluidRenderer.hasFloatBuffers) {
              throw new Error("A folyadékszimulációhoz lebegőpontos WebGL 2 rendertextúra szükséges.");
            }
            drawn = fluidRenderer.draw({mode:effect,values:settings,sample,time:phase,dt,spatialMask:spatialMask && !squeeze,target});
          } else {
            const maskSource = spatialMask && !compose;
            if (!renderers.has(maskSource)) renderers.set(maskSource, model.createRenderer(canvas,{
              passive:true, pixelBudget:48000, transformSource:maskSource ? fluid.applySpatialMask : undefined
            }));
            const renderer = renderers.get(maskSource);
            drawn = renderer.draw({sample,elapsed,phase,effect,settings,
              inner:portal,background:portal,orientation,tap,opacity:100,pulse:0,target});
          }
          const ready = !contextLost && (isFluid ? drawn === true : drawn !== null);
          if (ready && compose) composer.present(activeLayers,spatialMask,squeeze);
          if (ready && pulseActive && impulseStarted === null) impulseStarted = now;
          canvas.toggleAttribute("data-ready", ready);
          if (drawn === null) {
            dirty = true;
            if (!pendingTimer) pendingTimer = setTimeout(() => {
              pendingTimer = 0;
              scheduleFrame();
            },85);
            return;
          }
        } catch (error) {
          canvas.removeAttribute("data-ready");
          failed = true;
          onError?.(error.message || "Az effekt GPU-megjelenítése nem sikerült.");
        }
      }
      dirty = false;
      if ((playing && (!failed || !isFluid)) || (pulseActive && !failed)) scheduleFrame();
      else lastTime = null;
    }

    function update(next) {
      const changed = next.effect.id !== field?.effect.id;
      const changedMask = (next.spatialMask ?? true) !== (field?.spatialMask ?? true);
      if (next.impulseAt !== field?.impulseAt) impulseStarted = null;
      if (changed) {
        cancelFrame?.();
        cancelFrame = null;
        fluidRenderer?.releaseSimulation();
        failed = contextLost;
        canvas.removeAttribute("data-ready");
        onError?.(null);
        phase = 0;
      }
      if (changedMask || next.squeeze !== field?.squeeze) {
        canvas.removeAttribute("data-ready");
        failed = contextLost;
      }
      if (next.layers !== field?.layers && failed && !contextLost) {
        failed = false;
        onError?.(null);
      }
      if (changed || next.playing !== field?.playing) lastTime = null;
      const legacy = next.effect.group !== "fluid";
      wave.toggleAttribute("data-legacy", legacy);
      if (legacy && (changed || next.sample !== field?.sample)) {
        const [a,middle,b] = next.sample.colors;
        const settings = lineModel.settings(initialLine);
        Object.assign(settings,{amount:56,opacity:65,fill:53,colors:[
          model.perceptualMix(middle,white,.74),model.perceptualMix(a,b,.36)
        ]});
        drawLines = lineModel.mount(lineLayer,lineModel.scene(settings,next.sample.colors),`${canvas.id}-`);
        drawLines(elapsed / 16 % 1);
      }
      field = next;
      requestDraw();
    }

    canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      canvas.removeAttribute("data-ready");
      contextLost = failed = true;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      renderers.clear();
      fluidRenderer = null;
      composer = null;
      contextLost = failed = false;
      onError?.(null);
      requestDraw();
    });
    document.addEventListener("visibilitychange", () => { lastTime = null; scheduleFrame(); });
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      lastTime = null;
      if (inView) requestDraw();
    }).observe(surface);
    new ResizeObserver(requestDraw).observe(wave);
    return {update};
  }

  window.fluviBudgetField = {applyColors,mount,paletteGroups,palettes};
})();
