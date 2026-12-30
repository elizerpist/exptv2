// Original local material effects for the Fluvi header. The GPU simulation
// follows Stam's advection and pressure projection as described in GPU Gems 38.
(() => {
  "use strict";
  const control = (key, label, value, min = 0, max = 100) => ({key,label,value,min,max});
  const modes = [
    {id:"liveInk", label:"Live Ink", index:0, controls:[
      control("speed","Áramlási sebesség",37), control("swirl","Örvénylés",59),
      control("distortion","Torzítás",70), control("scale","Zajlépték",48),
      control("softness","Lágyság",62), control("detail","Részletesség",58)
    ]},
    {id:"inkWater", label:"Tinta a vízben", index:3, simulation:"curl", controls:[
      control("injection","Tintabeáramlás",68), control("curl","Örvénylés",64),
      control("dissipation","Eloszlás",31), control("speed","Áramlási sebesség",49),
      control("density","Pigmentsűrűség",75), control("quality","Szimuláció minősége",54,25)
    ]},
    {id:"stableFluid", label:"Folyadékszimuláció", index:3, simulation:"fluid", controls:[
      control("speed","Áramlási sebesség",48), control("curl","Örvényesség",61),
      control("injection","Tintabeáramlás",64), control("velocityDecay","Sebesség csillapítása",25),
      control("dissipation","Pigment eloszlása",26), control("quality","Szimuláció minősége",50,25)
    ]},
    {id:"smoke", label:"Füstörvény", index:1, controls:[
      control("density","Sűrűség",66), control("turbulence","Turbulencia",55),
      control("softness","Lágyság",70), control("speed","Áramlási sebesség",32),
      control("core","Mag intenzitása",76)
    ]},
    {id:"vortex", label:"Színörvény", index:2, controls:[
      control("centerX","Örvény középpontja · X",88,22,125), control("centerY","Örvény középpontja · Y",26,-25,100),
      control("twist","Csavarodás",63), control("speed","Áramlási sebesség",38),
      control("noise","Zaj",52), control("softness","Lágyság",65),
      control("strength","Áramlás erőssége",72)
    ]}
  ].map(spec => ({...spec, group:"fluid"}));

  const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  const common = `
float sat(float v) { return clamp(v, 0.0, 1.0); }
float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1,0)), f.x),
             mix(hash21(i + vec2(0,1)), hash21(i + 1.0), f.x), f.y);
}
float fbm(vec2 p, float detail) {
  mat2 turn = mat2(.8,.6,-.6,.8);
  float sum = .58 * noise2(p);
  p = turn * p * 2.08 + 4.7;
  sum += .27 * noise2(p);
  p = turn * p * 2.13 - 3.2;
  return sum + .15 * mix(.5, noise2(p), detail);
}
vec2 rotate(vec2 p, float angle) {
  float a = cos(angle);
  float b = sin(angle);
  return mat2(a, b, -b, a) * p;
}
`;

  const mask = `
float lobe(vec2 uv, vec2 center, vec2 radius, float angle) {
  vec2 p = rotate(uv - center, angle) / radius;
  return exp(-dot(p,p) * 1.65);
}
float spatialMask(vec2 uv, float aspect) {
  vec2 p = uv * vec2(aspect,1.0);
  float head = lobe(p,vec2(.94*aspect,.27),vec2(.50,.37),-.36);
  float curl = lobe(p,vec2(.72*aspect,.43),vec2(.36,.25),.57);
  float neck = lobe(p,vec2(.88*aspect,.55),vec2(.34,.32),-.56);
  float notch = lobe(p,vec2(.61*aspect,.57),vec2(.24,.16),.15);
  float silhouette = head + .83*curl + .72*neck - .26*notch;
  silhouette += (noise2(p * 6.3 + 18.0) - .5) * .15;
  float topRegion = smoothstep(.34,.63,uv.x) * (1.0-smoothstep(.57,.98,uv.y));
  return smoothstep(.13,.73,silhouette) * topRegion;
}
`;

  const display = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uTime;
uniform float uOpacity;
uniform bool uSpatialMask;
uniform bool uClipMask;
uniform int uMode;
uniform vec4 uDesign;
uniform vec4 uExtras;
uniform sampler2D uMaterial;
uniform sampler2D uPalette;
out vec4 color;
` + common + mask + `
vec3 palette(float value) {
  float width = float(textureSize(uPalette, 0).x);
  return texture(uPalette, vec2((.5 + sat(value) * (width - 1.0)) / width, .5)).rgb;
}
void main() {
  vec2 uv = vec2(gl_FragCoord.x, uSize.y-gl_FragCoord.y) / uSize;
  float aspect = uSize.x/uSize.y;
  float mask = uClipMask ? spatialMask(uv,aspect) : 1.0;
  if(mask < .001) { color = vec4(0); return; }
  float t = uTime;
  vec2 p = (uv - vec2(.80,.43)) * vec2(aspect,1.0);
  float material;
  float transport;
  float density = 1.0;
  if(uMode == 0) {
    float scale = mix(2.4,6.1,uDesign.z);
    vec2 q = rotate(p,-.45 + .22*sin(t*.4)) * scale;
    vec2 bend = vec2(fbm(q+vec2(t*.28,-t*.17),uExtras.x),
                     fbm(q+vec2(4.2-t*.20,12.1+t*.23),uExtras.x)) - .5;
    q += bend * mix(1.0,5.0,uDesign.y);
    q = rotate(q, uDesign.x * 2.2 * (fbm(q + 5.2,uExtras.x) - .5));
    float pigment = fbm(q + vec2(t*.15,-t*.10),uExtras.x);
    float ridge = sin(q.x*.64 - q.y*.91 + pigment*7.0);
    float pigmentEdge = mix(.16,.42,uDesign.w);
    material = smoothstep(.50-pigmentEdge,.50+pigmentEdge,pigment*.74+.26*(ridge*.5+.5));
    transport = .68;
    density = .61 + .39*smoothstep(.21,.76,pigment + ridge*.09);
  } else if(uMode == 1) {
    vec2 q = p*3.1 + vec2(-t*.16,t*.19);
    vec2 bend = vec2(fbm(q+t*.18,.55),fbm(q+vec2(5,-9)-t*.14,.55))-.5;
    q += bend*mix(.9,4.7,uDesign.y);
    float coarse = fbm(q,.67);
    float fine = fbm(q*1.63 + vec2(2.1,-3.8) + coarse,.58);
    float soft = mix(.08,.30,uDesign.z);
    float layers = smoothstep(.40-soft,.46+soft,coarse*.61+fine*.39);
    material = sat(layers*.74 + fine*.26);
    transport = .56;
    density = sat(mix(.28,.65,uDesign.x) + layers*mix(.30,.74,uDesign.w));
  } else if(uMode == 2) {
    vec2 q = (uv - uExtras.xy)*vec2(aspect,1.0);
    float r = length(q);
    float wobble = (fbm(q*4.4+vec2(t*.16,-t*.21),.55)-.5)*uDesign.y;
    q = rotate(q,uDesign.x*4.7*exp(-r*1.8) + wobble*2.7 + .25*sin(t*.71));
    q += vec2(wobble, -wobble)*.26;
    float band = sin(q.y*13.0 + q.x*5.0 + fbm(q*5.0-t*.17,.65)*5.5 - t*.92);
    float soft = mix(.12,.38,uDesign.z);
    material = smoothstep(.5-soft,.5+soft,band*.28 + .54 + wobble*.38);
    transport = .72;
    density = mix(.48,.97,uDesign.w)*mix(.77,1.0,fbm(q*3.4,.51));
  } else {
    vec4 pigment = texture(uMaterial, vec2(uv.x,1.0-uv.y));
    float amount = pigment.y;
    material = sat(pigment.x / max(.002,amount));
    transport = .72 * smoothstep(.025,.40,amount);
    density = mix(.16,1.0,smoothstep(.02,.74,amount * uDesign.x));
  }
  // Carry the entire palette across the visible paint field, then move its
  // interior coordinates with the material. The two edges retain A and B.
  vec2 paintUv = uSpatialMask ? (uv - vec2(.58,.07)) / vec2(.39,.66) : uv;
  float source = sat(dot(paintUv,vec2(.76,.24)));
  float envelope = 4.0 * source * (1.0 - source);
  float coordinate = source + (material - .5) * transport * envelope;
  color = vec4(palette(coordinate), mask * density * uOpacity);
}`;

  const simulation = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform sampler2D uInput;
uniform sampler2D uFlow;
uniform sampler2D uDiv;
uniform int uPass;
uniform float uTime;
uniform float uDt;
uniform vec4 uMotion;
uniform vec2 uInk;
out vec4 cell;
` + common + `
vec2 velocity(vec2 uv) { return texture(uFlow,uv).xy; }
float curlAt(vec2 uv, vec2 h) {
  return .5 * (velocity(uv + vec2(h.x,0)).y - velocity(uv - vec2(h.x,0)).y
             - velocity(uv + vec2(0,h.y)).x + velocity(uv - vec2(0,h.y)).x);
}
float stream(vec2 p) {
  return fbm(p*3.5 + vec2(uTime*.13,-uTime*.11),.40)
      + .42*noise2(p*7.4 + vec2(8.7-uTime*.26,uTime*.19));
}
vec2 analyticFlow(vec2 uv) {
  vec2 p = uv * vec2(uSize.x/uSize.y,1);
  float e = .019;
  vec2 curl = vec2(stream(p+vec2(0,e))-stream(p-vec2(0,e)),
                  stream(p-vec2(e,0))-stream(p+vec2(e,0))) / (2.0*e);
  return vec2(curl.x*uSize.y/uSize.x,curl.y) * (.026 + .07*uMotion.y) + vec2(-.063,.017);
}
vec2 emitters(vec2 uv) {
  vec2 total = vec2(0);
  for (int i=0; i<3; i++) {
    float j = float(i);
    float phase = uTime*(.59+j*.16)+j*2.1;
    vec2 center = vec2(.73 + .20*cos(phase),.61 + .26*sin(phase*.89+j));
    vec2 q = (uv-center)*vec2(uSize.x/uSize.y,1.0);
    float feed = exp(-dot(q,q)/(.011+.012*j)) * (.68+.32*sin(phase*.73+1.6));
    float pigment = sat(.5 + .37*sin(phase*.56+j*1.7) + .42*q.x - .28*q.y);
    total += vec2(pigment,1.0) * feed;
  }
  return total;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 h = 1.0/uSize;
  if(uPass == 0 || uPass == 5 || uPass == 6) {
    vec2 flow = uPass == 0 ? analyticFlow(uv) * uMotion.x : velocity(uv)*h;
    vec2 source = clamp(uv-uDt*flow,h*.5,1.0-h*.5);
    vec2 previous = uPass == 6 ? vec2(0) : texture(uInput,source).xy;
    if (uPass == 0) {
      vec2 nearby = texture(uInput,source+vec2(h.x,0)).xy + texture(uInput,source-vec2(h.x,0)).xy
                  + texture(uInput,source+vec2(0,h.y)).xy + texture(uInput,source-vec2(0,h.y)).xy;
      previous = mix(previous,nearby*.25,uInk.y*uDt*2.7);
    }
    vec2 injection = emitters(uv);
    float renewal = uPass == 6 ? 1.1 : uDt * mix(.65,3.8,uInk.x);
    vec2 ink = previous * exp(-uDt * mix(.22,1.18,uInk.y)) + injection * renewal;
    // Transport weighted coordinates plus density. RGB is applied in display.
    cell = vec4(ink / max(1.0,ink.y),0,1);
  } else if(uPass == 1) {
    vec2 v = velocity(uv);
    vec2 advected = texture(uFlow,clamp(uv-uDt*v*h,h*.5,1.0-h*.5)).xy;
    float z = curlAt(uv,h);
    vec2 n = vec2(abs(curlAt(uv+vec2(h.x,0),h))-abs(curlAt(uv-vec2(h.x,0),h)),
                  abs(curlAt(uv+vec2(0,h.y),h))-abs(curlAt(uv-vec2(0,h.y),h)));
    n /= max(length(n),.001);
    vec2 force = analyticFlow(uv) * uSize * uMotion.x * 2.3;
    force += vec2(n.y,-n.x) * z * uMotion.y * 3.1;
    v = advected * exp(-uDt * mix(.36,1.9,uMotion.z)) + force*uDt;
    vec2 wall = smoothstep(vec2(0), h*3.0, uv) * (1.0-smoothstep(1.0-h*3.0,vec2(1.0),uv));
    cell = vec4(clamp(v * wall,-70.0,70.0),0,1);
  } else if(uPass == 2) {
    vec2 l = velocity(uv-vec2(h.x,0));
    vec2 r = velocity(uv+vec2(h.x,0));
    vec2 b = velocity(uv-vec2(0,h.y));
    vec2 t = velocity(uv+vec2(0,h.y));
    cell = vec4(.5*(r.x-l.x+t.y-b.y),0,0,1);
  } else {
    float l = texture(uInput,uv-vec2(h.x,0)).r;
    float r = texture(uInput,uv+vec2(h.x,0)).r;
    float b = texture(uInput,uv-vec2(0,h.y)).r;
    float t = texture(uInput,uv+vec2(0,h.y)).r;
    if(uPass == 3) {
      cell = vec4(.25*(l+r+b+t-texture(uDiv,uv).r),0,0,1);
    } else {
      cell = vec4(velocity(uv)-.5*vec2(r-l,t-b),0,1);
    }
  }
}`;

  const paletteResolution = 512;

  function makeProgram(gl, fragment) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    return program;
  }

  function createRenderer(canvas) {
    const gl = canvas.getContext("webgl2",{alpha:true,antialias:false,premultipliedAlpha:false});
    if (!gl) throw new Error("A folyadékeffektekhez WebGL 2 szükséges.");
    const program = makeProgram(gl,display);
    const compile = gl.getExtension("KHR_parallel_shader_compile");
    const floatBuffers = gl.getExtension("EXT_color_buffer_float");
    const vao = gl.createVertexArray();
    let displayUniforms, evolve, evolveUniforms, grid, appliedPalette;
    let simulationTime = 0;
    const names = (handle, names) => Object.fromEntries(names.map(name => [name,gl.getUniformLocation(handle,"u"+name)]));
    function ready(handle) {
      if (compile && !gl.getProgramParameter(handle,compile.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(handle,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(handle));
      return true;
    }
    const blank = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,blank);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    const bind = (texture, unit) => {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,texture);
    };
    const paletteTexture = gl.createTexture();
    bind(paletteTexture,1);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,paletteResolution,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    const palettePixels = new Uint8Array(paletteResolution * 4);

    function uploadPalette(sample) {
      for (let i=0; i<paletteResolution; i++) {
        const color = parseInt(sample.colorAt(i/(paletteResolution-1)).slice(1),16);
        palettePixels[i*4] = color >> 16;
        palettePixels[i*4+1] = color >> 8;
        palettePixels[i*4+2] = color;
        palettePixels[i*4+3] = 255;
      }
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,paletteResolution,1,gl.RGBA,gl.UNSIGNED_BYTE,palettePixels);
    }

    function dropGrid() {
      if (!grid) return;
      for (const target of grid.targets) {
        gl.deleteTexture(target.texture);
        gl.deleteFramebuffer(target.fbo);
      }
      grid = null;
    }

    function allocateGrid(kind, width, height) {
      dropGrid();
      grid = {kind,width,height,targets:[], seeded:false};
      const target = float => {
        const texture = gl.createTexture();
        bind(texture,0);
        gl.texImage2D(gl.TEXTURE_2D,0,float ? gl.RGBA16F : gl.RGBA8,width,height,0,gl.RGBA,
          float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,null);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        const fbo = gl.createFramebuffer();
        grid.targets.push({texture,fbo});
        gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error("A grafikus meghajtó nem támogatja a szimulációs textúrát.");
        }
        return {texture,fbo};
      };
      const pair = float => ({read:target(float), write:target(float)});
      grid.dye = pair(false);
      if (kind === "fluid") {
        grid.velocity = pair(true);
        grid.pressure = pair(true);
        grid.divergence = target(true);
      }
    }

    function stepGrid(mode, values, dt, aspect) {
      if (!evolve) evolve = makeProgram(gl,simulation);
      if (!evolveUniforms) {
        if (!ready(evolve)) return null;
        evolveUniforms = names(evolve,["Size","Input","Flow","Div","Pass","Time","Dt","Motion","Ink"]);
      }
      const kind = mode.simulation;
      const width = Math.round((72 + values.quality * .94) / 8) * 8;
      const height = Math.round((width / Math.max(1,aspect)) / 8) * 8;
      if (!grid || grid.kind !== kind || grid.width !== width || grid.height !== height) {
        allocateGrid(kind,width,height);
        simulationTime = 0;
      }
      const u = evolveUniforms;
      const {dye,velocity,pressure,divergence} = grid;
      const pass = (id,target,input,flow,div) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);
        bind(input?.texture ?? blank,0);
        bind(flow?.texture ?? blank,1);
        bind(div?.texture ?? blank,2);
        gl.uniform1i(u.Pass,id);
        gl.drawArrays(gl.TRIANGLES,0,3);
      };
      const swap = pair => { [pair.read,pair.write] = [pair.write,pair.read]; };
      gl.useProgram(evolve);
      gl.viewport(0,0,width,height);
      gl.uniform2f(u.Size,width,height);
      gl.uniform1i(u.Input,0);
      gl.uniform1i(u.Flow,1);
      gl.uniform1i(u.Div,2);
      simulationTime += dt * (kind === "curl" ? values.speed / 50 : 1);
      gl.uniform1f(u.Time,simulationTime);
      gl.uniform1f(u.Dt,dt);
      gl.uniform4f(u.Motion,values.speed/60,values.curl/100,(values.velocityDecay ?? 0)/100,0);
      gl.uniform2f(u.Ink,values.injection/100,values.dissipation/100);
      if (!grid.seeded) {
        pass(6,dye.write);
        swap(dye);
        grid.seeded = true;
      }
      if (dt > 0) {
        if (kind === "curl") {
          pass(0,dye.write,dye.read);
        } else {
          pass(1,velocity.write,null,velocity.read);
          swap(velocity);
          pass(2,divergence,null,velocity.read);
          const iterations = Math.round(7 + values.quality * .11);
          for (let i=0; i<iterations; i++) {
            pass(3,pressure.write,pressure.read,null,divergence);
            swap(pressure);
          }
          pass(4,velocity.write,pressure.read,velocity.read);
          swap(velocity);
          pass(5,dye.write,dye.read,velocity.read);
        }
        swap(dye);
      }
      return dye.read.texture;
    }

    function draw({mode, values, sample, time, dt, opacity = 100, spatialMask = true, target}) {
      if (gl.isContextLost()) return false;
      if (!displayUniforms) {
        if (!ready(program)) return null;
        displayUniforms = names(program,["Size","Time","Opacity","SpatialMask","ClipMask","Mode","Design","Extras","Material","Palette"]);
      }
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return false;
      if (mode.simulation === "fluid" && !floatBuffers) return false;
      gl.bindVertexArray(vao);
      let texture = blank;
      if (mode.simulation) {
        texture = stepGrid(mode,values,dt,width/height);
        if (!texture) return null;
      } else {
        dropGrid();
      }
      const ratio = Math.min(1.35, window.devicePixelRatio || 1, Math.sqrt(140000/(width*height)));
      const w = target?.width ?? Math.round(width*ratio), h = target?.height ?? Math.round(height*ratio);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.bindFramebuffer(gl.FRAMEBUFFER,target?.framebuffer ?? null);
      gl.useProgram(program);
      gl.viewport(0,0,w,h);
      bind(texture,0);
      bind(paletteTexture,1);
      const u = displayUniforms;
      gl.uniform2f(u.Size,w,h);
      gl.uniform1f(u.Time,time);
      gl.uniform1f(u.Opacity,opacity/100);
      gl.uniform1i(u.SpatialMask,Number(spatialMask));
      gl.uniform1i(u.ClipMask,Number(spatialMask && !target));
      gl.uniform1i(u.Mode,mode.index);
      gl.uniform1i(u.Material,0);
      gl.uniform1i(u.Palette,1);
      if (mode.id === "liveInk") {
        gl.uniform4f(u.Design,values.swirl/100,values.distortion/100,values.scale/100,values.softness/100);
        gl.uniform4f(u.Extras,values.detail/100,0,0,0);
      } else if (mode.id === "smoke") {
        gl.uniform4f(u.Design,values.density/100,values.turbulence/100,values.softness/100,values.core/100);
      } else if (mode.id === "vortex") {
        gl.uniform4f(u.Design,values.twist/100,values.noise/100,values.softness/100,values.strength/100);
        gl.uniform4f(u.Extras,values.centerX/100,values.centerY/100,0,0);
      } else {
        gl.uniform4f(u.Design,1 + (values.density ?? 69)/85,0,0,0);
      }
      if (appliedPalette !== sample) {
        uploadPalette(sample);
        appliedPalette = sample;
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
      return true;
    }
    return {draw,releaseSimulation:dropGrid,hasFloatBuffers:!!floatBuffers};
  }

  function applySpatialMask(source) {
    // Keep the new and retained effects inside the same fixed silhouette.
    // Isolate names from the existing Flutter shader's noise functions.
    const maskSource = (common+mask).replace(
      /\b(hash21|noise2|fbm|sat|rotate|lobe|spatialMask)\b/g, name => "headerCorner_" + name
    );
    return source.replace("void main() {",maskSource + "\nvoid main() {")
      .replace("fragColor = vec4(composed, saturate(uOpacity));",
        "fragColor = vec4(composed, saturate(uOpacity) * headerCorner_spatialMask(uv,uSize.x/uSize.y));");
  }

  window.fluviFluidEffects = {modes,createRenderer,applySpatialMask,maskSource:common+mask};
})();
