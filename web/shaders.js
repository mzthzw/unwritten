// The programs the graphics card runs for the decision map.
export const STEPS = 34; // points along each of the two curves
export const LINE_VERT = `#version 300 es
precision highp float; precision highp int;
in vec4 aWas; in vec4 aNow; in vec4 aBend; in vec4 aShow; in vec4 aBand;
uniform vec2 uSize; uniform vec4 uX; uniform float uT, uHalf, uDpr; uniform int uPass; uniform vec4 uTone; uniform float uDeep, uLit;
uniform vec4 uSel[4]; uniform vec4 uMix;
uniform vec3 uOne, uTwo, uBad, uDim;
out float vSide; out vec4 vColor; out float vX;
// 1 when the line runs through every band that is chosen; -1 stands for any band.
float in_(vec4 s) { return all(lessThan(mix(abs(s - aBand), vec4(0.0), lessThan(s, vec4(-0.5))), vec4(0.5))) ? 1.0 : 0.0; }
void main() {
  float here = mix(aShow.x, aShow.y, uT);
  float lit = uMix.x * in_(uSel[0]) + uMix.y * in_(uSel[1]) + uMix.z * in_(uSel[2]) + uMix.w * in_(uSel[3]);
  // The ground holds every line, between full colour and the grey it takes behind a selection.
  float a = uPass == 0 ? mix(uTone.y, uTone.x, uDeep) : uPass == 1 ? uLit * lit : uTone.z * lit * aShow.w;
  a *= here;
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
  vSide = 0.0; vColor = vec4(0.0); vX = 0.0;
  if (a < 0.002) return;
  int p = gl_VertexID / 2;
  float s = float((gl_VertexID % 2) * 2 - 1);
  int second = p > ${STEPS} ? 1 : 0;
  float t = float(p - second * ${STEPS + 1}) / ${STEPS}.0, r = 1.0 - t;
  vec3 y = mix(aWas.xyz, aNow.xyz, uT) * uDpr;
  vec2 bend = mix(aBend.xy, aBend.zw, uT);
  float x0 = second == 1 ? uX.z : uX.x, x1 = second == 1 ? uX.w : uX.y;
  float y0 = second == 1 ? y.y : y.x, y1 = second == 1 ? y.z : y.y;
  float c = 0.5 + (second == 1 ? bend.y : bend.x), w = x1 - x0;
  vec2 at = vec2(x0 + w * (3.0 * r * r * t * c + 3.0 * r * t * t * c + t * t * t), y0 + (y1 - y0) * t * t * (3.0 - 2.0 * t));
  vec2 way = vec2(w * (3.0 * r * r * c + 3.0 * t * t * (1.0 - c)), (y1 - y0) * 6.0 * t * r);
  vec2 side = normalize(vec2(-way.y, way.x) + vec2(0.0, 1e-5));
  float wide = uPass == 2 ? uHalf * 1.25 : uHalf;
  vSide = s * (wide + 0.75);
  at += side * vSide;
  vX = at.x;
  vec3 hue = uPass == 2 ? uBad : mix(uTwo, uOne, aShow.z);
  if (uPass == 0) hue = mix(hue, uDim, 0.82 * uDeep);
  vColor = vec4(hue, a);
  gl_Position = vec4(at.x / uSize.x * 2.0 - 1.0, 1.0 - at.y / uSize.y * 2.0, 0.0, 1.0);
}`;
export const LINE_FRAG = `#version 300 es
precision highp float; precision highp int;
in float vSide; in vec4 vColor; in float vX;
uniform vec4 uX; uniform float uHalf; uniform vec4 uTone; uniform int uPass;
out vec4 color;
void main() {
  float wide = uPass == 2 ? uHalf * 1.25 : uHalf;
  float a = vColor.a * clamp(wide + 0.5 - abs(vSide), 0.0, 1.0);
  // Between the two curves the line passes under the rule's name, so it is drawn faintly there.
  if (vX > uX.y && vX < uX.z) a *= uTone.w;
  color = vec4(vColor.rgb * a, a);
}`;
// One finished picture, or two of them blended, over the whole canvas.
export const SHEET_VERT = `#version 300 es
precision highp float;
out vec2 vAt;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vAt = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;
export const SHEET_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uFirst, uSecond; uniform float uBlend;
in vec2 vAt;
out vec4 color;
void main() { color = mix(texture(uFirst, vAt), texture(uSecond, vAt), uBlend); }`;
