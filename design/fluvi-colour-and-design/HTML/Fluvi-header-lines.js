// Fluvi: the SVG and Flutter painter consume exactly the same resolved scene.
// Each path is one move followed by cubic Béziers. No SVG filters or SMIL.
(() => {
  "use strict";
  const {perceptualMix, shiftTone} = window.fluviHeaderModel;
  const presets = [
    {id:"arc", name:"Fényív", palette:"color_13", position:42, width:64, opacity:59,
      effect:"freeFlow", colors:["#FFFFFF","#4079F9"], period:14, amount:85, ink:87},
    {id:"silk", name:"Selyem", palette:"color_15", position:86, width:40, opacity:100,
      effect:"braidedCurrent", colors:["#86EDFF","#EBBAFF"], period:17, amount:84, ink:91, light:true},
    {id:"portal", name:"Portál", palette:"cool", position:88, width:38, opacity:100,
      effect:"gravitationalFabric", inner:"livingArchipelago", colors:["#98FFF7","#BD99FF"], period:18, amount:90, ink:94, light:true},
    {id:"wave", name:"Hullámtér", palette:"heat-b3mMy3Twenty", position:57, width:50, opacity:78,
      effect:"dualTide", colors:["#FFF7C6","#AA226C"], period:12, amount:82, ink:90},
    {id:"orb", name:"Gömbhéj", palette:"heat-fluviStretched", position:79, width:42, opacity:100,
      effect:"breathingMetric", inner:"formingClouds", colors:["#FFE0FA","#74FAFF"], period:16, amount:75, ink:90, light:true},
    {id:"fold", name:"Legyező", palette:"heat-meadowGreenTwenty", position:49, width:62, opacity:85,
      effect:"elasticSpace", colors:["#F8FFE5","#087870"], period:20, amount:80, ink:88},
    {id:"profile", name:"Színprofil", palette:"mind-current", position:82, width:34, opacity:100,
      effect:"freeFlow", colors:["#D3F587","#04A977"], period:18, amount:65, ink:100, ribbon:true},
    {id:"crossing", name:"Ellenáram", palette:"heat-dynamicRed", position:49, width:67, opacity:100,
      effect:"elasticSpace", colors:["#FFD4A0","#EC586D"], period:16, amount:73, ink:98, ribbon:true},
    {id:"layers", name:"Réteghullám", palette:"cool", position:66, width:59, opacity:100,
      effect:"braidedCurrent", colors:["#95E6FF","#455DDA"], period:22, amount:72, ink:97, ribbon:true}
  ];
  const round = x => Math.round(x * 100) / 100;
  const mix = (a,b,t) => a.map((n,i) => n + (b[i] - n) * t);
  const tau = 2 * Math.PI;
  const designs = {
    arc({line, band, bundle}) {
      // Fading, almost vertical crests, leaving the number on the left clear.
      const a = [196,187, 333,151, 287,-29, 503,19];
      const b = [208,191, 353,159, 298,-20, 504,27];
      const c = [235,189, 372,146, 309,2, 505,41];
      const d = [249,191, 378,137, 324,0, 504,43];
      const e = [270,199, 404,145, 369,24, 510,63];
      band(a,c,"tint",.49);
      band(a,b,"wash",.29);
      band(c,d,"shine",.72);
      band(d,e,"tint",.38);
      line(a,"shine",.79,1.15);
      line(b,"wash",.36,.74);
      line(c,"shine",.48,5);
      line(c,"shine",.98,1.55);
      line(d,"wash",.47,.85);
      line(e,"shine",.42,.9);
      bundle(3,mix(d,e,.8),e,"tint",.23,.56);
    },
    silk({line, band, bundle}) {
      const a = [-36,9, 97,50, 106,208, 273,139, 357,104, 363,31, 520,23];
      const b = [-36,78, 101,35, 155,201, 279,142, 363,102, 386,47, 520,34];
      const c = [-40,138, 91,53, 164,172, 283,145, 381,123, 364,49, 520,31];
      const d = [-40,128, 99,88, 177,137, 298,151, 412,164, 404,66, 520,43];
      const e = [-36,34, 96,190, 169,175, 249,142, 358,97, 429,142, 520,75];
      band(a,b,"tint",.54);
      band(b,c,"wash",.45);
      band(c,d,"shine",.62);
      band(d,e,"tint",.6,1);
      band(e,[-36,176, 95,160, 174,176, 270,178, 373,181, 425,141, 520,142],"wash",.35,1);
      bundle(10,a,mix(a,e,.48),"shine",.41,.63);
      line(b,"shine",.76,.94);
      line(c,"wash",.76,1.3);
      line(d,"shine",.55,.8);
      line(e,"shine",.7,1.15,1);
    },
    portal({line, band, bundle}) {
      const rim = [0,-72, 76,-72, 138,-40, 138,0, 138,40, 76,72, 0,72,
        -76,72, -138,40, -138,0, -138,-40, -76,-72, 0,-72];
      const ring = (size, skew) => rim.map((v,i) =>
        i % 2 ? 80 + (v - .32 * rim[i-1]) * size : 392 + v * size + rim[i+1] * skew);
      const a = ring(.85,-.56), b = ring(.73,-.69), c = ring(.57,-.61);
      band(ring(.95,-.31),a,"tint",.25);
      band(a,b,"wash",.27);
      band(b,c,"shine",.2);
      bundle(8,ring(1.13,-.25),a,"tint",.58,.89);
      bundle(4,a,b,"wash",.54,.9);
      line(b,"shine",.16,11);
      line(b,"shine",.36,4.2);
      line(b,"shine",1,1.45);
      line(mix(b,c,.25),"wash",.71,.9);
      line(c,"tint",.82,1.2);
    },
    wave({line, band, bundle}) {
      const a = [-30,146, 90,66, 173,203, 281,100, 363,22, 400,171, 520,81];
      const b = [-30,107, 104,166, 160,66, 268,115, 377,165, 387,16, 520,70];
      const c = [-30,162, 85,104, 188,132, 285,110, 388,87, 407,165, 520,91];
      band(b,c,"tint",.29);
      band(a,c,"shine",.18);
      bundle(15,a,b,"shine",.75,.85,1.8);
      bundle(6,b,c,"tint",.51,.7,1.8);
      line(b,"shine",.72,1.1,1.8);
      line(c,"wash",.62,1.55,1.8);
    },
    orb({line, band, bundle}) {
      // Cubic loops with tilted meridians. The rim and its glints deform together.
      const loop = (rx,ry,angle,dx=0,dy=0) => {
        const k = .552285;
        const points = [1,0, 1,k, k,1, 0,1, -k,1, -1,k, -1,0, -1,-k, -k,-1, 0,-1, k,-1, 1,-k, 1,0];
        const out = [];
        for (let i=0; i<points.length; i+=2) {
          const x = points[i] * rx, y = points[i+1] * ry;
          out.push(368+dx+x*Math.cos(angle)-y*Math.sin(angle),80+dy+x*Math.sin(angle)+y*Math.cos(angle));
        }
        return out;
      };
      const rim = loop(69,69,0), inner = loop(62,67,.03,-5);
      band(rim,inner,"shine",.42);
      band(inner,loop(45,63,0,-12),"wash",.19);
      line(rim,"wash",.15,15);
      line(rim,"shine",.28,5);
      line(rim,"shine",.92,1.25);
      line(loop(73,73,0),"tint",.46,.75);
      line(inner,"tint",.7,.88);
      bundle(6,loop(69,22,-.62),loop(65,49,-.86),"shine",.54,.8,1.5);
      band(loop(67,35,-.65),loop(66,43,-.69),"wash",.3,.7);
      line(loop(95,29,-.45),"tint",.89,1.18,1.5);
      line(loop(99,24,-.46),"shine",.6,.7,1.65);
      line(loop(60,33,.88),"shine",.65,.85,1.1);
    },
    fold({line, band, bundle}) {
      const a = [93,202, 169,96, 269,166, 308,58, 337,-22, 419,-29, 517,46];
      const b = [146,207, 240,56, 281,181, 380,86, 451,18, 409,-38, 517,-54];
      const c = [165,204, 238,33, 402,216, 520,21];
      const d = [178,217, 276,61, 366,241, 531,37];
      band(a,b,"tint",.35);
      band(c,d,"wash",.46,1.7);
      bundle(12,a,b,"shine",.74,.81,1.45);
      bundle(5,c,d,"tint",.57,.82,1.7);
      line(a,"wash",.83,1.6);
      line(c,"shine",.9,1.45,1.7);
    },
    profile({line, surface, band, guide}) {
      // The visible part of Fluvi-szinprofil-v2.html is 384 × 197. Rescale
      // its curves into the shared animation viewBox, keeping the fills cubic.
      const source = points => points.map((value, i) => value * (i % 2 ? 160 / 197 : 480 / 384));
      surface(source([-25,225, 96,119, 177,268, 243,97, 289,-22, 383,5, 400,55,
        400,138, 400,221, 400,304, 260,304, 117,304, -25,304]),"ribbonReverse",.78);
      const upper = [-12,219, 85,94, 189,263, 249,84, 295,-41, 405,44, 395,75];
      const lower = [-12,219, 86,136, 244,269, 278,144, 306,34, 351,-8, 395,75];
      surface(source([...upper,351,-8, 306,34, 278,144, 244,269, 86,136, -12,219]),"ribbonFold",.88);
      guide(source(mix(upper,lower,.5)));
      surface(source([-5,203, 90,143, 185,260, 271,140, 342,41, 356,237, 417,29,
        417,112, 417,196, 417,280, 276,280, 135,280, -5,280]),"ribbonBase",.76,.2);
      surface(source([219,-9, 197,115, 301,38, 344,7, 375,-15, 398,1, 418,29,
        418,4, 418,-21, 418,-46, 352,-46, 285,-46, 219,-46]),"ribbonFold",.61,.3);
      const crest = source([123,245, 304,180, 311,39, 395,87]);
      band(crest,source([123,245, 281,180, 312,21, 395,87]),"ribbonLight",.45,.12);
      const edge = source([0,206, 110,148, 196,269, 276,134, 330,51, 358,227, 397,72]);
      line(edge,"ribbonLight",.62,1.45,.2);
    },
    crossing({line, band, guide}) {
      const a = [-36,140, 81,54, 199,191, 278,91, 360,-13, 420,12, 519,65];
      const b = [-36,164, 83,79, 206,213, 302,127, 391,47, 430,-12, 519,27];
      const c = [-35,102, 91,193, 225,52, 311,91, 396,130, 446,156, 520,89];
      const d = [-35,143, 102,232, 224,82, 316,111, 409,140, 464,194, 520,126];
      guide(mix(a,b,.5));
      band(c,d,"ribbonReverse",.78,1.15);
      band(a,b,"ribbonFold",.92);
      band(mix(a,b,.72),b,"ribbonBase",.57);
      band(c,mix(c,d,.29),"ribbonFold",.36,1.15);
      line(a,"ribbonLight",.71,1.7);
      line(b,"ribbonLight",.47,1.1);
      line(c,"ribbonLight",.59,1.3,1.15);
    },
    layers({line, band, guide}) {
      const a = [-31,154, 95,91, 211,189, 295,127, 371,71, 394,16, 512,53];
      const b = [-31,177, 108,99, 218,198, 301,144, 394,84, 429,26, 512,87];
      const c = [-31,188, 117,112, 218,226, 318,163, 417,101, 448,59, 512,108];
      const d = [-31,206, 120,155, 236,238, 325,182, 422,118, 451,99, 512,136];
      guide(mix(a,c,.5));
      band(a,b,"ribbonFold",.91);
      band(b,c,"ribbonReverse",.84);
      band(c,d,"ribbonBase",.76);
      band(a,mix(a,b,.3),"ribbonLight",.26);
      line(a,"ribbonLight",.78,1.55);
      line(mix(b,c,.4),"ribbonLight",.43,1.15);
      line(c,"ribbonLight",.58,1.2);
    }
  };

  function settings(preset) {
    return {shape:preset.id, colors:[...preset.colors], mode:preset.ribbon ? "relative" : "custom",
      contrast:68, amount:preset.amount, period:preset.period, opacity:preset.ink, weight:100, fill:100, mirror:false};
  }

  function scene(options, samples) {
    const {shape, mode, colors, opacity, amount, weight, fill, period, mirror} = options;
    const [a, middle, b] = samples;
    const contrast = (options.contrast ?? 68) / 100;
    const [light, tint] = mode === "relative"
      ? [shiftTone(perceptualMix(a, middle, .20), .14 * contrast),
         shiftTone(perceptualMix(b, middle, .20), -.17 * contrast)]
      : mode === "palette" ? [b,a]
      : mode === "white" ? ["#FFFFFF","#FFFFFF"] : mode === "dark" ? ["#101E48","#1E2355"] : colors;
    const axis = {
      arc:[235,148,493,38], silk:[-25,115,501,82], portal:[287,14,452,150],
      wave:[-34,66,503,94], orb:[310,21,422,146], fold:[197,149,482,14],
      profile:[-12,112,488,29], crossing:[-18,102,507,49], layers:[-14,142,475,65]
    }[shape];
    const gradients = {};
    const paths = [];
    const result = {shape, size:[480,160], period, gradients, paths};
    if (!axis) return result;
    const xCoord = x => mirror ? 480 - x : x;
    const [x0,y0,x1,y1] = axis;
    const stops = shape === "arc" ? [0,.28,.56,.81,1] : [0,.23,.55,.79,1];
    const edge = shape === "arc" ? 0 : .37;
    const gradient = (name,colors,alphas,coordinates=[x0,y0,x1,y1]) => {
      const [xStart,yStart,xEnd,yEnd] = coordinates;
      gradients[name] = {axis:[xCoord(xStart),yStart,xCoord(xEnd),yEnd], stops, colors, alphas};
    };
    gradient("shine",[light,light,light,light,light],[edge,.71,.98,.71,.22]);
    gradient("tint",[tint,tint,tint,tint,tint],[edge,.65,.46,.99,.33]);
    gradient("wash",[tint,tint,light,light,tint],[edge,.92,.63,.94,.46]);
    if (presets.some(preset => preset.id === shape && preset.ribbon)) {
      const mid = mode === "relative" ? middle : perceptualMix(tint, light, .5);
      const base = mode === "relative" ? [a,middle,b] : [light,mid,tint];
      gradient("ribbonBase",[base[0],base[0],base[1],base[2],tint],[.82,.81,.90,.96,1],[0,30,480,152]);
      gradient("ribbonReverse",[tint,base[2],mid,light,light],[.50,.62,.80,.97,1],[0,36,480,95]);
      gradient("ribbonFold",[tint,mid,light,light,mid],[.42,.66,.90,.97,.94],[163,169,437,12]);
      gradient("ribbonLight",[light,light,light,light,light],[0,.25,.78,.9,.42]);
    }

    // Sample a continuous displacement field at the control points. The resulting
    // sine/cosine coefficients travel with the preset, including custom edits.
    const point = (x,y,lag) => {
      const compact = shape === "orb" || shape === "portal";
      const size = amount / 100 * (compact ? .49 : 1);
      const phase = x * .014 + y * .012 + lag;
      const turn = y * .019 - x * .012 + lag * .68;
      const dx = (mirror ? -1 : 1) * size * (shape === "arc" ? 23 : 15);
      const dy = size * (compact ? 12 : 16);
      return [xCoord(x),y,dx*Math.cos(phase),dy*Math.sin(turn),dx*Math.sin(phase),dy*Math.cos(turn)].map(round);
    };
    function motionPoints(coords, lag) {
      const points = [];
      for (let i=0; i<coords.length; i+=2) points.push(point(coords[i],coords[i+1],lag));
      return points;
    }
    const guide = coords => { result.guide = motionPoints(coords,0); };
    function path(coords,ink,alpha,width,lag) {
      const a = round(alpha * opacity / 100 * (width ? 1 : fill / 100));
      if (a > 0) paths.push({points:motionPoints(coords,lag),ink,opacity:Math.min(1,a),width:round(width * weight / 100)});
    }
    const line = (coords,ink,alpha,width,lag=0) => path(coords,ink,alpha,width,lag);
    const surface = (coords,ink,alpha,lag=0) => path(coords,ink,alpha,0,lag);
    function band(a,b,ink,alpha,lag=0) {
      // A straight cubic joins the two edges, then follows B in reverse.
      const reversed = [];
      for (let i=b.length-2; i>=0; i-=2) reversed.push(b[i],b[i+1]);
      path([...a,...a.slice(-2),...reversed.slice(0,2),...reversed],ink,alpha,0,lag);
    }
    function bundle(n,a,b,ink,alpha,width,lag=0) {
      for (let i=0; i<n; i++) {
        const f = i / (n - 1);
        line(mix(a,b,f),ink,alpha*(.55+.45*Math.cos(Math.PI*f)**2),width,lag*f);
      }
    }
    designs[shape]({line,surface,band,bundle,guide});
    return result;
  }

  function pathData(path, phase) {
    const sin = Math.sin(tau * phase), cos = Math.cos(tau * phase);
    let d = "";
    for (let i=0; i<path.points.length; i++) {
      const [x,y,sx,sy,cx,cy] = path.points[i];
      d += (i===0 ? "M" : i%3===1 ? "C" : " ") + round(x+sin*sx+cos*cx) + " " + round(y+sin*sy+cos*cy);
    }
    return path.width ? d : d+"Z";
  }

  function guideSegments(scene, phase) {
    const guide = scene.guide ?? scene.paths.find(path => path.width > 0)?.points ?? scene.paths[0]?.points;
    if (!guide) return [];
    const s = Math.sin(tau * phase);
    const c = Math.cos(tau * phase);
    const points = guide.map(([x,y,sx,sy,cx,cy]) => [
      (x + s*sx + c*cx) / scene.size[0], (y + s*sy + c*cy) / scene.size[1]
    ]);
    const curves = (points.length - 1) / 3;
    const subdivisions = Math.max(1, Math.floor(24 / curves));
    const segments = [];
    let previous = points[0];
    for (let i = 0; i < curves; i++) {
      const [a,b,c,d] = points.slice(3*i,3*i+4);
      for (let j = 1; j <= subdivisions; j++) {
        const t = j / subdivisions;
        const u = 1 - t;
        const point = [0,1].map(axis =>
          u*u*u*a[axis] + 3*u*u*t*b[axis] + 3*u*t*t*c[axis] + t*t*t*d[axis]);
        segments.push([...previous,...point]);
        previous = point;
      }
    }
    return segments;
  }

  // Rasterize the same ordered cubic paths and gradient stops as the SVG.
  // The texture is premultiplied on upload to keep soft edges from darkening.
  function createRasterizer() {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    let lastScene, lastPhase, lastFrame;
    return (scene, phase, width, height) => {
      if (lastScene === scene && lastPhase === phase && canvas.width === width && canvas.height === height) {
        return lastFrame;
      }
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0,0,width,height);
      ctx.scale(width / scene.size[0], height / scene.size[1]);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const paints = new Map(Object.entries(scene.gradients).map(([name,g]) => {
        const paint = ctx.createLinearGradient(...g.axis);
        g.stops.forEach((offset,i) => paint.addColorStop(offset, g.colors[i] + Math.round(255 * g.alphas[i]).toString(16).padStart(2,"0")));
        return [name,paint];
      }));
      for (const curve of scene.paths) {
        const path = new Path2D(pathData(curve,phase));
        ctx.globalAlpha = curve.opacity;
        if (curve.width) {
          ctx.lineWidth = curve.width;
          ctx.strokeStyle = paints.get(curve.ink);
          ctx.stroke(path);
        } else {
          ctx.fillStyle = paints.get(curve.ink);
          ctx.fill(path);
        }
      }
      lastScene = scene;
      lastPhase = phase;
      lastFrame = {canvas, segments:guideSegments(scene,phase)};
      return lastFrame;
    };
  }

  const namespace = "http://www.w3.org/2000/svg";
  function svgNode(tag, attrs) {
    const el = document.createElementNS(namespace,tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
    return el;
  }
  function mount(svg, scene, prefix) {
    const defs = svgNode("defs",{});
    svg.replaceChildren(defs);
    svg.setAttribute("viewBox","0 0 "+scene.size.join(" "));
    svg.setAttribute("preserveAspectRatio","none");
    for (const [name,g] of Object.entries(scene.gradients)) {
      const [x1,y1,x2,y2] = g.axis;
      const gradient = svgNode("linearGradient",{id:prefix+name,gradientUnits:"userSpaceOnUse",x1,y1,x2,y2});
      g.stops.forEach((offset,i) => gradient.append(svgNode("stop",{offset,
        "stop-color":g.colors[i],"stop-opacity":g.alphas[i]})));
      defs.append(gradient);
    }
    const nodes = scene.paths.map(path => {
      const url = "url(#"+prefix+path.ink+")";
      const el = svgNode("path",path.width ?
        {fill:"none",stroke:url,"stroke-width":path.width,"stroke-linecap":"round","stroke-linejoin":"round",opacity:path.opacity} :
        {fill:url,opacity:path.opacity});
      svg.append(el);
      return el;
    });
    return phase => {
      for (let i=0; i<nodes.length; i++) nodes[i].setAttribute("d",pathData(scene.paths[i],phase));
    };
  }
  window.fluviLines = {presets,settings,scene,mount,pathData,createRasterizer};
})();
