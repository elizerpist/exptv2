// Small compositing pass for the Fluvi ribbon layer.
window.fluviLineWarpShader = `#version 300 es
precision highp float;
uniform sampler2D uLineMaterial;
uniform sampler2D uBackgroundFrame;
uniform sampler2D uBackgroundFlow;
uniform vec2 uRasterSize;
uniform float uAspect;
uniform vec3 uLineWarp;
uniform int uLineGuideCount;
uniform vec4 uLineGuide[24];
out vec4 fragColor;

float saturate(float value) { return clamp(value, 0.0, 1.0); }

vec4 readBackground(vec2 uv) {
  return textureLod(uBackgroundFrame, vec2(uv.x, 1.0 - uv.y), 0.0);
}

float threadHash(vec2 cell) {
  vec3 p = fract(vec3(cell.xyx) * .1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float threadValue(vec2 uv) {
  vec2 cell = floor(uv);
  vec2 f = fract(uv);
  vec2 t = f * f * (3.0 - 2.0 * f);
  return mix(mix(threadHash(cell), threadHash(cell + vec2(1.0, 0.0)), t.x),
             mix(threadHash(cell + vec2(0.0, 1.0)), threadHash(cell + 1.0), t.x), t.y);
}

float threadNoise(vec2 uv) {
  return .60 * threadValue(uv) + .28 * threadValue(uv * 2.0 + 13.4) +
      .12 * threadValue(uv * 4.0 - 8.7);
}

// Coordinates in header-height units make the two axes isotropic.
// The guide follows the same animated cubic as the vector material.
vec4 refractLineMaterial(vec2 uv) {
  vec4 background = readBackground(uv);
  vec3 composed = mix(vec3(1.0), background.rgb, background.a);
  float backgroundAlpha = background.a;
  vec4 original = textureLod(uLineMaterial, uv, 0.0);
  if (original.a < .001) return background;

  vec2 metric = vec2(uAspect, 1.0);
  vec2 point = uv * metric;
  vec2 nearest = point;
  vec2 tangent = vec2(1.0, 0.0);
  float bestDistance = 1e5;
  float along = 0.0;
  float arc = 0.0;
  int guideIndex = 0;
  float guidePosition = 0.0;
  for (int i = 0; i < 24; i++) {
    if (i >= uLineGuideCount) break;
    vec2 start = uLineGuide[i].xy * metric;
    vec2 edge = uLineGuide[i].zw * metric - start;
    float edgeLength = max(.0001, length(edge));
    float t = saturate(dot(point - start, edge) / (edgeLength * edgeLength));
    vec2 candidate = start + t * edge;
    float distanceSquared = dot(point - candidate, point - candidate);
    if (distanceSquared < bestDistance) {
      bestDistance = distanceSquared;
      nearest = candidate;
      tangent = edge / edgeLength;
      along = arc + edgeLength * t;
      guideIndex = i;
      guidePosition = t;
    }
    arc += edgeLength;
  }
  vec4 before = uLineGuide[max(0, guideIndex - 1)];
  vec4 after = uLineGuide[min(uLineGuideCount - 1, guideIndex + 1)];
  vec2 incoming = (before.zw - before.xy) * metric;
  vec2 outgoing = (after.zw - after.xy) * metric;
  incoming /= max(.0001, length(incoming));
  outgoing /= max(.0001, length(outgoing));
  vec2 direction = tangent + mix(incoming, outgoing, guidePosition);
  tangent = length(direction) > .0001 ? normalize(direction) : tangent;
  vec2 normal = vec2(-tangent.y, tangent.x);
  float across = dot(point - nearest, normal);
  vec2 fieldUv = vec2(uv.x, 1.0 - uv.y);
  vec2 flow = (textureLod(uBackgroundFlow, fieldUv, 0.0).rg - .5) * .8;
  float flowAlong = clamp(dot(flow, tangent), -.28, .28);
  float flowAcross = clamp(dot(flow, normal), -.28, .28);
  float stretch = uLineWarp.x;
  float tint = uLineWarp.y;
  float reach = uLineWarp.z;
  float zone = 1.0 - smoothstep(reach * .38, reach * 1.7, length(point - nearest));

  // Anisotropic noise and advection follow the ribbon, producing long
  // filaments. Input flow comes from the same clock as the base material.
  vec2 threadUv = vec2(along * 5.2 / (1.0 + stretch),
      across * 8.5 / max(.12, reach));
  threadUv += vec2(flowAlong * 18.0, flowAcross * 46.0);
  float filament = threadNoise(threadUv);
  float streak = smoothstep(.29, .72, filament);
  vec2 shear = tangent * (flowAlong * .85 + (filament - .5) * .19) +
      normal * (flowAcross * .27 + (filament - .5) * reach * .29);
  vec4 shifted = textureLod(uLineMaterial, uv + shear * zone * stretch / metric, 0.0);
  vec3 originalColor = original.rgb / original.a;
  vec3 movedColor = shifted.a > .001 ? shifted.rgb / shifted.a : originalColor;
  vec3 lineColor = mix(originalColor, movedColor, saturate(stretch * zone));

  if (tint > .0001 && zone > .001) {
    // Sample the running background to either side of the guide. Keep the
    // original vector mask, so mixing cannot spill into the rest of the header.
    float side = 2.0 * smoothstep(-.04, .04, across + (filament - .5) * reach * .65) - 1.0;
    vec2 outerOffset = tangent * (flowAlong * .45 + stretch * (filament - .5) * .20) +
        normal * side * (reach * .73 + .035);
    vec4 neighbor = readBackground(uv + outerOffset / metric);
    vec3 nearby = mix(vec3(1.0), neighbor.rgb, neighbor.a);
    vec3 incoming = mix(composed, nearby, .68);
    float blend = tint * zone * (streak * .76 + .13);
    lineColor = mix(lineColor, incoming, saturate(blend));
  }

  float alpha = original.a + (1.0 - original.a) * backgroundAlpha;
  vec3 premultiplied = lineColor * original.a + background.rgb * backgroundAlpha * (1.0 - original.a);
  return vec4(premultiplied / max(.001, alpha), alpha);
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x, uRasterSize.y - gl_FragCoord.y) / uRasterSize;
  fragColor = refractLineMaterial(uv);
}
` ;
