(() => {
  "use strict";
  const {clamp} = window.fluviHeaderModel;
  const limit = 4;
  const impulseMs = 1800;
  const types = [
    {id:"wave", label:"Hullám"},
    {id:"vortex", label:"Örvény"},
    {id:"ink", label:"Tintasodrás"},
    {id:"shear", label:"Nyírás"}
  ];
  const defaults = index => ({type:types[index % types.length].id, motion:"continuous", strength:45, speed:50});

  function normalize(layers) {
    if (!Array.isArray(layers)) return [];
    return layers.slice(0,limit).map((layer,index) => {
      const base = defaults(index);
      return {
        type:types.some(type => type.id === layer?.type) ? layer.type : base.type,
        motion:layer?.motion === "momentary" ? "momentary" : "continuous",
        strength:Number.isFinite(layer?.strength) ? clamp(layer.strength,0,100) : base.strength,
        speed:Number.isFinite(layer?.speed) ? clamp(layer.speed,0,100) : base.speed
      };
    });
  }

  const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  const fragment = `#version 300 es
precision highp float;
uniform sampler2D uPrevious;
uniform vec2 uSize;
uniform int uLayer;
uniform float uTime;
uniform float uStrength;
uniform bool uMask;
uniform bool uSqueeze;
out vec4 color;
` + window.fluviFluidEffects.maskSource + `
vec4 readField(vec2 uv) { return texture(uPrevious, vec2(uv.x,1.0-uv.y)); }
void main() {
  vec2 uv = vec2(gl_FragCoord.x,uSize.y-gl_FragCoord.y)/uSize;
  if (uLayer < 0) {
    vec2 sampleUv = uv;
    if (uSqueeze) sampleUv.x = sat((uv.x-.58)/.42);
    color = readField(sampleUv);
    if (uMask) color.a *= spatialMask(uv,uSize.x/uSize.y);
    return;
  }
  float t = uTime;
  vec2 delta;
  if (uLayer == 0) {
    delta = vec2(sin(uv.y*15.0+uv.x*3.0-t*2.7)*.10,
                 sin(uv.x*13.0+uv.y*2.0+t*1.9)*.082);
  } else if (uLayer == 1) {
    vec2 axes = vec2(uSize.x/uSize.y,1.0);
    vec2 q = (uv-vec2(.55+.16*sin(t),.45+.13*cos(t*.7)))*axes;
    delta = (rotate(q,1.65*sin(t*1.4+.9)*exp(-dot(q,q)*4.0))-q)/axes;
  } else if (uLayer == 2) {
    vec2 q = uv*vec2(4.0,3.8);
    delta = (vec2(fbm(q+vec2(.3*t,5.0),.55),fbm(q+vec2(9.0,-.4*t),.55))-.5)*.37;
  } else {
    float fold = sin((uv.x+uv.y*.63)*14.0-t*2.4);
    delta = vec2(.15*(uv.y-.5)+.055*fold,-.095*fold);
  }
  vec2 fade = smoothstep(vec2(0),vec2(.08),uv)*(1.0-smoothstep(vec2(.92),vec2(1),uv));
  float relief = mix(.76,1.24,dot(readField(uv).rgb,vec3(.2126,.7152,.0722)));
  color = readField(uv + delta * uStrength * relief * fade.x * fade.y);
}`;

  function create(canvas) {
    const gl = canvas.getContext("webgl2",{alpha:true,antialias:false,premultipliedAlpha:false});
    if (!gl) throw new Error("A torzítórétegekhez WebGL 2 szükséges.");
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    const vao = gl.createVertexArray();
    let uniforms, buffers = [];

    function target(width, height) {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteFramebuffer(framebuffer);
        gl.deleteTexture(texture);
        throw new Error("A grafikus meghajtó nem támogatja a torzítórétegek textúráját.");
      }
      return {width,height,texture,framebuffer};
    }

    function begin() {
      if (!uniforms) {
        if (parallel && !gl.getProgramParameter(program,parallel.COMPLETION_STATUS_KHR)) return null;
        if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
        uniforms = Object.fromEntries(["Previous","Size","Layer","Time","Strength","Mask","Squeeze"]
          .map(name => [name,gl.getUniformLocation(program,`u${name}`)]));
      }
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const ratio = Math.min(1.35,window.devicePixelRatio || 1,Math.sqrt(140000/(w*h)));
      const width = Math.max(1,Math.round(w*ratio)), height = Math.max(1,Math.round(h*ratio));
      if (buffers[0]?.width !== width || buffers[0]?.height !== height) {
        for (const buffer of buffers) {
          gl.deleteTexture(buffer.texture);
          gl.deleteFramebuffer(buffer.framebuffer);
        }
        buffers = [];
        buffers.push(target(width,height));
        buffers.push(target(width,height));
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      }
      return buffers[0];
    }

    function present(layers, spatialMask, squeeze) {
      const u = uniforms;
      const {width,height} = buffers[0];
      let source = 0;
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.viewport(0,0,width,height);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(u.Previous,0);
      gl.uniform2f(u.Size,width,height);
      const pass = (layer, time, strength, framebuffer) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
        gl.bindTexture(gl.TEXTURE_2D,buffers[source].texture);
        gl.uniform1i(u.Layer,layer);
        gl.uniform1f(u.Time,time);
        gl.uniform1f(u.Strength,strength);
        gl.drawArrays(gl.TRIANGLES,0,3);
      };
      for (const {type,time,strength} of layers) {
        const destination = 1-source;
        pass(types.findIndex(item => item.id === type),time,strength,buffers[destination].framebuffer);
        source = destination;
      }
      gl.uniform1i(u.Mask,Number(spatialMask));
      gl.uniform1i(u.Squeeze,Number(squeeze));
      pass(-1,0,0,null);
    }

    return {begin,present};
  }

  window.fluviBudgetLayers = {types,limit,impulseMs,defaults,normalize,create};
})();
