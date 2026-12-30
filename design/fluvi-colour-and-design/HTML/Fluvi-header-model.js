// Port of exptv2's palette policies and retained shader inputs.
(() => {
  "use strict";
  const data = window.fluviHeaderData;
  const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const hex = channels => "#" + channels.map(c => Math.round(clamp(c) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
  const tau = 2 * Math.PI;
  const degree = Math.PI / 180;
  const hue = radians => (radians % tau + tau) % tau;

  function toLab(color) {
    const [r, g, b] = rgb(color).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
    const l = (.4122214708 * r + .5363325363 * g + .0514459929 * b) ** (1 / 3);
    const m = (.2119034982 * r + .6806995451 * g + .1073969566 * b) ** (1 / 3);
    const s = (.0883024619 * r + .2817188376 * g + .6299787005 * b) ** (1 / 3);
    return [
      .2104542553 * l + .7936177850 * m - .0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + .4505937099 * s,
      .0259040371 * l + .7827717662 * m - .8086757660 * s
    ];
  }

  function linearRgb(lightness, chroma, radians) {
    const a = chroma * Math.cos(radians);
    const b = chroma * Math.sin(radians);
    const l = (lightness + .3963377774 * a + .2158037573 * b) ** 3;
    const m = (lightness - .1055613458 * a - .0638541728 * b) ** 3;
    const s = (lightness - .0894841775 * a - 1.2914855480 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
      -.0041960863 * l - .7034186147 * m + 1.7076147010 * s
    ];
  }

  function gamutMap(lightness, chroma, radians) {
    const inGamut = values => values.every(x => x >= -.000001 && x <= 1.000001);
    let result = linearRgb(lightness, chroma, radians);
    if (!inGamut(result)) {
      let low = 0;
      let high = chroma;
      result = linearRgb(lightness, 0, radians);
      for (let i = 0; i < 20; i++) {
        const mid = (low + high) / 2;
        const candidate = linearRgb(lightness, mid, radians);
        if (inGamut(candidate)) {
          low = mid;
          result = candidate;
        } else {
          high = mid;
        }
      }
    }
    return hex(result.map(x => x <= .0031308 ? x * 12.92 : 1.055 * Math.max(0, x) ** (1 / 2.4) - .055));
  }

  function perceptualMix(first, second, t) {
    const right = toLab(second);
    const [l, a, b] = toLab(first).map((value, i) => lerp(value, right[i], clamp(t)));
    return gamutMap(l, Math.sqrt(a * a + b * b), hue(Math.atan2(b, a)));
  }

  function shiftTone(color, lightnessDelta) {
    const [l, a, b] = toLab(color);
    return gamutMap(clamp(l + lightnessDelta, .12, 1), Math.hypot(a, b), hue(Math.atan2(b, a)));
  }

  function categoryColors(color) {
    const [l, a, b] = toLab(color);
    const c = Math.sqrt(a * a + b * b);
    const h = hue(Math.atan2(b, a));
    const [, direction, floor, drop] = data.catRules.find(rule => h / degree < rule[0]);
    const headroom = Math.max(.028, .982 - l);
    const leadStart = l + clamp(headroom * .88, .062, .23);
    const leadEnd = l + clamp(headroom * .32, .018, .064);
    const terminal = Math.min(Math.max(floor, l - drop), l - .022);
    const lead = [0, .21, .48, .72, 1].map((p, i) => gamutMap(
      lerp(leadStart, leadEnd, p), Math.max(.016, c * [.18, .52, .78, .92, .98][i]),
      hue(h + direction * 24 * degree * (1 - [0, .18, .42, .66, .86][i]))
    ));
    // Compressed V1 retains the first two tail slots and inserts their midpoint.
    const tail = [.30, .66].map((p, i) => gamutMap(
      lerp(l, terminal, p), Math.max(.018, c * [1.03, 1][i]),
      hue(h - direction * 16 * degree * [.38, .72][i])
    ));
    return ["#FFFFFF", ...lead, color, tail[0], perceptualMix(...tail, .5), tail[1]];
  }

  const positionFor = (palette, i) => palette.positions?.[i] ?? i * 100 / (palette.colors.length - 1);
  function sampleScale(palette, percent) {
    const {colors, positions, kind} = palette;
    const p = clamp(percent, 0, 100);
    let lo, hi, t;
    if (positions) {
      hi = positions.findIndex(stop => p <= stop);
      if (p === positions[hi]) return colors[hi];
      lo = hi - 1;
      t = (p - positions[lo]) / (positions[hi] - positions[lo]);
    } else {
      const position = p / 100 * (colors.length - 1);
      lo = Math.floor(position);
      hi = Math.min(colors.length - 1, lo + 1);
      t = position - lo;
    }
    if (kind === "cool") {
      const start = rgb(colors[lo]).map(x => Math.round(x * 255));
      const end = rgb(colors[hi]).map(x => Math.round(x * 255));
      return hex(start.map((v, i) => Math.round(lerp(v, end[i], t)) / 255));
    }
    if (kind === "heat") {
      const end = rgb(colors[hi]);
      return hex(rgb(colors[lo]).map((v, i) => lerp(v, end[i], t)));
    }
    return perceptualMix(colors[lo], colors[hi], t);
  }

  function sampleWindow(palette, position, width) {
    const center = clamp(Math.round(position), 0, 100);
    const size = clamp(Math.round(width), 10, 100);
    const positions = [clamp(center - size / 2, 0, 100), center, clamp(center + size / 2, 0, 100)];
    const [left,,right] = positions;
    const colors = positions.map(p => sampleScale(palette, p));
    const stops = [{position:0,color:colors[0]}];
    palette.colors.forEach((color, index) => {
      const percent = positionFor(palette, index);
      if (percent > left && percent < right) stops.push({position:(percent-left)/(right-left),color});
    });
    stops.push({position:1,color:colors[2]});
    const indexAt = percent => {
      if (!palette.positions) return percent / 100 * (palette.colors.length - 1);
      const hi = palette.positions.findIndex(stop => percent <= stop);
      if (hi <= 0) return 0;
      const lo = palette.positions[hi - 1];
      return hi - 1 + (percent - lo) / (palette.positions[hi] - lo);
    };
    return {positions, colors, stops, colorAt: fraction => sampleScale(palette, lerp(left, right, clamp(fraction))),
      slots: indexAt(right) - indexAt(left)};
  }

  function deepTransforms(seconds, settings) {
    const {baseX, baseY, baseRadiusX, baseRadiusY} = data.deep;
    const [strength, speed, blobScale, anisotropy] = settings;
    const separation = settings[8];
    const spread = settings[10];
    const breathingAmount = settings[13];
    const breathingSpeed = settings[14];
    const t = seconds * speed;
    const layers = Array.from({length: 3}, (_, i) => {
      const phase = .47 + i * 1.73;
      const flow = strength * spread * (1 - i / 2 * .42);
      return [
        flow * (.040 * Math.sin(t * (.31 + i * .037) + phase) + .014 * Math.sin(t * (.67 + i * .021) + phase * 1.8)),
        flow * (.032 * Math.cos(t * (.27 + i * .041) + phase * .7) + .012 * Math.sin(t * (.59 + i * .016) + phase * 1.3)),
        Math.sin(seconds * breathingSpeed * (.92 + i * .11) + phase) * breathingAmount * [1, .625, .375][i],
        clamp(separation * i / 2 + Math.sin(seconds * breathingSpeed * (.29 + i * .047) + phase * 1.61) * separation * (.052 - i * .011))
      ];
    });
    const blobs = baseX.map((x, i) => {
      const layer = Math.floor(i / 5);
      const [, , breath, depth] = layers[layer];
      const phase = .41 + i * 1.137;
      const motion = spread * strength * (1 - layer / 2 * .46);
      const dx = motion * (.055 * Math.sin(t * (.63 + i * .017) + phase) + .018 * Math.sin(t * (1.17 + i * .011) + phase * 2.1));
      const dy = motion * (.046 * Math.cos(t * (.53 + i * .019) + phase * 1.4) + .015 * Math.sin(t * (.97 + i * .013) + phase * .7));
      const scale = Math.max(.08, blobScale * (1 + breath) * (1 + (depth - .5) * .14));
      const stretch = 1 + anisotropy * (.20 + .16 * Math.sin(.71 + i * .93));
      return [clamp(x + dx), clamp(baseY[i] + dy), 1 / Math.max(.04, baseRadiusX[i] * scale * stretch), 1 / Math.max(.04, baseRadiusY[i] * scale / stretch)];
    });
    return {layers, blobs};
  }

  function createProgram(gl, fragment) {
    const program = gl.createProgram();
    const vertex = "#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position=vec4(p*2.0-1.0,0.0,1.0); }";

    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    return program;
  }

  function createWarpPass(gl) {
    const program = createProgram(gl, window.fluviLineWarpShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    const uniforms = name => gl.getUniformLocation(program, name);
    const rasterSize = uniforms("uRasterSize");
    const aspect = uniforms("uAspect");
    const warpSettings = uniforms("uLineWarp");
    const guideCount = uniforms("uLineGuideCount");
    const guidePoints = uniforms("uLineGuide[0]");
    gl.useProgram(program);
    const textureNames = ["uLineMaterial", "uBackgroundFrame", "uBackgroundFlow"];
    const textures = textureNames.map((name, unit) => {
      gl.uniform1i(uniforms(name), unit);
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return texture;
    });
    const framebuffer = gl.createFramebuffer();
    const targets = [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1];
    let targetWidth = 0, targetHeight = 0;
    let uploadedLine;
    function bindTarget(width, height) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      if (width === targetWidth && height === targetHeight) return;
      targets.forEach((attachment, i) => {
        const unit = i + 1;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, textures[unit], 0);
      });
      gl.drawBuffers(targets);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("A szalagtorzítás renderelési célja nem érhető el.");
      }
      targetWidth = width;
      targetHeight = height;
    }

    function present({material, stretch, mix, reach}, width, height) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(program);
      gl.uniform2f(rasterSize, targetWidth, targetHeight);
      gl.uniform1f(aspect, width / height);
      gl.uniform3f(warpSettings, stretch / 100, mix / 100, reach / 100);
      textures.forEach((texture, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      });
      if (uploadedLine !== material) {
        const guide = material.segments.slice(0, 24);
        gl.uniform1i(guideCount, guide.length);
        gl.uniform4fv(guidePoints, new Float32Array(guide.flat()));
        gl.activeTexture(gl.TEXTURE0);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, material.canvas);
        } finally {
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        }
        uploadedLine = material;
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return {bindTarget, present};
  }

  function createRenderer(canvas, {passive = false, pixelBudget = 180000, transformSource} = {}) {
    const gl = canvas.getContext("webgl2", {alpha:true, antialias:false, premultipliedAlpha:false});
    if (!gl) throw new Error("WebGL 2 nem elérhető");
    const parallelCompile = gl.getExtension("KHR_parallel_shader_compile");
    const programs = new Map();
    const vao = gl.createVertexArray();
    let locations;
    function backgroundProgram(shaderId) {
      let entry = programs.get(shaderId);
      if (!entry) {
        // The shader ID is fixed for this program, allowing the driver to
        // eliminate the other 17 effects before starting the renderer.
        let source = window.fluviHeaderShader.replace(
          "uniform float uEffect;", "#define uEffect (" + shaderId.toFixed(1) + ")"
        );
        if (passive) {
          // The fullscreen background has no touch, Portal or ribbon passes.
          for (const name of ["uInteriorEnabled","uBackgroundEnabled","uRippleCount","uTouchOverlayActive","uTrailCount","uLiveTouchPointActive"]) {
            source = source.replace("uniform float "+name+";", "#define "+name+" (0.0)");
          }
          source = source.replace("uniform bool uWriteFlow;", "#define uWriteFlow false");
        }
        if (transformSource) source = transformSource(source);
        entry = {program:createProgram(gl, source)};
      }
      programs.delete(shaderId);
      programs.set(shaderId, entry);
      if (programs.size > 3) {
        const oldest = programs.keys().next().value;
        gl.deleteProgram(programs.get(oldest).program);
        programs.delete(oldest);
      }
      const {program} = entry;
      if (!entry.locations) {
        if (parallelCompile && !gl.getProgramParameter(program, parallelCompile.COMPLETION_STATUS_KHR)) return null;
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
        entry.locations = new Map(Array.from({length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)}, (_, i) => {
          const {name} = gl.getActiveUniform(program, i);
          return [name, gl.getUniformLocation(program, name)];
        }));
      }
      locations = entry.locations;
      return program;
    }
    let warpPass, warpFailed = false;
    const scalar = (name, value) => gl.uniform1f(locations.get(name) ?? null, value);
    const vec2 = (name, values) => gl.uniform2fv(locations.get(name) ?? null, values);
    const vec4 = (name, values) => gl.uniform4fv(locations.get(name) ?? null, values);
    const zeros = [0, 0, 0, 0];

    function portalUniforms(prefix, channel) {
      scalar(prefix + "Enabled", Number(channel.enabled));
      scalar(prefix + "Effect", channel.spec.shaderId);
      scalar(prefix + "Phase", channel.phase);
      scalar(prefix + "Center", channel.center / 100);
      scalar(prefix + "Window", channel.width / 100);
      scalar(prefix + "RotationEnabled", Number(channel.rotation));
      scalar(prefix + "RotationSpeed", channel.rotationSpeed / 100);
      const controls = [...channel.spec.controls.map(c => channel.values[c.id]), ...Array(12).fill(0)];
      for (let i = 0; i < 3; i++) vec4(prefix + i, controls.slice(i * 4, i * 4 + 4));
    }

    function draw(frame) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height || gl.isContextLost()) return false;
      const program = backgroundProgram(frame.effect.shaderId);
      if (!program) return null;
      let lineWarp = null;
      if (frame.lineWarp && !warpFailed) {
        try {
          lineWarp = frame.lineWarp();
        } catch (error) {
          warpFailed = true;
          console.warn("Fluvi szalagtextúra:", error);
        }
      }
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(pixelBudget / (width * height)));
      const pixels = frame.target ? [frame.target.width, frame.target.height] : [Math.round(width * ratio), Math.round(height * ratio)];
      if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) {
        [canvas.width, canvas.height] = pixels;
      }
      gl.viewport(0, 0, ...pixels);
      let warped = false;
      if (lineWarp?.material.segments.length && !warpFailed) {
        try {
          warpPass ??= createWarpPass(gl);
          warpPass.bindTarget(...pixels);
          warped = true;
        } catch (error) {
          warpFailed = true;
          console.warn("Fluvi szalagtorzítás:", error);
        }
      }
      if (!warped) gl.bindFramebuffer(gl.FRAMEBUFFER, frame.target?.framebuffer ?? null);
      gl.bindVertexArray(vao);
      gl.useProgram(program);
      gl.uniform1i(locations.get("uWriteFlow") ?? null, Number(warped));
      const {sample, elapsed, phase, settings, effect, orientation, tap} = frame;
      vec2("uSize", [width, height]);
      vec2("uRasterSize", pixels);
      scalar("uElapsed", elapsed);
      scalar("uPhase", phase);
      scalar("uOpacity", frame.opacity / 100);
      scalar("uPaletteSplit", sample.positions[1] / 100);
      scalar("uPulse", frame.pulse);
      scalar("uRenderQuality", effect.shaderId === 8 ? 1 : settings.renderScale ?? 1);
      for (let i = 0; i < 10; i++) vec4("uGradient" + i, [...rgb(sample.colors[Math.min(i, 2)]), 1]);
      vec4("uGradientStops0", [0, .5, 1, 1]);
      vec4("uGradientStops1", [1, 1, 1, 1]);
      vec4("uGradientStops2", [1, 1, 3, 1]);
      const packed = Array(40).fill(0);
      effect.controls.forEach(({id}, i) => packed[i] = settings[id]);
      packed.splice(36, 4, Number(orientation.enabled), orientation.angle + orientation.phase / 1000, orientation.sweep, orientation.speed);
      for (let i = 0; i < 10; i++) vec4("uMain" + i, packed.slice(i * 4, i * 4 + 4));
      if (effect.shaderId === 8) {
        const {blobs, layers} = deepTransforms(elapsed, packed);
        blobs.forEach((v, i) => vec4("uDeepBlob" + i, v));
        layers.forEach((v, i) => vec4("uDeepLayer" + i, v));
      }
      portalUniforms("uInterior", frame.inner);
      portalUniforms("uBackground", frame.background);
      scalar("uRippleCount", tap.ripples.length);
      scalar("uRippleRadiusTravel", tap.radius);
      scalar("uRippleIntensity", tap.intensity);
      scalar("uTapPulseLight", tap.light);
      for (let i = 0; i < 10; i++) vec4("uRipple" + i, tap.ripples[i] ?? zeros);
      scalar("uTouchOverlayActive", Number(tap.overlay !== null));
      if (tap.overlay) {
        vec2("uTouchOverlayOrigin", tap.overlay.point);
        scalar("uTouchOverlayOpacity", tap.overlay.opacity);
        scalar("uTouchOverlayScale", tap.overlay.scale);
        scalar("uTouchOverlayBlur", tap.overlay.blur);
      }
      scalar("uTouchInteractionOpacity", tap.trailStrength);
      scalar("uLiveTouchPointActive", Number(tap.live !== null));
      if (tap.live) {
        vec2("uLiveTouchPointOrigin", tap.live);
        scalar("uLiveTouchPointRadius", 7);
        scalar("uLiveTouchPointOpacity", clamp(.28 + .24 * tap.trailStrength, 0, .8));
      }
      scalar("uTrailCount", tap.trails.length);
      scalar("uTrailSize", tap.trailSize);
      for (let i = 0; i < 26; i++) vec4("uTrail" + i, tap.trails[i] ?? zeros);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (warped) {
        try {
          warpPass.present(lineWarp, width, height);
        } catch (error) {
          warpFailed = true;
          warped = false;
          gl.bindFramebuffer(gl.FRAMEBUFFER, frame.target?.framebuffer ?? null);
          gl.useProgram(program);
          gl.uniform1i(locations.get("uWriteFlow") ?? null, 0);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          console.warn("Fluvi szalagtorzítás:", error);
        }
      }
      return warped;
    }

    return {draw, gl};
  }

  window.fluviHeaderModel = {clamp, lerp, positionFor, sampleScale, sampleWindow, categoryColors, perceptualMix, shiftTone, createRenderer};
})();
