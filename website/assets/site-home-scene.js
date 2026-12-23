// The vault and its coins in plain WebGL2 meshes, no library. Light enough for integrated graphics.
// Penny's mark is the vault: two leaves, one white bar on each. makeVault(canvas, onLost) → { draw, resize } or null.
const N = 5, CAM = 6, FOCAL = 2.6, HALF = 0.62; // coins, camera distance, focal length, half the vault's side
const SIZE = [.225, .535, .535], RAD = .085; // one leaf: its core and its rounding
const VERT = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
uniform vec2 uAspect, uCenter; uniform float uScale, uR, uFloor; uniform mat3 uM; uniform vec3 uPos;
out vec3 vL, vN, vLN, vW; out float vDrop;
void main(){
vL=aP; vLN=aN; vN=uM*aN; vW=uM*(aP*uR)+uPos; vec3 p=vW;
vDrop=p.y-uFloor; if(uFloor>-50.) p.y=2.*uFloor-p.y; // the mirror image under the floor
float w=${CAM.toFixed(1)}-p.z;
gl_Position=vec4(p.xy*${FOCAL}*uScale/uAspect+uCenter*w,(p.z*-.25+.1)*w,w);
}`;
// The photo studio, painted once into a small cube map; its mip levels are the rougher materials.
const STUDIO = `#version 300 es
precision highp float; uniform int uFace; out vec4 o;
float box(vec2 p,vec2 c,vec2 s,float e){vec2 d=abs(p-c)-s; return smoothstep(e,-e,d.x)*smoothstep(e,-e,d.y);}
void main(){
vec2 p=gl_FragCoord.xy/128.-1.; vec3 d;
if(uFace==0) d=vec3(1,-p.y,-p.x); else if(uFace==1) d=vec3(-1,-p.y,p.x); else if(uFace==2) d=vec3(p.x,1,p.y);
else if(uFace==3) d=vec3(p.x,-1,-p.y); else if(uFace==4) d=vec3(p.x,-p.y,1); else d=vec3(-p.x,-p.y,-1);
d=normalize(d); vec3 c=mix(vec3(.05,.06,.08),vec3(.3,.36,.46),smoothstep(-.6,.9,d.y))*mix(1.,.3,smoothstep(.1,.95,d.z));
c+=vec3(.5,.66,.98)*.75*pow(max(-d.z*.75+.25,0.),1.6);                                     // pale daylight behind the vault
c+=vec3(.2,.25,.34)*smoothstep(0.,-1.,d.y);                                                // its bounce from the floor
if(d.y>.02) c+=vec3(3.4,3.5,3.7)*box(d.xz/d.y,vec2(-.1,.25),vec2(1.2,.42),.22);            // softbox above
if(d.x<-.02) c+=vec3(2.3,2.45,2.8)*box(d.zy/-d.x,vec2(.62,.55),vec2(.1,.9),.1);            // tall strip, left
if(d.x<-.02) c+=vec3(.5,.55,.7)*box(d.zy/-d.x,vec2(.05,.4),vec2(.3,1.1),.3);
if(d.x>.02) c+=vec3(1.5,1.7,2.1)*box(d.zy/d.x,vec2(-.35,.35),vec2(.09,1.2),.09);            // cool strip, right
if(d.x>.02) c+=vec3(1.4)*box(d.zy/d.x,vec2(.95,.7),vec2(.22,.5),.25);
o=vec4(sqrt(min(c,4.)/4.),1);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec3 vL, vN, vLN, vW; in float vDrop; out vec4 o;
uniform int uMat; uniform float uGlow, uSide, uFloor, uShine; uniform mat3 uM; uniform sampler2D uTex; uniform samplerCube uEnv;
vec3 env(vec3 d,float lod){vec3 c=textureLod(uEnv,d,lod).rgb; return c*c*4.;}
float hash(float x){return fract(sin(x*127.1)*43758.5);}
void main(){
vec3 rd=normalize(vW-vec3(0,0,${CAM.toFixed(1)})), n=normalize(vN), col, ln=normalize(vLN), a=abs(ln);
float alpha=1.;
if(uFloor>-50.){ alpha=uShine*exp(-max(vDrop,0.)*2.6); if(alpha<.004) discard; }
if(uMat==0){
  float flat_=smoothstep(.985,.999,max(a.x,max(a.y,a.z)));
  float cs=clamp(-dot(rd,n),0.,1.), fr=.05+.95*pow(1.-cs,5.);
  vec3 r=normalize(reflect(rd,n)+vW*.42*flat_); // nearby lights: the reflection travels across the flat faces
  vec3 e=env(r,1.), satin=env(r,4.6);
  // black lacquer over a satin base
  col=vec3(.0035,.004,.007)+satin*vec3(.03,.034,.05)+e*fr*1.5;
  // polished steel along the rounded front edge
  float steel=(1.-flat_)*smoothstep(.5,.56,vL.z);
  col=mix(col,env(r,1.6)*vec3(.78,.84,.95)+.006,steel*.92);
  // the mark: a lit bar set into each leaf, with its light on the lacquer around it
  vec2 q=vec2(vL.x+uSide*.055,vL.y); q.y-=clamp(q.y,-.17,.17);
  float len=length(q), w=fwidth(len), front=smoothstep(.55,.6,vL.z)*flat_;
  col+=vec3(.6,.72,1.)*exp(-max(len-.086,0.)*15.)*.09*front;
  col=mix(col,vec3(.002),smoothstep(.1+w,.1-w,len)*front);
  col=mix(col,vec3(1.25,1.32,1.5)*(1.6-.5*smoothstep(.03,.086,len)),smoothstep(.086+w,.086-w,len)*front);
  // the inside of the door: machined gold, grooves and four bolts
  float inner=smoothstep(.55,.95,-ln.x*uSide);
  if(inner>0.){
    vec3 gn=n; float gr=sin(vL.y*95.)*smoothstep(.5,.42,abs(vL.y))*smoothstep(.5,.42,abs(vL.z)); gn=normalize(gn+uM*vec3(0,gr*.22,0));
    vec2 bq=vec2(abs(vL.y)-.33,abs(vL.z)-.3); float bl=length(bq);
    if(bl<.085) gn=normalize(uM*vec3(-uSide,sign(vL.y)*bq.x*9.,sign(vL.z)*bq.y*9.));
    vec3 gold=env(normalize(reflect(rd,gn)+vW*.3),2.6)*vec3(.86,.56,.24)*.62+vec3(1.,.6,.2)*(.05+.22*uGlow*smoothstep(-.75,.6,vL.z));
    gold*=smoothstep(.0,.016,abs(bl-.095))*.75+.25;
    col=mix(col,gold,inner*smoothstep(0.,.25,uGlow));
  }
} else {
  float h=.7, lod=2.2; vec3 l=vL;
  vec2 uv=l.xy*.5*vec2(sign(l.z),-1.)+.5;
  vec4 tx=texture(uTex,uv,-.4); vec2 g=(tx.xy-.5)*2.; float hh=tx.z; // slope and height, baked in face()
  vec3 r;
  if(a.z>.95){ float s=sign(l.z); n=normalize(uM*normalize(vec3(-g.x*s*1.3,g.y*1.3,s))); h=mix(.62,1.08,hh); r=normalize(reflect(rd,n)+(uM*l)*.38); }
  else { r=reflect(rd,n); lod=1.5; if(a.z<.3) h=.55+.45*smoothstep(-.35,.35,sin(atan(l.y,l.x)*90.)); }
  float cs=clamp(-dot(rd,n),0.,1.), fr=pow(1.-cs,5.);
  vec3 base=uMat==1?vec3(.98,.66,.27):vec3(.84,.87,.93);
  col=(env(r,lod)*1.05+env(r,5.5)*.9+vec3(.07,.075,.09))*mix(base,vec3(1),fr)*h;
  col+=base*(uMat==1?.14:.04)*(.6+.4*n.y);
}
col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
col=pow(clamp(col,0.,1.),vec3(1./2.2))+(hash(dot(gl_FragCoord.xy,vec2(1.,57.3)))-.5)/255.;
o=vec4(col*alpha,alpha);
}`;

// The coin's relief: rim, inner ring and the shekel sign, drawn once.
function face() {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#555"; g.fillRect(0, 0, 512, 512);
  g.filter = "blur(3px)"; g.strokeStyle = g.fillStyle = "#fff";
  g.lineWidth = 34; g.beginPath(); g.arc(256, 256, 236, 0, 7); g.stroke();
  g.lineWidth = 9; g.beginPath(); g.arc(256, 256, 196, 0, 7); g.stroke();
  g.font = "700 270px Rubik, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("₪", 256, 270);
  // Bake slope (x, y) and height into one texture: smooth at any size, one lookup in the shader.
  const im = g.getImageData(0, 0, 512, 512), h = Float32Array.from({ length: 512 * 512 }, (_, i) => im.data[i * 4] / 255);
  const at = (x, y) => h[Math.min(511, Math.max(0, y)) * 512 + Math.min(511, Math.max(0, x))];
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const i = (y * 512 + x) * 4, v = (d) => Math.min(255, Math.max(0, 127.5 + d * 230));
    im.data[i] = v((at(x + 2, y) - at(x - 2, y)) + .5 * (at(x + 2, y + 2) - at(x - 2, y + 2) + at(x + 2, y - 2) - at(x - 2, y - 2)));
    im.data[i + 1] = v((at(x, y + 2) - at(x, y - 2)) + .5 * (at(x + 2, y + 2) - at(x + 2, y - 2) + at(x - 2, y + 2) - at(x - 2, y - 2)));
    im.data[i + 2] = h[y * 512 + x] * 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}
const rot = (x, y, z) => { // column-major Ry * Rx * Rz
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [c * e + d * b * f, a * f, -d * e + c * b * f, -c * f + d * b * e, a * e, d * f + c * b * e, d * a, -b, c * a];
};
// x, y, z, radius, phase. x is spread by the aspect, so the coins frame the vault at any width.
// Few on purpose, and kept off the headline and the copy.
const COINS = [
  [-.84, -.12, .3, .23, 0], [.8, .12, -.4, .23, 1.3], [.56, -.5, .5, .15, 2.1], [-.5, -.62, .6, .15, 3.4], [-.58, .3, -1.4, .13, 4.2],
];

// One leaf: a cube grid pushed onto a rounded box, fine at the edges and flat in between.
function leaf() {
  const v = [], idx = [], S = 7;
  const steps = (s) => [...Array(S + 1).keys()].map((i) => -s - RAD + RAD * (i / S)).concat([...Array(S + 1).keys()].map((i) => s + RAD * (i / S)));
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const a = (ax + 1) % 3, b = (ax + 2) % 3, A = steps(SIZE[a]), B = steps(SIZE[b]), base = v.length / 6;
    for (const x of A) for (const y of B) {
      const p = []; p[ax] = sg * (SIZE[ax] + RAD); p[a] = x; p[b] = y;
      const c = p.map((q, i) => Math.min(SIZE[i], Math.max(-SIZE[i], q))), n = p.map((q, i) => q - c[i]), l = Math.hypot(...n);
      v.push(...c.map((q, i) => q + n[i] / l * RAD), ...n.map((q) => q / l));
    }
    const W = B.length;
    for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < W - 1; j++) { const q = base + i * W + j; idx.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); }
  }
  return [v, idx];
}
// A coin of radius 1: flat face, bevel, edge, bevel, face, turned around z.
function coin() {
  const H = .13, rows = [[0, H, 0, 1], [.94, H, 0, 1], [.94, H, .4, .9], [1, H - .05, .9, .4], [1, H - .05, 1, 0], [1, .05 - H, 1, 0], [1, .05 - H, .9, -.4], [.94, -H, .4, -.9], [.94, -H, 0, -1], [0, -H, 0, -1]];
  const M = 96, v = [], idx = [];
  for (const [r, z, nr, nz] of rows) for (let i = 0; i <= M; i++) { const a = i / M * Math.PI * 2, l = Math.hypot(nr, nz); v.push(r * Math.cos(a), r * Math.sin(a), z, nr / l * Math.cos(a), nr / l * Math.sin(a), nz / l); }
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < M; i++) { const q = k * (M + 1) + i; idx.push(q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2); }
  return [v, idx];
}

export const makeVault = (canvas, onLost) => {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!gl) return null;
  canvas.addEventListener("webglcontextlost", onLost, { once: true });
  const build = (vs, fs) => {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    }
    gl.linkProgram(prog);
    return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
  };
  const studio = build("#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0,1);}", STUDIO), prog = build(VERT, FRAG);
  if (!studio || !prog) return null;
  const cube = gl.createTexture(), fb = gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 9, gl.RGBA8, 256, 256);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, 256, 256); gl.useProgram(studio);
  for (let i = 0; i < 6; i++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, cube, 0); gl.uniform1i(gl.getUniformLocation(studio, "uFace"), i); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.activeTexture(gl.TEXTURE0);
  gl.useProgram(prog); gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const U = Object.fromEntries(["uAspect", "uCenter", "uScale", "uR", "uM", "uPos", "uMat", "uGlow", "uSide", "uC", "uFloor", "uShine", "uEnv"].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform1i(U.uEnv, 1);
  const mesh = ([v, idx]) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
    return () => { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0); };
  };
  const drawLeaf = mesh(leaf()), drawCoin = mesh(coin());
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  const paint = () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face()); gl.generateMipmap(gl.TEXTURE_2D); };
  paint(); document.fonts?.load("700 270px Rubik", "₪").then(paint);

  let w = 1, h = 1;
  const resize = () => {
    w = canvas.clientWidth; h = canvas.clientHeight;
    const d = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, w * d); canvas.height = Math.max(1, h * d); gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();
  const cp = new Float32Array(4 * N), cr = [];
  return {
    resize,
    /** cx, cy, side in CSS pixels; burst 0→1 throws the coins out, pull 0→1 draws them in, split parts the leaves, shine is the floor. */
    draw({ t, cx, cy, side, yaw, pitch, split, glow, burst, pull, shine }) {
      const scale = side / (h / 2) * (CAM - HALF) / FOCAL / (2 * HALF);
      const halfW = (w / h) * CAM / FOCAL / scale, halfH = CAM / FOCAL / scale, up = (cy - h / 2) / (h / 2) * halfH;
      COINS.forEach(([x, y, z, r, ph], i) => {
        const persp = (CAM - z) / CAM, lag = Math.min(1, Math.max(0, pull * 1.7 - (i / N) * .7)), e = lag * lag * (3 - 2 * lag);
        const b = Math.min(1, Math.max(0, burst * 1.5 - (i / N) * .5)), eb = 1 - (1 - b) ** 4;
        const px = x * halfW * .97 * persp, py = ((w < 760 ? Math.max(y, -.3) : y) * halfH + up) * persp + Math.sin(t * .8 + ph) * .07, sw = e * 2.6, m = eb * (1 - e);
        cp[i * 4] = (px * Math.cos(sw) - py * Math.sin(sw)) * m; cp[i * 4 + 1] = (px * Math.sin(sw) + py * Math.cos(sw)) * m;
        cp[i * 4 + 2] = z * m; cp[i * 4 + 3] = r * Math.min(1, eb * 1.6) * (1 - e * .55) * (e > .985 ? 0 : 1) * (w < 760 ? .8 : 1);
        cr[i] = rot(.35 * Math.sin(t * .5 + ph) + sw * 2, .9 * Math.sin(t * .42 + ph * 1.7) + (1 - eb) * 5 + sw * 3, .3 * Math.sin(ph) + sw);
      });
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(U.uAspect, w / h, 1); gl.uniform2f(U.uCenter, cx / w * 2 - 1, 1 - cy / h * 2); gl.uniform1f(U.uScale, scale);
      gl.uniform1f(U.uGlow, glow);
      const M = rot(pitch, yaw, 0);
      const all = (floor) => {
        gl.uniform1f(U.uFloor, floor); gl.uniformMatrix3fv(U.uM, false, M); gl.uniform1i(U.uMat, 0); gl.uniform1f(U.uR, 1);
        for (const s of [-1, 1]) { const x = s * (HALF / 2 + split); gl.uniform1f(U.uSide, s); gl.uniform3f(U.uPos, M[0] * x, M[1] * x, M[2] * x); drawLeaf(); }
        if (floor < -50) for (let i = 0; i < N; i++) if (cp[i * 4 + 3] > .01) { // only the vault stands on the floor
          gl.uniformMatrix3fv(U.uM, false, cr[i]); gl.uniform1i(U.uMat, i % 4 === 2 ? 2 : 1); gl.uniform1f(U.uR, cp[i * 4 + 3]); gl.uniform3f(U.uPos, cp[i * 4], cp[i * 4 + 1], cp[i * 4 + 2]); drawCoin();
        }
      };
      if (shine > .01) { gl.enable(gl.BLEND); gl.uniform1f(U.uShine, shine); all(-HALF * 1.16); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); }
      all(-99);
    },
  };
};
