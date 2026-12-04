/* Salle de classe 3D (Three.js) : décor, lumière, personnages animés, caméra. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ROWS = [-2.6, -0.6, 1.4, 3.4];
export const TABLES = [-4.6, 0, 4.6];
export const SEATS = [];
ROWS.forEach(r => TABLES.forEach(c => [-0.9, 0, 0.9].forEach(o => SEATS.push({ x: c + o, z: r + 0.62 }))));
export const ZONES = [{ x: -6.5, z: -4.7 }, { x: 6.5, z: -4.7 }, { x: -6.5, z: 5.3 }, { x: 6.5, z: 5.3 }];
export const LINE_Z = 5.55;
/* podium de fin de partie : 1re place au centre, 2e à gauche, 3e à droite (vus depuis la classe) */
export const PODIUM_Z = -4.3, PODIUM_W = 1.0, PODIUM_D = .8;
export const PODIUM = [{ x: 0, h: .62 }, { x: -1.05, h: .42 }, { x: 1.05, h: .26 }];
export const lineX = v => 5 - v / 10;
export const DOOR = { x: 7.4, z: -1.8 };
const AIS = [-6.95, -2.3, 2.3, 6.95], COR = ROWS.map(r => r + 1.18);
const near = (a, v) => a.reduce((b, c) => Math.abs(c - v) < Math.abs(b - v) ? c : b);
const inDesk = p => p.z > -3.05 && p.z < 4.35 && Math.abs(p.x) < 6.1;

/* trajet par les allées. Pour s'asseoir (ou se lever), on passe par l'espace entre deux chaises puis on se glisse
   de côté devant la sienne, au lieu de traverser son dossier. */
export function route(f, t) {
  if (Math.hypot(t.x - f.x, t.z - f.z) < 0.05) return [];
  const pts = []; let cz = f.z;
  const ax = near(AIS, inDesk(t) ? t.x : (f.x + t.x) / 2);
  if (inDesk(f)) { cz = near(COR, f.z + 0.3); const gx = f.x + (ax >= f.x ? .45 : -.45); pts.push({ x: gx, z: f.z }, { x: gx, z: cz }); }
  pts.push({ x: ax, z: cz });
  if (inDesk(t)) { const tz = near(COR, t.z + 0.3), gx = t.x + (ax >= t.x ? .45 : -.45); pts.push({ x: ax, z: tz }, { x: gx, z: tz }, { x: gx, z: t.z }, { x: t.x, z: t.z }); }
  else pts.push({ x: ax, z: t.z }, { x: t.x, z: t.z });
  return pts;
}

export function createClassroom(canvas, opts = {}) {
  const LITE = !!opts.lite;
  /* téléphone : une seule passe de rendu par image (ni post-traitement ni carte d'ombres) ;
     l'étalonnage (courbe en S, saturation) est fait directement dans les matériaux */
  if (LITE && !THREE.ShaderChunk.tonemapping_pars_fragment.includes('GRADE_LITE'))
    THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) { /* GRADE_LITE */
	vec3 s = pow( clamp( ACESFilmicToneMapping( color ), 0., 1. ), vec3( 1. / 2.2 ) );
	s = mix( s, s * s * ( 3. - 2. * s ), .38 );
	float l = dot( s, vec3( .2126, .7152, .0722 ) );
	s = clamp( mix( vec3( l ), s, 1.08 ) + mix( vec3( -.009, .003, .015 ), vec3( .022, .008, -.015 ), smoothstep( .15, .85, l ) ), 0., 1. );
	return pow( s, vec3( 2.2 ) );
}`);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const BASE_PR = Math.min(window.devicePixelRatio || 1, LITE ? 1.35 : 1.5); let rs = 1;
  renderer.setPixelRatio(BASE_PR);
  renderer.shadowMap.autoUpdate = false; let frameN = 0;
  renderer.info.autoReset = false;
  renderer.shadowMap.enabled = !LITE; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = LITE ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  /* perte du contexte WebGL (pilote graphique réinitialisé, mémoire saturée) : three.js recrée les ressources,
     on recalcule ce qui n'existe que sur la carte graphique (reflets, ombres) dès que le contexte revient */
  let lost = false, restored = 0;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false; restored++; resPending = true; renderer.shadowMap.needsUpdate = true; dofPrime = 2;   // shaders recréés : le flou aussi, tout de suite
    try { if (roomOn) captureEnv(); else scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture; } catch (e) { console.warn('reflets après perte du contexte', e); }
  }, false);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0c1113');
  /* décor procédural (secours) : affiché tout de suite, remplacé par la salle précalculée dès qu'elle est chargée */
  const proc = new THREE.Group(); proc.name = 'procedural'; scene.add(proc);
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 90);

  const mat = (c, r = 0.8, m = 0, x = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, x));
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  function add(geo, m, x, y, z, parent = proc, cast = true) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o; }
  function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.canvas = c; return t; }
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  /* ---------- extérieur ---------- */
  const sky = tex(2048, 800, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#4f78a8'); gr.addColorStop(.45, '#d9a77a'); gr.addColorStop(.75, '#ffc98f'); gr.addColorStop(1, '#ffe2b8');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,214,170,.45)'; for (let i = 0; i < 14; i++) { const x = rnd() * w, y = 80 + rnd() * 220; g.beginPath(); g.ellipse(x, y, 120 + rnd() * 160, 22 + rnd() * 20, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 26; i++) { const bw = 60 + rnd() * 140, bh = 120 + rnd() * 260, x = rnd() * w; g.fillStyle = `rgb(${70 + rnd() * 30 | 0},${66 + rnd() * 22 | 0},${78 + rnd() * 20 | 0})`; g.fillRect(x, h - 200 - bh, bw, bh + 200);
      g.fillStyle = rnd() < .5 ? 'rgba(255,205,140,.55)' : 'rgba(255,230,190,.25)'; for (let yy = h - 190 - bh; yy < h - 210; yy += 22) for (let xx = x + 8; xx < x + bw - 10; xx += 18) g.fillRect(xx, yy, 9, 10); }
    for (let i = 0; i < 70; i++) { const x = rnd() * w, r = 40 + rnd() * 60; g.fillStyle = ['#3d4a30', '#4a5634', '#323d2a', '#5c6038'][i % 4]; g.beginPath(); g.arc(x, h - 60 - rnd() * 60, r, 0, 7); g.fill(); }
  });
  const skyM = new THREE.Mesh(new THREE.PlaneGeometry(70, 27), new THREE.MeshBasicMaterial({ map: sky }));
  skyM.position.set(-24, 3, 0); skyM.rotation.y = Math.PI / 2; scene.add(skyM);

  /* ---------- lumière ---------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  proc.add(new THREE.HemisphereLight('#a9c2df', '#6b5a48', 0.3));
  const SUNP = new THREE.Vector3(-16, 5.6, 7), SUNT = new THREE.Vector3(0, 0, 0.5);
  const sun = new THREE.DirectionalLight('#ffd6a8', 5.2);
  sun.position.copy(SUNP); sun.target.position.copy(SUNT); scene.add(sun, sun.target);
  sun.castShadow = !LITE; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 11, bottom: -11, near: 2, far: 45 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  const panels = [];
  [-4.5, 0, 4.5].forEach(x => [-3.2, 0.6, 4.2].forEach(z => {
    const l = new THREE.PointLight('#ffe9cf', 2.7, 0, 2); l.position.set(x, 2.95, z); proc.add(l);
    panels.push([x, z]);
  }));

  /* ---------- sol ---------- */
  const floorT = tex(1024, 1024, (g, w, h) => {
    const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 196 + (rnd() - .5) * 14; g.fillStyle = `rgb(${v | 0},${v - 6 | 0},${v - 16 | 0})`; g.fillRect(i * s, j * s, s, s);
      for (let k = 0; k < 900; k++) { const a = rnd() * .09; g.fillStyle = rnd() < .5 ? `rgba(90,80,64,${a})` : `rgba(255,255,255,${a})`; g.fillRect(i * s + rnd() * s, j * s + rnd() * s, 2 + rnd() * 3, 2 + rnd() * 3); }
    }
    g.strokeStyle = 'rgba(110,98,80,.55)'; g.lineWidth = 3; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
  });
  floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(16 / 2.4, 13 / 2.4);
  const floor = add(new THREE.PlaneGeometry(16, 13), new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: floorT, roughness: .5, clearcoat: .55, clearcoatRoughness: .12 }), 0, 0, 0, proc, false);
  floor.rotation.x = -Math.PI / 2;

  /* ---------- murs ---------- */
  const wallM = mat('#ebe7de', .92), frontM = mat('#dfd9cc', .92), trimM = mat('#5b6168', .5, .2), alu = mat('#aeb4ba', .35, .7);
  add(B(16.5, 3.4, .25), frontM, 0, 1.6, -6.625);
  add(B(16.5, 3.4, .25), wallM, 0, 1.6, 6.625);
  const WIN = [[-5.3, -2.7], [-1.3, 1.3], [2.7, 5.3]];
  add(B(.25, .9, 13), wallM, -8.125, .45, 0);
  add(B(.25, .7, 13), wallM, -8.125, 2.95, 0);
  [[-6.5, -5.3], [-2.7, -1.3], [1.3, 2.7], [5.3, 6.5]].forEach(([a, b]) => add(B(.25, 1.7, b - a), wallM, -8.125, 1.75, (a + b) / 2));
  const glass = new THREE.MeshStandardMaterial({ color: '#cfe6f2', roughness: .05, metalness: .1, transparent: true, opacity: .12, depthWrite: false });
  WIN.forEach(([a, b]) => {
    const zc = (a + b) / 2, len = b - a;
    add(new THREE.PlaneGeometry(len, 1.7), glass, -8.06, 1.75, zc, proc, false).rotation.y = Math.PI / 2;
    add(B(.08, .06, len), alu, -8.02, .93, zc); add(B(.08, .06, len), alu, -8.02, 2.57, zc); add(B(.08, .06, len), alu, -8.02, 1.9, zc);
    [a + .03, zc, b - .03].forEach(z => add(B(.08, 1.7, .05), alu, -8.02, 1.75, z));
    add(B(.3, .04, len + .1), mat('#f3f1ec', .6), -7.88, .9, zc);
    const rad = add(B(.1, .5, len - .4), mat('#e8e6e1', .5, .2), -7.9, .5, zc);
    for (let z = a + .3; z < b - .25; z += .09) add(B(.02, .46, .02), mat('#d7d4ce', .5, .2), -7.84, .5, z, proc, false);
  });
  /* rayons de soleil volumétriques (faux) et poussière */
  const SD = SUNT.clone().sub(SUNP).normalize(), fxObjects = [];
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color('#ffcf91') }, uI: { value: .07 } },
    vertexShader: 'attribute float t; varying float vT; varying vec3 vP; void main(){ vT=t; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 uCol; uniform float uI; varying float vT; varying vec3 vP; void main(){ float a=uI*(1.-vT)*(0.75+0.25*sin(vP.z*3.+vP.y*2.)); gl_FragColor=vec4(uCol*a,a); }'
  });
  const toFloor = p => p.clone().addScaledVector(SD, -p.y / SD.y);
  WIN.forEach(([a, b]) => {
    const top = a > 2 ? 1.75 : 2.55;   // le store de la fenêtre du fond est à moitié baissé
    const w = [[a + .05, .95], [b - .05, .95], [b - .05, top], [a + .05, top]].map(([z, y]) => new THREE.Vector3(-8.0, y, z));
    const f = w.map(toFloor);
    const pos = [], tt = [];
    const quad = (p0, p1, p2, p3, t0, t1, t2, t3) => { [[p0, t0], [p1, t1], [p2, t2], [p0, t0], [p2, t2], [p3, t3]].forEach(([p, t]) => { pos.push(p.x, p.y, p.z); tt.push(t); }); };
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(w[i], w[j], f[j], f[i], 0, 0, 1, 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('t', new THREE.Float32BufferAttribute(tt, 1));
    const m = new THREE.Mesh(g, beamMat); m.renderOrder = 5; m.frustumCulled = false; scene.add(m); fxObjects.push(m);
  });
  /* poussière : uniquement dans les faisceaux de soleil (pas de points blancs dans toute la salle) */
  const dustN = 520, dp = new Float32Array(dustN * 3), dSeed = [];
  for (let i = 0; i < dustN; i++) {
    const [a, b] = WIN[i % 3], w0 = new THREE.Vector3(-8.0, .95 + rnd() * 1.6, a + .05 + rnd() * (b - a - .1)), f0 = toFloor(w0);
    const p = w0.lerp(f0, .08 + rnd() * .8); dp.set([p.x, p.y, p.z], i * 3); dSeed.push(rnd() * 6.28);
  }
  const dustG = new THREE.BufferGeometry(); dustG.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dustG, new THREE.PointsMaterial({ color: '#ffd9a8', size: .011, transparent: true, opacity: .26, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust); fxObjects.push(dust); dust.visible = !LITE;
  add(B(.25, 3.4, 4.3), wallM, 8.125, 1.6, -4.45);
  add(B(.25, 3.4, 8.1), wallM, 8.125, 1.6, 2.45);
  add(B(.25, 1.2, 1.4), wallM, 8.125, 2.7, -1.7);
  const door = add(B(.06, 2.1, 1.3), mat('#8c6b4b', .55), 7.98, 1.05, -1.7);
  add(B(.06, .04, .16), alu, 7.92, 1.0, -2.2); add(B(.1, 2.2, .06), trimM, 7.97, 1.1, -2.38); add(B(.1, 2.2, .06), trimM, 7.97, 1.1, -1.02); add(B(.1, .06, 1.42), trimM, 7.97, 2.16, -1.7);
  const exitT = tex(256, 96, (g, w, h) => { g.fillStyle = '#108a3f'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '700 54px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SORTIE', w / 2, h / 2 + 3); });
  const exit = add(B(.08, .22, .55), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffffff', emissiveMap: exitT, map: exitT, emissiveIntensity: .9 }), 7.95, 2.45, -1.7, proc, false);
  add(new THREE.CylinderGeometry(.08, .08, .5, 16), mat('#c4231d', .4, .2), 7.82, .55, -0.6);
  [[-8.0, 0], [8.0, 0]].forEach(([x]) => { });
  add(B(16, .1, .03), trimM, 0, .05, -6.49, proc, false); add(B(.03, .1, 13), trimM, -7.99, .05, 0, proc, false); add(B(.03, .1, 13), trimM, 7.99, .05, 0, proc, false);
  // plafond
  const ceilT = tex(512, 512, (g, w, h) => { g.fillStyle = '#efeeea'; g.fillRect(0, 0, w, h); for (let k = 0; k < 3000; k++) { g.fillStyle = `rgba(120,120,110,${rnd() * .12})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } g.strokeStyle = '#c9c7c0'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); });
  ceilT.wrapS = ceilT.wrapT = THREE.RepeatWrapping; ceilT.repeat.set(16 / 1.2, 13 / 0.6);
  add(B(16.6, .12, 13.6), mat('#ffffff', .95, 0, { map: ceilT }), 0, 3.31, 0);
  const lightM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff7ea', emissiveIntensity: 1.6 });
  panels.forEach(([x, z]) => { add(B(1.2, .03, .6), lightM, x, 3.24, z, proc, false); add(B(1.26, .05, .66), alu, x, 3.255, z, proc, false); });

  /* ---------- tableau blanc ---------- */
  const boardT = tex(2048, 600, (g, w, h) => {
    g.fillStyle = '#f7f8f8'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(200,210,215,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.font = '64px "Segoe Print","Bradley Hand","Comic Neue",cursive'; g.fillStyle = '#1d4fa8'; g.fillText('GIN761 · Gestion d’équipe en milieu technologique', 80, 120);
    g.font = '52px "Segoe Print","Bradley Hand","Comic Neue",cursive'; g.fillStyle = '#222'; g.fillText('Management interculturel · O. Meier', 80, 205);
    g.fillStyle = '#b3261e'; g.fillText('Présentation : 4 déc.', 80, 300); g.strokeStyle = '#b3261e'; g.lineWidth = 5; g.beginPath(); g.ellipse(330, 285, 290, 55, -.03, 0, 7); g.stroke();
    g.strokeStyle = '#222'; g.lineWidth = 6; g.beginPath(); g.moveTo(1300, 520); g.lineTo(1300, 250); g.moveTo(1300, 520); g.lineTo(1950, 520); g.stroke();
    [['PDI', 68, 35], ['IDV', 71, 67], ['UAI', 86, 65], ['MAS', 43, 66]].forEach(([n, a, b], i) => { const x = 1340 + i * 155; g.fillStyle = '#1d4fa8'; g.fillRect(x, 520 - a * 2.6, 50, a * 2.6); g.fillStyle = '#b3261e'; g.fillRect(x + 56, 520 - b * 2.6, 50, b * 2.6); g.fillStyle = '#222'; g.font = '34px "Segoe Print",cursive'; g.fillText(n, x + 18, 568); });
    g.font = '34px "Segoe Print",cursive'; g.fillStyle = '#1d4fa8'; g.fillText('France', 1320, 230); g.fillStyle = '#b3261e'; g.fillText('Allemagne', 1480, 230);
    g.strokeStyle = '#2d7d46'; g.lineWidth = 5; g.beginPath(); g.moveTo(80, 420); g.bezierCurveTo(300, 360, 520, 470, 780, 400); g.stroke(); g.fillStyle = '#2d7d46'; g.font = '44px "Segoe Print",cursive'; g.fillText('Tuckman → Lencioni → Thomas-Kilmann', 80, 500);
  });
  add(B(4.7, 1.45, .05), alu, -1.2, 1.6, -6.48);
  add(new THREE.PlaneGeometry(4.6, 1.35), mat('#ffffff', .25, 0, { map: boardT }), -1.2, 1.6, -6.45, proc, false);
  add(B(4.4, .04, .1), alu, -1.2, .9, -6.42);
  [['#1d4fa8', -2.4], ['#b3261e', -2.25], ['#222', -2.1]].forEach(([c, x]) => add(new THREE.CylinderGeometry(.012, .012, .12, 8), mat(c, .5), x, .935, -6.41, proc, false).rotation.z = Math.PI / 2);

  /* ---------- écran de projection (dynamique) ---------- */
  const scrC = document.createElement('canvas'); scrC.width = 1280; scrC.height = 760;
  const scrT = new THREE.CanvasTexture(scrC); scrT.colorSpace = THREE.SRGBColorSpace;
  add(B(3.0, .12, .14), mat('#d8d8d5', .5, .3), 4.5, 2.83, -6.4);
  add(new THREE.PlaneGeometry(2.86, 1.7), new THREE.MeshStandardMaterial({ map: scrT, emissive: '#ffffff', emissiveMap: scrT, emissiveIntensity: .55, roughness: .9 }), 4.5, 1.92, -6.42, proc, false);
  add(B(.36, .14, .3), mat('#e5e5e2', .5, .2), 4.5, 3.12, -2.0); add(new THREE.CylinderGeometry(.05, .05, .04, 16), mat('#222', .3), 4.5, 3.11, -2.17, proc, false).rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(.015, .015, .12, 6), alu, 4.5, 3.22, -2.0, proc, false);
  function setScreen(lines) {
    const g = scrC.getContext('2d'), w = 1280, h = 760;
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#162027'); gr.addColorStop(1, '#22323b'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd34d'; g.font = '700 54px Barlow, Arial'; g.fillText(lines.top || 'Choc des cultures', 70, 110);
    g.fillStyle = '#ffffff'; g.font = '700 64px Barlow, Arial';
    const words = (lines.main || '').split(' '); let line = '', y = 250;
    for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > w - 140) { g.fillText(line, 70, y); y += 78; line = wd; } else line = t; }
    g.fillText(line, 70, y);
    g.fillStyle = '#9fb3be'; g.font = '600 40px Barlow, Arial'; g.fillText(lines.foot || '', 70, h - 70);
    scrT.needsUpdate = true;
  }
  setScreen({ main: 'Bienvenue' });

  /* ---------- décor ---------- */
  const clockT = tex(256, 256, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 10; g.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.lineWidth = 6; g.beginPath(); g.moveTo(128 + Math.cos(a) * 95, 128 + Math.sin(a) * 95); g.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110); g.stroke(); } g.lineWidth = 8; g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 55); g.moveTo(128, 128); g.lineTo(180, 150); g.stroke(); });
  const clock = add(new THREE.CylinderGeometry(.22, .22, .05, 32), [mat('#333', .4), mat('#fff', .4, 0, { map: clockT }), mat('#333')], -5.6, 2.65, -6.47, proc, false); clock.rotation.x = Math.PI / 2;
  const posterT = tex(300, 420, (g, w, h) => { g.fillStyle = '#0f6b45'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd34d'; g.font = '700 40px Arial'; g.fillText('UdeS', 24, 70); g.fillStyle = '#fff'; g.font = '600 26px Arial'; ['Campus de', 'Longueuil', '', 'Génie', 'Automne 2026'].forEach((t, i) => g.fillText(t, 24, 140 + i * 40)); });
  add(new THREE.PlaneGeometry(.6, .84), mat('#fff', .7, 0, { map: posterT }), 6.9, 1.7, -6.47, proc, false);
  // bureau du prof
  const wood = mat('#9c7a55', .55);
  add(B(1.7, .05, .8), wood, -4.4, .76, -4.9); add(B(1.6, .66, .04), mat('#7c6046', .7), -4.4, .4, -4.55);
  [-5.2, -3.6].forEach(x => add(B(.05, .74, .76), mat('#7c6046', .7), x, .37, -4.9));
  add(B(.36, .02, .25), mat('#2d3135', .4, .5), -4.2, .8, -4.85); const scr = add(B(.36, .24, .015), new THREE.MeshStandardMaterial({ color: '#1a1f24', emissive: '#4c7fb8', emissiveIntensity: .5 }), -4.2, .92, -4.97); scr.rotation.x = -.25;
  add(B(.24, .03, .3), mat('#f4f4f0', .8), -4.75, .79, -4.8);
  // plantes
  function plant(x, z) { add(new THREE.CylinderGeometry(.22, .17, .45, 20), mat('#e6e2da', .6), x, .225, z); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, r = .14 + rnd() * .12; const l = add(new THREE.SphereGeometry(.16 + rnd() * .08, 12, 10), mat(['#3f7a46', '#4f8f50', '#346b3d'][i % 3], .8), x + Math.cos(a) * r, .62 + rnd() * .55, z + Math.sin(a) * r); l.scale.y = 1.4; } }
  plant(-7.4, 6.0); plant(7.4, -6.0); plant(-7.4, -6.0);
  add(new THREE.CylinderGeometry(.18, .15, .5, 18), mat('#4a5056', .6, .2), 7.6, .25, .2);

  /* ---------- tables et chaises ---------- */
  const lam = mat('#efece6', .45), leg = mat('#6b7178', .35, .7), plastic = mat('#2a2e33', .6);
  ROWS.forEach(r => TABLES.forEach(c => {
    add(B(2.7, .04, .7), lam, c, .74, r); add(B(2.7, .02, .7), mat('#cfccc5', .5), c, .715, r, proc, false);
    [[-1.3, -.3], [1.3, -.3], [-1.3, .3], [1.3, .3]].forEach(([dx, dz]) => add(new THREE.CylinderGeometry(.022, .022, .72, 8), leg, c + dx, .36, r + dz));
    add(B(2.6, .03, .03), leg, c, .12, r - .3);
    const k = rnd(); if (k < .6) add(B(.3, .02, .22), mat(['#2c5aa0', '#c0392b', '#f0f0ea', '#e2b33d'][Math.floor(rnd() * 4)], .7), c - .6 + rnd() * 1.2, .77, r - .05, proc, false);
    if (k < .35) { add(B(.33, .015, .23), mat('#3a3f45', .3, .6), c + .5, .77, r + .05, proc, false); const s = add(B(.33, .22, .01), new THREE.MeshStandardMaterial({ color: '#16191c', emissive: '#6aa0d8', emissiveIntensity: .35 }), c + .5, .87, r - .07, proc, false); s.rotation.x = -.3; }
  }));
  SEATS.forEach(s => {
    const z = s.z + .06;
    add(B(.44, .05, .42), plastic, s.x, .46, z); add(B(.42, .34, .04), plastic, s.x, .78, z + .22).rotation.x = -.1;
    [[-.19, -.17], [.19, -.17], [-.19, .17], [.19, .17]].forEach(([dx, dz]) => add(B(.025, .44, .025), leg, s.x + dx, .22, z + dz, proc, false));
  });

  /* ---------- marquages au sol ---------- */
  const zoneMeshes = opts.corners.map((C, i) => {
    const t = tex(512, 512, (g, w, h) => { g.fillStyle = C.color + '55'; g.strokeStyle = C.color; g.lineWidth = 18; g.beginPath(); g.roundRect ? g.roundRect(14, 14, w - 28, h - 28, 40) : g.rect(14, 14, w - 28, h - 28); g.fill(); g.stroke(); g.fillStyle = C.color; g.font = '800 300px Barlow, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(C.l, w / 2, h / 2 + 20); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: .7 }));
    m.rotation.x = -Math.PI / 2; m.position.set(ZONES[i].x, .012, ZONES[i].z); m.receiveShadow = true; m.visible = false; scene.add(m); return m;
  });
  /* graduation de la ligne humaine : de 0 à max (100 par défaut, 10 pour les petits nombres) */
  const drawLine = (g, w, max) => {
    g.clearRect(0, 0, w, 128); const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#6fc4f0'); gr.addColorStop(1, '#ffd34d'); g.fillStyle = gr; g.fillRect(0, 20, w, 50); g.fillStyle = '#111';
    const step = max > 20 ? max / 20 : 1, long = max > 20 ? max / 4 : 5, lab = max > 20 ? max / 4 : 1, X = v => 24 + v / max * (w - 48);
    const on = (v, k) => Math.abs(v / k - Math.round(v / k)) < 1e-6;
    for (let v = 0; v <= max + 1e-6; v += step) g.fillRect(X(v) - 3, 20, 6, on(v, long) ? 50 : 22);
    g.font = '700 46px Arial'; g.textAlign = 'center'; for (let v = 0; v <= max + 1e-6; v += lab) g.fillText(Math.round(v), X(v), 118);
  };
  let lineMax = 100;
  const lineT = tex(2048, 128, (g, w) => drawLine(g, w, lineMax));
  const lineMesh = new THREE.Mesh(new THREE.PlaneGeometry(10.5, .66), new THREE.MeshStandardMaterial({ map: lineT, transparent: true, depthWrite: false }));
  lineMesh.rotation.x = -Math.PI / 2; lineMesh.rotation.z = Math.PI; lineMesh.position.set(0, .013, LINE_Z + .1); lineMesh.visible = false; scene.add(lineMesh);
  const flag = new THREE.Group(); flag.visible = false; scene.add(flag);
  add(new THREE.CylinderGeometry(.025, .025, 2.4, 10), mat('#3a3a3a', .4, .6), 0, 1.2, 0, flag);
  const flagC = document.createElement('canvas'); flagC.width = 256; flagC.height = 160; const flagT = new THREE.CanvasTexture(flagC); flagT.colorSpace = THREE.SRGBColorSpace;
  const flagM = add(new THREE.PlaneGeometry(.8, .5), new THREE.MeshStandardMaterial({ map: flagT, side: THREE.DoubleSide }), .42, 2.1, 0, flag); flag.rotation.y = Math.PI; flagM.castShadow = true;

  proc.traverse(o => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && !o.material.emissiveMap) o.material.envMapIntensity = .35; });
  /* fusion du décor statique : des centaines d'objets deviennent quelques dizaines d'appels de dessin */
  (function mergeStatic() {
    const skip = new Set([skyM, lineMesh, ...zoneMeshes, ...fxObjects]);
    const groups = new Map(), victims = [];
    const hex = c => c ? c.getHexString() : '';
    proc.children.forEach(o => {
      if (!o.isMesh || o.isSkinnedMesh || skip.has(o) || Array.isArray(o.material) || !o.material.isMeshStandardMaterial || !o.geometry.index) return;
      const m = o.material;
      const key = [m.type, hex(m.color), m.roughness, m.metalness, m.map && m.map.uuid, hex(m.emissive), m.emissiveIntensity, m.emissiveMap && m.emissiveMap.uuid, m.transparent, m.opacity, m.side, m.clearcoat || 0, o.castShadow].join('|');
      if (!groups.has(key)) groups.set(key, { mat: m, cast: o.castShadow, geos: [] });
      o.updateWorldMatrix(true, false);
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld); g.clearGroups();
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      if (!g.attributes.uv) return;
      groups.get(key).geos.push(g); victims.push(o);
    });
    victims.forEach(o => proc.remove(o));
    groups.forEach(({ mat, cast, geos }) => {
      if (!geos.length) return;
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (!merged) return;
      const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; proc.add(mesh);
    });
  })();
  try { scene.environment = pmrem.fromScene(scene, 0.02, 0.1, 60).texture; } catch (e) { }
  /* ---------- personnages réalistes (modèles glTF animés) ---------- */
  const people = new Map(); let compiledOnce = false;
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const base = opts.assets || './assets/';
  const modelCache = {}, clips = {}; let charEnv = .35;
  /* progression du chargement (écran d'attente) */
  let loadN = 0, loadDone = 0;
  const track = p => { loadN++; p.then(() => loadDone++, () => loadDone++); return p; };
  /* peau, tissus, chaussures, yeux : la texture « Glossiness » des personnages (canal vert = brillance) donne la rugosité
     de chaque zone : peau légèrement satinée, yeux et lèvres humides, cuir brillant, tissus mats (au lieu d'une valeur unique) */
  const GLOSS = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;\n#ifdef USE_ROUGHNESSMAP\n\troughnessFactor *= clamp( 1. - texture2D( roughnessMap, vRoughnessMapUv ).g, .34, 1. );\n#endif'); };
  const GLOSS_KEY = () => 'gloss-v1';
  /* visage animé : chaque sommet du visage reçoit trois déplacements précalculés (mâchoire ouverte, sourire, sourcils levés),
     dosés par personnage avec un uniforme vec3 (aucune recompilation) ; la fente des lèvres s'assombrit quand la bouche s'ouvre */
  const FACE = (sh, m) => {
    sh.uniforms.uFace = m.userData.face && m.userData.face.value && m.userData.face.value.isVector3 ? m.userData.face : (m.userData.face = { value: new THREE.Vector3() });
    sh.vertexShader = 'uniform vec3 uFace;\nattribute vec3 aJaw;\nattribute vec3 aSmile;\nattribute vec4 aBrow;\nvarying float vSlit;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed += uFace.x * aJaw + max( uFace.y, 0. ) * aSmile + min( uFace.y, 0. ) * .6 * vec3( aSmile.x * .3, -aSmile.y, aSmile.z ) + uFace.z * aBrow.xyz;\n\tvSlit = aBrow.w * clamp( uFace.x * 2.2, 0., 1. );');
    sh.fragmentShader = 'varying float vSlit;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n\tdiffuseColor.rgb = mix( diffuseColor.rgb, vec3( .09, .035, .03 ), vSlit );');
  };
  const GLOSSF = function (sh) { GLOSS(sh); FACE(sh, this); };
  const GLOSSF_KEY = () => 'gloss-face-v1';
  /* repères du visage trouvés dans l'espace de l'os de la tête (Mixamo : y vers le haut, z vers l'avant, en cm) :
     pointe du nez, base du nez, menton → ligne de la bouche, commissures, sourcils */
  function rigFace(n) {
    const geo = n.geometry; if (geo.attributes.aJaw || !n.skeleton) return;
    const sk = n.skeleton, hi = sk.bones.findIndex(b => /Head$/.test(b.name)), N = geo.attributes.position.count;
    const jaw = new Float32Array(N * 3), smile = new Float32Array(N * 3), brow = new Float32Array(N * 4);
    const put = () => { geo.setAttribute('aJaw', new THREE.BufferAttribute(jaw, 3)); geo.setAttribute('aSmile', new THREE.BufferAttribute(smile, 3)); geo.setAttribute('aBrow', new THREE.BufferAttribute(brow, 4)); };
    if (hi < 0) return put();
    const M = new THREE.Matrix4().multiplyMatrices(sk.boneInverses[hi], n.bindMatrix), Mi = M.clone().invert();
    const P = geo.attributes.position, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight, v = new THREE.Vector3();
    const hp = new Float32Array(N * 3), hw = new Float32Array(N); let nh = 0, xmin = 1e9, xmax = -1e9;
    for (let i = 0; i < N; i++) {
      let w = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === hi) w += SW.getComponent(i, k);
      hw[i] = w; if (w < .3) continue; v.fromBufferAttribute(P, i).applyMatrix4(M); hp[i * 3] = v.x; hp[i * 3 + 1] = v.y; hp[i * 3 + 2] = v.z;
      if (w > .5) { nh++; xmin = Math.min(xmin, v.x); xmax = Math.max(xmax, v.x); }
    }
    if (nh < 200) return put();
    const sc = (xmax - xmin) / 17.6;                    // échelle : largeur de tête de référence 17,6 cm
    const BIN = .5 * sc, y0 = -6 * sc, NB = 60, prof = new Float32Array(NB).fill(-1e9);
    for (let i = 0; i < N; i++) if (hw[i] > .5 && Math.abs(hp[i * 3]) < .8 * sc) { const b = Math.floor((hp[i * 3 + 1] - y0) / BIN); if (b >= 0 && b < NB) prof[b] = Math.max(prof[b], hp[i * 3 + 2]); }
    const Y = b => y0 + (b + .5) * BIN;
    let nb = -1; for (let b = 0; b < NB; b++) if (Y(b) > 0 && Y(b) < 11 * sc && (nb < 0 || prof[b] > prof[nb])) nb = b;
    if (nb < 0) return put();
    const zN = prof[nb]; let sb = nb; while (sb > 0 && !(prof[sb] > -1e8 && prof[sb] < zN - .6 * sc)) sb--;
    let cb = sb; while (cb > 0 && (prof[cb - 1] < -1e8 || prof[cb - 1] >= zN - 4.5 * sc)) cb--;
    const ySub = Y(sb) + .25 * sc, yChin = Y(cb) - .25 * sc; let yM = ySub - (ySub - yChin) * .36;
    { /* ligne des lèvres : le creux le plus marqué du profil entre la lèvre inférieure et la lèvre supérieure */
      const B2 = .25 * sc, lo = yChin + (ySub - yChin) * .3, n2 = Math.ceil((ySub - lo) / B2), pz = new Float32Array(n2).fill(NaN);
      for (let i = 0; i < N; i++) if (hw[i] > .5 && Math.abs(hp[i * 3]) < .6 * sc) { const b = Math.floor((hp[i * 3 + 1] - lo) / B2); if (b >= 0 && b < n2 && hp[i * 3 + 2] > zN - 4 * sc) pz[b] = Math.max(isNaN(pz[b]) ? -1e9 : pz[b], hp[i * 3 + 2]); }
      /* lèvre inférieure et lèvre supérieure = les deux bosses les plus saillantes ; la ligne des lèvres est le creux entre elles */
      const hiY = ySub - (ySub - yChin) * .05, mx = [];
      for (let b = 1; b < n2 - 1; b++) { if (isNaN(pz[b]) || lo + (b + .5) * B2 > hiY) continue; let ok = true; for (let k = -2; k <= 2; k++) if (k && b + k >= 0 && b + k < n2 && pz[b + k] > pz[b]) ok = false; if (ok) mx.push(b); }
      mx.sort((p1, p2) => pz[p2] - pz[p1]);
      const b1 = mx[0], b2 = mx.find(b => Math.abs(b - (b1 ?? 0)) * B2 >= .5 * sc);
      if (b1 !== undefined && b2 !== undefined) { let bm = -1; for (let b = Math.min(b1, b2) + 1; b < Math.max(b1, b2); b++) if (!isNaN(pz[b]) && (bm < 0 || pz[b] < pz[bm])) bm = b; if (bm >= 0) yM = lo + (bm + .5) * B2; }
    }
    let zM = -1e9; for (let b = 0; b < NB; b++) if (Math.abs(Y(b) - yM) < .6 * sc) zM = Math.max(zM, prof[b]);
    const piv = new THREE.Vector3(0, yM + .8 * sc, zM - 8.5 * sc), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), .2);
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const M3 = new THREE.Matrix3().setFromMatrix4(Mi), d = new THREE.Vector3(), p = new THREE.Vector3(), yB = yM + 8.4 * sc, xc = 2.5 * sc;
    for (let i = 0; i < N; i++) {
      if (hw[i] < .3) continue;
      const x = hp[i * 3], y = hp[i * 3 + 1], z = hp[i * 3 + 2], ax = Math.abs(x), w = Math.min(1, hw[i] * 1.4);
      const front = ss(piv.z + 1 * sc, piv.z + 5 * sc, z);
      /* mâchoire : tout ce qui est sous la ligne des lèvres pivote autour de l'articulation (devant l'oreille) */
      const kj = ss(yM + .12 * sc, yM - .4 * sc, y) * front * (1 - ss(5.5 * sc, 7.5 * sc, ax)) * ss(yChin - 4 * sc, yChin, y) * w;
      if (kj > 0) { p.set(x, y, z).sub(piv).applyQuaternion(q).add(piv).sub(v.set(x, y, z)).multiplyScalar(kj); d.copy(p).applyMatrix3(M3); jaw[i * 3] = d.x; jaw[i * 3 + 1] = d.y; jaw[i * 3 + 2] = d.z; }
      /* fente des lèvres : bande fine au milieu de la bouche (assombrie quand elle s'ouvre) */
      brow[i * 4 + 3] = .85 * (1 - ss(.12 * sc, .42 * sc, Math.abs(y - yM))) * (1 - ss(xc * .8, xc * 1.05, ax)) * ss(zM - 1.6 * sc, zM - .5 * sc, z) * w;
      /* sourire : commissures qui remontent et s'étirent */
      const dc = Math.hypot((ax - xc) / (1.6 * sc), (y - yM) / (1.3 * sc)), ks = Math.exp(-dc * dc * 1.6) * front * w;
      if (ks > .01) { p.set(Math.sign(x) * .32 * sc, .42 * sc, -.18 * sc).multiplyScalar(ks).applyMatrix3(M3); smile[i * 3] = p.x; smile[i * 3 + 1] = p.y; smile[i * 3 + 2] = p.z; }
      /* sourcils : bande au-dessus des yeux qui monte */
      const kb = ss(yB - .9 * sc, yB + .2 * sc, y) * (1 - ss(yB + 2.4 * sc, yB + 4.5 * sc, y)) * (1 - ss(5 * sc, 7 * sc, ax)) * ss(zM - 4 * sc, zM - 1 * sc, z) * w;
      if (kb > .01) { p.set(0, .5 * sc, .05 * sc).multiplyScalar(kb).applyMatrix3(M3); brow[i * 4] = p.x; brow[i * 4 + 1] = p.y; brow[i * 4 + 2] = p.z; }
    }
    put(); geo.userData.faceRig = { yM, yChin, ySub, zM, sc };
  }
  /* profs (gros plans) : peau translucide (la lumière « déborde » en rouge dans l'ombre, comme une vraie peau),
     lumière de portrait douce qui suit la caméra et liseré de contre-jour. Uniforme partagé : aucune recompilation. */
  const profLight = { value: .4 };
  const SSS_PARS = THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
    'vec3 wr = skinK * vec3( .62, .3, .2 );\n\tvec3 dif = clamp( ( dot( geometryNormal, directLight.direction ) + wr ) / ( 1. + wr ), 0., 1. );\n\treflectedLight.directDiffuse += mix( irradiance, dif * directLight.color, skinK ) * BRDF_Lambert( material.diffuseColor );');
  const PROF = body => function (sh) {
    sh.uniforms.profLight = profLight;
    if (body) { GLOSS(sh); FACE(sh, this); }
    sh.fragmentShader = 'uniform float profLight;\nfloat skinK = 0.;\n' + sh.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', SSS_PARS)
      .replace('#include <lights_fragment_begin>', (body ? '#ifdef USE_ROUGHNESSMAP\n\tskinK = smoothstep( .35, .8, texture2D( roughnessMap, vRoughnessMapUv ).b );\n\tdiffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( .3, .59, .11 ) ) ) * vec3( 1.06, .98, .94 ), .14 * skinK );\n#endif\n' : '') + '#include <lights_fragment_begin>')
      .replace('#include <opaque_fragment>', `{ vec3 nv = normalize( normal ), vv = normalize( vViewPosition );
	float key = clamp( dot( nv, normalize( vec3( .45, .35, 1. ) ) ) * .7 + .3, 0., 1. );
	float rim = pow( 1. - clamp( dot( nv, vv ), 0., 1. ), 3. ) * clamp( dot( nv, normalize( vec3( -.55, .8, -.1 ) ) ) + .25, 0., 1. );
	outgoingLight += profLight * ( diffuseColor.rgb * key * vec3( 1., .93, .86 ) * ( .32 + .2 * skinK ) + rim * vec3( .85, .9, 1. ) * ${body ? '.55' : '.18'} * ( 1. - .5 * skinK ) ); }
#include <opaque_fragment>`);
  };
  const PROF_KEY = [() => 'prof-v2', () => 'prof-v1b'];
  /* personnage en un minimum de pièces : tous ses maillages sont ramenés au repère d'un même squelette, puis fusionnés
     par matériau (corps, yeux, dents, chaussures → un seul maillage ; mèches → un autre). Moins d'appels de dessin et,
     surtout, UN seul squelette à calculer et à envoyer à la carte graphique par personnage (au lieu de 2 à 10) :
     c'était le premier poste de calcul du processeur, sur ordinateur comme sur téléphone. */
  const near6 = (a, b) => { const x = a.elements, y = b.elements; let m = 1; for (let i = 0; i < 16; i++) m = Math.max(m, Math.abs(y[i])); for (let i = 0; i < 16; i++) if (Math.abs(x[i] - y[i]) > 1e-4 * m) return false; return true; };
  function floatGeo(src, keep) {          // copie en flottants (les fichiers sont quantifiés : entiers normalisés)
    const g = new THREE.BufferGeometry();
    for (const k of keep) {
      const at = src.attributes[k], n = at.count, s = at.itemSize, get = [at.getX, at.getY, at.getZ, at.getW];
      const arr = k === 'skinIndex' ? new Uint16Array(n * s) : new Float32Array(n * s);
      for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) arr[i * s + c] = get[c].call(at, i);
      g.setAttribute(k, new THREE.BufferAttribute(arr, s));
    }
    if (src.index) g.setIndex(Array.from(src.index.array));
    return g;
  }
  function unifyChar(root) {
    const list = []; root.traverse(n => { if (n.isSkinnedMesh && !Array.isArray(n.material) && !n.geometry.morphAttributes.position) list.push(n); });
    if (list.length < 2) return;
    const ref = list.reduce((a, b) => b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a);
    const S = ref.skeleton, idx = new Map(S.bones.map((b, i) => [b, i])), bindRi = ref.bindMatrix.clone().invert();
    const keys = list.map(n => Object.keys(n.geometry.attributes)).reduce((a, b) => a.filter(k => b.includes(k)));
    if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].every(k => keys.includes(k))) return;
    const ok = [], t = new THREE.Matrix4();
    for (const n of list) {
      const map = n.skeleton.bones.map(b => idx.has(b) ? idx.get(b) : -1);
      if (map.includes(-1)) continue;
      const D = S.boneInverses[map[0]].clone().invert().multiply(n.skeleton.boneInverses[0]);
      if (!map.every((j, i) => near6(t.multiplyMatrices(S.boneInverses[j], D), n.skeleton.boneInverses[i]))) continue;
      const g = floatGeo(n.geometry, keys);
      g.applyMatrix4(bindRi.clone().multiply(D).multiply(n.bindMatrix));
      const si = g.attributes.skinIndex.array; for (let i = 0; i < si.length; i++) si[i] = map[si[i]];
      n.geometry = g; n.bind(S, ref.bindMatrix); ok.push(n);
    }
    const byMat = new Map(); ok.forEach(n => { if (!byMat.has(n.material)) byMat.set(n.material, []); byMat.get(n.material).push(n); });
    byMat.forEach(ms => {
      if (ms.length < 2) return;
      const geo = mergeGeometries(ms.map(n => n.geometry), false); if (!geo) return;
      const a = ms[0], m = new THREE.SkinnedMesh(geo, a.material); m.name = a.name;
      a.parent.add(m); m.bind(S, ref.bindMatrix); ms.forEach(n => n.parent.remove(n));
    });
  }
  /* copie d'un personnage : tous ses maillages gardent UN squelette commun (la copie standard en crée un par maillage) */
  function cloneChar(src) {
    const c = src.clone(), lookup = new Map(), sks = new Map();
    const walk = (a, b) => { lookup.set(a, b); for (let i = 0; i < a.children.length; i++) walk(a.children[i], b.children[i]); };
    walk(src, c);
    src.traverse(s => {
      if (!s.isSkinnedMesh) return;
      let sk = sks.get(s.skeleton);
      if (!sk) { sk = s.skeleton.clone(); sk.bones = s.skeleton.bones.map(b => lookup.get(b)); sks.set(s.skeleton, sk); }
      lookup.get(s).bind(sk, s.bindMatrix);
    });
    return c;
  }
  const loadModel = name => modelCache[name] || (modelCache[name] = track(loader.loadAsync(base + name + '.glb' + BUST)).then(g => {
    try { unifyChar(g.scene); } catch (e) { console.warn('fusion des maillages', name, e); }
    /* sphère englobante calculée une fois par modèle (pose de référence, élargie pour les poses assis, debout, bras levés) :
       chaque copie en hérite, au lieu de recalculer tous ses sommets animés à sa première image (à-coup à l'arrivée d'un joueur) */
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(n => { if (n.isSkinnedMesh) { n.computeBoundingSphere(); n.boundingSphere.radius *= 1.35; } });
    g.scene.traverse(n => { if (n.isMesh) { const ms = Array.isArray(n.material) ? n.material : [n.material]; ms.forEach(m => { [m.map, m.normalMap].forEach(t => { if (t) t.anisotropy = Math.min(LITE ? 4 : 8, renderer.capabilities.getMaxAnisotropy()); });   /* visages nets même de biais */
      if (/^acc_/.test(m.name)) return;   /* bijoux : matériaux d'origine (nacre, argent) */
      m.metalness = 0; m.metalnessMap = null;
      /* corps marqué « transparent » (Ben) : l'intérieur des yeux et de la bouche passait devant le visage → corps opaque, cornée découpée */
      if (/_body$/.test(m.name) && m.transparent) { m.transparent = false; m.depthWrite = true; m.alphaTest = .5; }
      const prof = /^(joe|louise)/.test(name);
      if (m.roughnessMap && /_body$/.test(m.name)) { m.roughness = 1; m.onBeforeCompile = prof ? PROF(true) : GLOSSF; m.customProgramCacheKey = prof ? PROF_KEY[0] : GLOSSF_KEY; if (n.isSkinnedMesh) rigFace(n); }
      else { m.roughnessMap = null; m.roughness = /hair|eye|lash/i.test(m.name) ? .55 : .78; if (prof) { m.onBeforeCompile = PROF(false); m.customProgramCacheKey = PROF_KEY[1]; } }
      m.envMapIntensity = charEnv;
      /* cheveux et cils : bords de mèches adoucis par l'anticrénelage (alpha-to-coverage) au lieu d'un découpage net */
      if (/lash|hair/i.test(m.name)) { m.alphaTest = .2; m.alphaToCoverage = true; m.transparent = false; m.depthWrite = true; }
      m.needsUpdate = true; }); } });
    return g;
  }));
  /* tenues des étudiants : textures de variante (assets/var), chargées une fois, décodées hors du fil principal */
  const varBase = opts.varAssets || base + 'var/', varTex = {}, varMats = new Map();
  const loadVar = name => varTex[name] || (varTex[name] = track(new THREE.TextureLoader().loadAsync(varBase + name + (LITE ? '_m' : '') + '.webp' + BUST)).then(async t => {
    /* décodage en avance, mais jamais bloquant : dans un onglet ou une appli en arrière-plan, decode() n'aboutit pas
       (la salle restait alors indéfiniment « en chargement ») */
    try { if (t.image && t.image.decode && !document.hidden) await Promise.race([t.image.decode(), new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(LITE ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
    try { renderer.initTexture(t); } catch (e) { }                // envoyée à la carte graphique tout de suite, pas en pleine image
    return t;
  }));
  /* même shader que le matériau d'origine (seule la texture change) : aucune recompilation */
  function varMat(m, t) {
    const k = m.uuid + '|' + t.uuid; let c = varMats.get(k);
    if (!c) { c = m.clone(); c.map = t; if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; } varMats.set(k, c); }
    return c;
  }
  /* démarche : vrais cycles Mixamo (X Bot des exemples three.js) — marche (un pas gauche + un pas droit en 0,97 s)
     et course (0,70 s), rotations seulement, adaptés au squelette de chaque personnage au chargement. Le bassin
     (balancement, rebond de la course) est appliqué par le code en fraction de la hauteur de hanche, et les pieds
     sont ramenés au sol : chaque personnage garde ses proportions. La tristesse est une posture (pas de fichier). */
  const ANIMS = { idle: 'anim_idle', walk: 'anim_walk', run: 'anim_run', cheer: 'anim_celebrating' };
  /* kw, kr : vitesse naturelle d'un cycle (× hauteur de hanche), calée au banc de mesure (pieds posés sans glisser).
     vFull : en dessous, on fait des pas plus courts (comme en vrai) au lieu d'une marche au ralenti.
     run0 → run1 : passage progressif de la marche à la course. acc / dec / brake : démarrer, ralentir, freiner avant
     un virage ou l'arrivée (m/s²). turnR : rayon des virages (m). aLat : accélération de côté tolérée dans un virage. */
  const GAIT = { kw: 1.65, kr: 3.55, vFull: .95, run0: 1.85, run1: 2.35, acc: 1.8, dec: 4.5, brake: 1.6, turnR: .42, aLat: 3, runOff: .084 };
  /* décalage avant-arrière du bassin au fil du pas (mesuré : le pied posé ne glisse plus quand le corps accélère et
     ralentit un peu à chaque pas, comme en vrai), en fraction de la hauteur de hanche */
  const DZ_W = [-.0208, -.0219, -.0227, -.0215, -.0154, -.0057, .0031, .011, .0179, .0201, .0151, .0073, .0006, -.0036, -.005, -.0038, .0001, .0041, .0083, .0125, .0169, .0119, .0017, -.0101];
  const SW_W = [-.021, -.0185, -.0155, -.0123, -.0093, -.005, -.0008, .0041, .0102, .0176, .0226, .024, .0229, .0206, .0165, .0123, .0079, .0038, -.0004, -.0057, -.0122, -.018, -.0214, -.0222];
  const BOB_R = [-.1023, -.0875, -.071, -.0564, -.044, -.035, -.0326, -.0411, -.061, -.0845, -.1053, -.1155, -.1141, -.0992, -.0731, -.0458, -.0276, -.0279, -.0394, -.0555, -.0741, -.0925, -.1059, -.1098];
  const SW_R = [-.0084, -.0089, -.0085, -.007, -.0053, -.0047, -.0056, -.0067, -.0058, -.0015, .0041, .0093, .0129, .0145, .0139, .0116, .0088, .0072, .0063, .0041, -.0006, -.0065, -.0111, -.0121];
  /* la marche et la course viennent d'un autre squelette (X Bot : axes des os alignés sur le monde ; nos personnages :
     axes Mixamo, os le long de l'axe Y). Les deux sont en T au repos : on exprime chaque rotation dans les axes de ce
     personnage (R = repos(parent)⁻¹ · R_xbot · repos(os)), une fois par modèle. */
  const rtCache = new Map(), rq = new THREE.Quaternion();
  function retarget(key, m) {
    if (rtCache.has(key)) return rtCache.get(key);
    m.updateMatrixWorld(true);
    const inv = m.getWorldQuaternion(new THREE.Quaternion()).invert(), W = {}, out = {};
    m.traverse(n => { if (n.isBone && n.parent) W[n.name] = { b: inv.clone().multiply(n.getWorldQuaternion(new THREE.Quaternion())), p: inv.clone().multiply(n.parent.getWorldQuaternion(new THREE.Quaternion())).invert() }; });
    for (const k of ['walk', 'run']) {
      const c = clips[k]; if (!c) continue;
      const tracks = [];
      for (const t of c.tracks) {
        const w = W[t.name.split('.')[0]]; if (!w || !t.name.endsWith('.quaternion')) continue;
        const v = Float32Array.from(t.values);
        for (let i = 0; i < v.length; i += 4) { rq.fromArray(v, i); rq.premultiply(w.p).multiply(w.b).toArray(v, i); }
        tracks.push(new THREE.QuaternionKeyframeTrack(t.name, Float32Array.from(t.times), v));
      }
      out[k] = new THREE.AnimationClip(k, c.duration, tracks);
    }
    rtCache.set(key, out); return out;
  }
  const prof = (P, ph) => { const n = P.length, f = (ph - Math.floor(ph)) * n, i = Math.floor(f), u = f - i; return P[i % n] + (P[(i + 1) % n] - P[i % n]) * u; };
  const sstep = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const animsReady = Promise.all(Object.entries(ANIMS).map(([k, f]) => track(loader.loadAsync(base + f + '.glb')).then(g => {
    const c = g.animations[0];
    c.tracks = c.tracks.filter(t => !t.name.endsWith('.scale') && (!t.name.endsWith('.position') || t.name === 'Hips.position'));
    const hp = c.tracks.find(t => t.name === 'Hips.position');
    if (hp) { const v = hp.values, x0 = v[0], z0 = v[2]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; } }
    clips[k] = c;
  })));
  /* ---------- salle précalculée (Blender + Cycles) : géométrie détaillée, éclairage global en lightmap ----------
     Tout l'éclairage de la salle (plafonniers, ciel, rebonds de lumière, y compris ceux du soleil) est
     précalculé dans une texture ; seul le soleil direct reste en temps réel (ombres des personnages).
     En cas d'échec de chargement, le décor procédural reste affiché : le jeu fonctionne toujours. */
  let roomOn = false, useAO = true, roomSunBaked = false;
  const BUST = '?v=23';                                   // nouvelle version des fichiers : pas de mélange avec un cache ancien
  const ROOMURL = opts.room === false ? null : (opts.room || base + (LITE ? 'room_m.glb' : 'room.glb'));
  const killIBLDiffuse = THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '');
  const NODIRECT = '#include <lights_fragment_end>\n\treflectedLight.directDiffuse = vec3( 0. ); reflectedLight.directSpecular = vec3( 0. );';
  function installRoom(g, lm, skyT, meta) {
    lm.flipY = false; lm.channel = 1; lm.colorSpace = THREE.SRGBColorSpace; lm.anisotropy = 4; lm.needsUpdate = true;
    /* téléphone : lightmap qui contient aussi le soleil direct et ses ombres (pas de carte d'ombres en temps réel) */
    const sunBaked = LITE && !!meta.lightMapIntensityMobile;
    const LMI = (sunBaked ? meta.lightMapIntensityMobile : meta.lightMapIntensity) * (meta.gain || 1);
    boardT.flipY = false; boardT.needsUpdate = true; scrT.flipY = false; scrT.needsUpdate = true;
    const scrMat = new THREE.MeshStandardMaterial({ map: scrT, emissive: '#ffffff', emissiveMap: scrT, emissiveIntensity: .6, roughness: .9 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: '#e8f2f6', roughness: .02, metalness: 0, transparent: true, opacity: .07, depthWrite: false, envMapIntensity: 1.6 });
    const lit = new Set(), lmMats = new Set();
    g.scene.traverse(o => { if (o.isMesh && o.geometry.attributes.uv1) lmMats.add(o.material); });
    /* petits objets et surfaces plaquées : inutiles dans la passe d'ombre du soleil (plus léger, rendu identique) */
    const NOCAST = /^(floor|ceiling|board|cork|poster|poster2|sheet\d|clock|base|edge|laptop_s|laptop_k|books|bottle_[sbk]|phone|cup|sleeve|paper|marker_[brkg]|pot|soil|leaf|plastic_k|fabric_k|bag\d|tbar|fixture|darkglass|alu|chrome|red)$/;
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material, n = m.name || '';
      o.castShadow = !NOCAST.test(n); o.receiveShadow = true; o.matrixAutoUpdate = false; o.updateMatrix();
      if (n === 'screen') { o.material = scrMat; o.castShadow = false; return; }
      if (n === 'glass') { o.material = glassMat; o.castShadow = false; o.renderOrder = 2; return; }
      if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0 && m.emissiveIntensity > 0) { o.castShadow = false; m.toneMapped = true; return; }
      if (LITE && m.clearcoat) { m.clearcoat = 0; m.needsUpdate = true; }   // téléphone : une couche de vernis en moins à calculer
      if (!o.geometry.attributes.uv1) {                 // pièces fines : éclairées par les reflets de la salle
        if (sunBaked && !lmMats.has(m) && !lit.has(m)) { lit.add(m); m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', NODIRECT); }; m.customProgramCacheKey = () => 'nodirect'; m.needsUpdate = true; }
        return;
      }
      if (n === 'board') m.map = boardT;
      if (lit.has(m)) return; lit.add(m);
      m.lightMap = lm; m.lightMapIntensity = LMI; m.envMapIntensity = meta.envIntensity ?? 1;
      m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', killIBLDiffuse); if (sunBaked) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', NODIRECT); };
      m.customProgramCacheKey = () => sunBaked ? 'lightmapped-sun' : 'lightmapped';
      m.needsUpdate = true;
    });
    scene.remove(proc); proc.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    scene.remove(dust); fxObjects.splice(fxObjects.indexOf(dust), 1);      // rendu photo : pas de particules
    scene.remove(skyM);
    g.scene.name = 'room'; scene.add(g.scene);
    skyT.colorSpace = THREE.SRGBColorSpace; skyT.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = skyT; scene.backgroundIntensity = meta.skyIntensity ?? 1.5;
    useAO = false; if (gtao) gtao.enabled = false;
    charEnv = meta.charEnv ?? 1; Object.values(modelCache).forEach(p => p.then(m => m.scene.traverse(n => { if (n.isMesh) (Array.isArray(n.material) ? n.material : [n.material]).forEach(x => x.envMapIntensity = charEnv); })).catch(() => { }));
    roomOn = true; roomSunBaked = sunBaked; renderer.shadowMap.needsUpdate = true;
    try { captureEnv(); } catch (e) { console.warn('capture des reflets impossible, reflets génériques conservés', e); }
  }
  /* reflets et lumière ambiante des personnages : capture de la salle elle-même (cube 360° au centre) */
  function captureEnv() {
    const rt = new THREE.WebGLCubeRenderTarget(LITE ? 128 : 256, { type: THREE.HalfFloatType });
    const cc = new THREE.CubeCamera(.05, 40, rt); cc.position.set(0, 1.35, .3); scene.add(cc);
    const hidden = [];
    people.forEach(a => { if (a.root.visible) { a.root.visible = false; hidden.push(a.root); } });
    [...fxObjects, lineMesh, flag, ...zoneMeshes].forEach(o => { if (o.visible) { o.visible = false; hidden.push(o); } });
    renderer.shadowMap.needsUpdate = true; cc.update(renderer, scene);
    hidden.forEach(o => o.visible = true); scene.remove(cc);
    const old = scene.environment; scene.environment = pmrem.fromCubemap(rt.texture).texture; rt.dispose();
    if (old && old.dispose) old.dispose();
  }
  const roomReady = !ROOMURL ? Promise.resolve(false) : (async () => {
    const meta = await fetch(base + 'room.json' + BUST, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('room.json ' + r.status); return r.json(); });
    const tl = new THREE.TextureLoader();
    const [g, lm, skyT] = await Promise.all([track(loader.loadAsync(ROOMURL)), track(tl.loadAsync(base + (LITE ? meta.lightmapMobile : meta.lightmap) + BUST)), track(tl.loadAsync(base + (LITE ? meta.skyMobile : meta.sky)))]);
    installRoom(g, lm, skyT, meta); return true;
  })().catch(e => { console.warn('salle précalculée indisponible, décor simplifié conservé', e); return false; });
  /* compile d'avance les shaders des éléments qui n'apparaissent qu'en cours de partie (zones, ligne, drapeau) :
     pas d'à-coup la première fois qu'ils s'affichent */
  function warm() { const h = []; [...zoneMeshes, lineMesh, flag].forEach(o => { if (!o.visible) { o.visible = true; h.push(o); } }); try { renderer.compile(scene, camera); } catch (e) { } h.forEach(o => o.visible = false); }
  /* tout est prêt quand la salle, les animations et TOUS les personnages sont chargés, leurs textures envoyées
     à la carte graphique et leurs shaders compilés : rien ne se charge ni ne se compile ensuite pendant le jeu */
  const modelsReady = Promise.all([...(opts.preload || []).map(n => loadModel(n).catch(() => null)), ...(opts.preloadVar || []).map(n => loadVar(n).catch(() => null))]);
  async function warmGPU() {
    const ms = (await Promise.all(Object.values(modelCache).map(p => p.catch(() => null)))).filter(Boolean);
    const seen = new Set(), up = t => { if (t && t.isTexture && !seen.has(t)) { seen.add(t); try { renderer.initTexture(t); } catch (e) { } } };
    const textures = o => o.traverse(n => { if (n.material) (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => { for (const k in m) if (m[k] && m[k].isTexture) up(m[k]); }); });
    textures(scene); ms.forEach(g => textures(g.scene));
    for (const p of Object.values(varTex)) { const t = await p.catch(() => null); if (t) up(t); }
    const stage = new THREE.Group(), dir = new THREE.Vector3(); camera.updateMatrixWorld(); camera.getWorldDirection(dir);
    ms.forEach((g, i) => {
      const c = cloneChar(g.scene); c.traverse(n => { if (n.isMesh) { n.castShadow = !LITE; n.receiveShadow = true; n.frustumCulled = false; } });
      c.position.copy(camera.position).addScaledVector(dir, 4).add(new THREE.Vector3((i - ms.length / 2) * .45, -1.4, 0)); stage.add(c);
    });
    const lab = labelSprite('·', '#fff'); stage.add(lab);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.36, .5, 8), new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide })); stage.add(ring);
    lab.position.copy(camera.position).addScaledVector(dir, 4); ring.position.copy(lab.position);
    scene.add(stage);
    /* compilation des shaders en parallèle quand le navigateur le permet ; attente bornée (jamais de blocage) */
    try {
      const mats = renderer.compile(scene, camera), t0 = performance.now();
      await new Promise(res => { const chk = () => { mats.forEach(m => { const p = renderer.properties.get(m).currentProgram; if (!p || p.isReady()) mats.delete(m); }); if (!mats.size || performance.now() - t0 > 60000) res(); else setTimeout(chk, 16); }; chk(); });
    } catch (e) { }
    renderer.shadowMap.needsUpdate = true;
    try { if (dof) { dof.enabled = true; dof.uniforms.aperture.value = 8; } if (composer && hq) composer.render(0); else renderer.render(scene, camera); } catch (e) { }
    if (dof) { dof.enabled = false; dof.uniforms.aperture.value = 0; }
    scene.remove(stage); ring.geometry.dispose();
  }
  let readyAt = 0, settleRes = null, settleN = 0, lastFrame = 0;
  const settled = new Promise(r => { settleRes = r; });
  const ready = Promise.all([animsReady.catch(e => console.warn('animations', e)), roomReady, modelsReady]).then(async r => {
    try { await warmGPU(); } catch (e) { console.warn('préparation graphique', e); }
    warm(); readyAt = performance.now(); setTimeout(() => { if (settleRes) { settleRes(true); settleRes = null; } }, 7000); return r;
  });
  function labelSprite(text, color) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = '700 46px Barlow, Arial';
    const w = Math.ceil(g.measureText(text).width) + 74; c.width = w; c.height = 76;
    g.font = '700 46px Barlow, Arial'; g.fillStyle = 'rgba(12,16,18,.78)'; g.beginPath(); g.roundRect ? g.roundRect(0, 4, w, 68, 16) : g.rect(0, 4, w, 68); g.fill();
    g.fillStyle = color; g.beginPath(); g.arc(30, 38, 11, 0, 7); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 52, 40);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false }));
    const ls = opts.labelScale || .026; sp.scale.set(w / 76 * ls, ls, 1); sp.position.y = 1.98; sp.renderOrder = 10; return sp;
  }
  const discGeo = new THREE.RingGeometry(.24, .31, 40);
  const blobMat = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(.45, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false });
  })(), blobGeo = new THREE.PlaneGeometry(.8, .8).rotateX(-Math.PI / 2);
  /* ombres de contact et pastilles d'équipe : deux dessins pour toute la classe (au lieu de deux par personne) */
  const MAXP = 96, m4 = new THREE.Matrix4();
  const blobs = new THREE.InstancedMesh(blobGeo, blobMat, MAXP); blobs.renderOrder = 1; blobs.frustumCulled = false; blobs.count = 0; scene.add(blobs);
  const discs = new THREE.InstancedMesh(discGeo.clone().rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .7, depthWrite: false }), MAXP);
  discs.frustumCulled = false; discs.setColorAt(0, new THREE.Color('#fff')); discs.count = 0; scene.add(discs);
  function stepMarks() {
    let nb = 0, nd = 0;
    for (const a of people.values()) {
      if (!a.root.visible || nb >= MAXP) continue;
      const y = a.lift || 0, bs = 1 - (a.hopY || 0) * 1.6;
      blobs.setMatrixAt(nb++, m4.makeScale(bs, 1, bs).setPosition(a.x, .006 + y, a.z));
      if (a.discColor) { discs.setMatrixAt(nd, m4.makeTranslation(a.x, .015 + y, a.z)); discs.setColorAt(nd++, a.discColor); }
    }
    blobs.count = nb; discs.count = nd; blobs.instanceMatrix.needsUpdate = true; discs.instanceMatrix.needsUpdate = true; if (discs.instanceColor) discs.instanceColor.needsUpdate = true;
  }
  function addPerson(id, look, o = {}) {
    if (people.has(id)) return people.get(id);
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body); scene.add(root);
    const a = { slot: people.size % 3, gs: Math.random() * 6.28, fast: !!(o.fast || o.me), id, look, root, body, x: o.x ?? 0, z: o.z ?? 0, yaw: o.yaw ?? 0, tyaw: o.yaw ?? 0, path: [], spd: o.spd || (1.25 + Math.random() * .2), base: 0, sit: 0, sitting: false, walking: false, react: null, talk: 0, after: 'stand', faceYaw: null, bones: null, mixer: null, actions: null, cur: null };
    if (o.label) { a.label = labelSprite(o.label, o.color || '#fff'); a.label.visible = false; a.labelA = 0; root.add(a.label); }
    if (o.me) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(.36, .5, 48), new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = .02; ring.renderOrder = 4; root.add(ring); a.ring = ring;
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(.11, .22, 4), new THREE.MeshBasicMaterial({ color: '#ffd34d' }));
      arrow.rotation.x = Math.PI; arrow.position.y = 2.25; root.add(arrow); a.arrow = arrow;
    }
    if (o.color) a.discColor = new THREE.Color(o.color);
    Promise.all([loadModel(look.model || 'kate'), look.variant ? loadVar(look.variant).catch(() => null) : null, look.hair ? loadVar(look.hair).catch(() => null) : null, ready]).then(([g, vt, ht]) => {
      if (!people.has(id) || people.get(id) !== a) return;
      const m = cloneChar(g.scene); m.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true;
        if (vt && /_body$/.test(n.material.name)) n.material = varMat(n.material, vt);
        if (ht && /_hair$/.test(n.material.name)) n.material = varMat(n.material, ht); } });
      if (look.scale) m.scale.setScalar(look.scale);
      /* matériau de peau propre à ce personnage : son visage bouge sans entraîner les autres (même shader, pas de recompilation) */
      a.faceU = { value: new THREE.Vector3() };
      m.traverse(n => { if (n.isMesh && n.geometry && n.geometry.attributes.aJaw && /_body$/.test(n.material.name)) {
        const c = n.material.clone(); c.onBeforeCompile = n.material.onBeforeCompile; c.customProgramCacheKey = n.material.customProgramCacheKey; c.userData.face = a.faceU; n.material = c; } });
      if (!compiledOnce) { compiledOnce = true; setTimeout(() => { try { renderer.compile(scene, camera); } catch (e) { } }, 0); }
      const B = {}; m.traverse(n => { if (n.isBone) B[n.name] = n; });
      /* hauteur de hanche (pose de référence, échelle comprise) : longueur des pas et hauteur du bassin en marchant */
      m.updateMatrixWorld(true); const hp = new THREE.Vector3(); if (B.Hips) B.Hips.getWorldPosition(hp);
      a.leg = hp.y > .5 && hp.y < 1.5 ? hp.y : .95;
      /* hauteur des orteils et des chevilles au repos : référence du contact avec le sol */
      const ry = n => { if (!B[n]) return 0; B[n].getWorldPosition(hp); return hp.y; };
      a.rest = { lt: ry('LeftToeBase'), rt: ry('RightToeBase'), lf: ry('LeftFoot'), rf: ry('RightFoot') };
      a.bones = B; a.mixer = new THREE.AnimationMixer(m); a.actions = {};
      /* tous les cycles tournent en permanence ; seul leur poids change (somme = 1), marche et course au même rythme */
      const RT = retarget(look.model || 'kate', m);
      for (const k in clips) { const x = a.mixer.clipAction(RT[k] || clips[k]); x.play(); x.setEffectiveWeight(k === 'idle' ? 1 : 0); a.actions[k] = x; }
      ['walk', 'run'].forEach(k => { if (a.actions[k]) a.actions[k].timeScale = 0; });   // leur temps suit la phase des pas
      a.actions.idle.time = Math.random() * 3; a.cur = 'idle';
      body.add(m); a.shown = { model: look.model, body: vt ? look.variant : null, hair: ht ? look.hair : null };
    }).catch(e => console.warn('modèle', look.model, e));
    people.set(id, a); return a;
  }
  function removePerson(id) { const a = people.get(id); if (!a) return; scene.remove(a.root); people.delete(id); }
  function moveTo(id, x, z, o = {}) {
    const a = people.get(id); if (!a) return;
    a.sitting = false; a.after = o.after || 'stand'; a.faceYaw = o.face ?? null; a.delay = o.delay || 0;
    a.base = a.base || a.spd; a.spd = o.spd || a.base;   // o.spd : pas pressé (podium), sinon allure habituelle
    a.path = o.direct ? [{ x, z }] : route(a, { x, z });
    if (!a.path.length) { if (a.after === 'sit') { a.sitting = true; a.tyaw = Math.PI; } else if (a.faceYaw !== null) a.tyaw = a.faceYaw; }
  }
  const sitAt = (id, s, delay) => moveTo(id, s.x, s.z, { after: 'sit', delay });
  function react(id, kind, sec = 2.5) { const a = people.get(id); if (a) a.react = { kind, until: T + sec }; }
  function jump(id, sec = 2.2) { const a = people.get(id); if (a) { a.jumpT0 = T; a.jumpUntil = T + sec; } }
  function talk(id, sec) { const a = people.get(id); if (a) a.talk = T + sec; }
  function voice(id, fn) { const a = people.get(id); if (a) a.level = fn; }   // niveau de la voix entendue (0..1), pour synchroniser les lèvres
  function setVisible(id, v) { const a = people.get(id); if (a) a.root.visible = v; }
  function place(id, x, z, yaw) { const a = people.get(id); if (!a) return; a.x = x; a.z = z; a.path = []; a.v = a.vs = 0; a.walking = false; if (yaw !== undefined) a.yaw = a.tyaw = yaw; a.sitting = false; a.sit = 0; }

  const lerp = (a, b, k) => a + (b - a) * k;
  const qx = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
  const rotB = (B, n, ax, ang) => { const b = B[n]; if (b && ang) b.quaternion.multiply(qx.setFromAxisAngle(ax, ang)); };
  /* marionnette : le téléphone ne simule rien, il affiche l'état publié par le projecteur */
  function drive(id, s) {
    const a = people.get(id); if (!a) return;
    if (!a.puppet) { a.puppet = true; a.sit = s.sitting ? 1 : 0; }
    a.path = []; a.delay = 0; a.x = s.x; a.z = s.z; a.yaw = a.tyaw = s.yaw;
    a.walking = !!s.walking; a.sitting = !!s.sitting;
    a.react = s.react ? { kind: s.react, until: T + .5 } : null;
    if (s.jump) { if (!(a.jumpUntil > T)) a.jumpT0 = T; a.jumpUntil = T + .35; }
    a.talk = s.talk ? T + .5 : 0;
    a.root.visible = !s.hidden;
    a.sv = s.walking ? Math.min(3.2, s.v || 0) : 0;     // vitesse vue entre deux instantanés : rythme des pas
  }
  let speaker = null;                   // personnage qui parle (les autres le regardent)
  /* façons de s'asseoir : bras (flexion vers l'avant), écart des bras, coudes, buste */
  const SEAT_POSES = [{ ax: -.7, az: 0, fa: 1.2, lean: .05 }, { ax: -.6, az: .04, fa: 1.38, lean: .09 }, { ax: -.78, az: -.03, fa: 1.05, lean: .02 }, { ax: -.3, az: .05, fa: .72, lean: -.03 }];
  /* ---------- trajectoire ----------
     Vitesse d'un virage : plus il est serré, plus on ralentit (et jamais plus vite que l'accélération de côté tolérée). */
  const vCorner = (a, th, r) => Math.min(Math.min(a.spd, 1.45) * (.35 + .65 * Math.cos(th / 2) ** 2), Math.sqrt(GAIT.aLat * Math.max(.02, r)));
  /* virage arrondi : en arrivant à l'entrée d'un coin, on le remplace par un arc de cercle tangent aux deux côtés
     (rayon ≤ 42 cm, moins si les côtés sont courts : on reste dans l'espace entre les chaises) */
  function roundCorner(a) {
    const P = a.path; if (P.length < 2 || P[0].rd) return;
    const w = P[0], n1 = P[1], dx = w.x - a.x, dz = w.z - a.z, d = Math.hypot(dx, dz), ox = n1.x - w.x, oz = n1.z - w.z, L1 = Math.hypot(ox, oz);
    if (d < .02 || L1 < .02) { w.rd = 1; return; }
    const ux = dx / d, uz = dz / d, vx = ox / L1, vz = oz / L1, cr = ux * vz - uz * vx, th = Math.atan2(Math.abs(cr), ux * vx + uz * vz);
    if (th < .1) { w.rd = 1; return; }
    const tn = Math.tan(th / 2), eMax = Math.min(GAIT.turnR * tn, L1 * .45);
    if (d > eMax) return;                                         // pas encore à l'entrée du virage
    const r = d / tn, s = cr > 0 ? 1 : -1, nx = -uz * s, nz = ux * s, cx = a.x + nx * r, cz = a.z + nz * r, vc = vCorner(a, th, r);
    const N = Math.max(2, Math.ceil(th / .06)), pts = [];
    for (let i = 1; i <= N; i++) { const f = th * i / N, c = Math.cos(f), sn = Math.sin(f); pts.push({ x: cx + r * (sn * ux - c * nx), z: cz + r * (sn * uz - c * nz), rd: 1, vc }); }
    P.splice(0, 1, ...pts);
  }
  /* vitesse permise ici : on freine à temps pour s'arrêter pile à l'arrivée et pour aborder chaque virage à sa vitesse */
  function vAllowed(a) {
    const P = a.path, n = P.length; let D = 0, px = a.x, pz = a.z, lim = a.spd;
    for (let i = 0; i < n && D < 3; i++) {
      const w = P[i], ix = w.x - px, iz = w.z - pz, l = Math.hypot(ix, iz); D += l;
      let vc = a.spd, pre = 0;
      if (i === n - 1) vc = 0;
      else if (w.vc !== undefined) vc = w.vc;
      else if (!w.rd && l > 1e-3) {
        const ox = P[i + 1].x - w.x, oz = P[i + 1].z - w.z, lo = Math.hypot(ox, oz);
        if (lo > 1e-3) {
          const th = Math.acos(Math.max(-1, Math.min(1, (ix * ox + iz * oz) / (l * lo))));
          if (th > .1) { const tn = Math.tan(Math.min(th, 3.1) / 2); pre = Math.min(GAIT.turnR * tn, lo * .45, l); vc = vCorner(a, th, pre / tn); }
        }
      }
      if (vc < lim) lim = Math.min(lim, Math.sqrt(vc * vc + 2 * GAIT.brake * Math.max(0, D - pre)));
      px = w.x; pz = w.z;
    }
    return lim;
  }
  /* point du chemin situé L mètres plus loin (le corps et le regard anticipent les virages) */
  const AH = { x: 0, z: 0, d: 0 };
  function ahead(a, L) {
    let px = a.x, pz = a.z, rest = L;
    for (const w of a.path) { const dx = w.x - px, dz = w.z - pz, d = Math.hypot(dx, dz); if (d >= rest) { AH.x = px + dx / d * rest; AH.z = pz + dz / d * rest; AH.d = L; return AH; } rest -= d; px = w.x; pz = w.z; }
    AH.x = px; AH.z = pz; AH.d = L - rest; return AH;
  }
  function arrive(a) { a.walking = false; if (a.after === 'sit') { a.sitting = true; a.tyaw = Math.PI; } else if (a.faceYaw !== null) a.tyaw = a.faceYaw; }
  function animate(a, dt) {
    if (a.puppet) a.v = lerp(a.v || 0, a.sv || 0, 1 - Math.exp(-dt * 10));
    else if (a.delay > 0) { a.delay -= dt; a.v = 0; a.walking = false; }
    else if (a.path.length) {
      /* allure : on accélère et on ralentit en douceur (jamais d'à-coup), on freine avant les virages et l'arrivée ;
         on ne part qu'une fois à peu près debout */
      roundCorner(a);
      const vt = a.sit > .35 ? 0 : Math.min(a.spd * (a.slow ?? 1), vAllowed(a)), dv = vt - (a.v || 0);
      a.v = Math.max(0, (a.v || 0) + (dv > 0 ? Math.min(dv, GAIT.acc * dt) : Math.max(dv, -GAIT.dec * dt)));
      /* avance le long du chemin ; ce qui dépasse un point de passage continue sur le segment suivant */
      let s = a.v * dt;
      for (let g = 0; g < 64 && a.path.length; g++) {
        const t = a.path[0], dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz);
        if (d <= s + 1e-4) { a.x = t.x; a.z = t.z; s = Math.max(0, s - d); a.path.shift(); if (a.path.length) roundCorner(a); continue; }
        if (s > 0) { a.x += dx / d * s; a.z += dz / d * s; }
        break;
      }
      if (!a.path.length) { a.v = 0; arrive(a); }
      else {
        a.walking = a.v > .05;
        const q = ahead(a, .3); if (q.d > .05) a.tyaw = Math.atan2(q.x - a.x, q.z - a.z);
        const q2 = ahead(a, 1.1); a.lookYaw = q2.d > .3 ? Math.atan2(q2.x - a.x, q2.z - a.z) : a.tyaw;
        if (a.px || a.pz) { const pl = Math.min(1, Math.hypot(a.px, a.pz)), n = pl / (Math.hypot(a.px, a.pz) || 1); a.x += a.px * n * dt * .8; a.z += a.pz * n * dt * .8; }   // écart de côté
      }
    } else { a.walking = false; a.v = 0; }
    /* rotation du corps : en marchant, il suit la direction (un peu en avance) ; à l'arrêt, il pivote sans brusquerie */
    if (!a.puppet) {
      let dy = a.tyaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const mv = a.path.length > 0 && !(a.delay > 0), mx = (mv ? 9 : 4.5) * dt;
      a.yaw += Math.max(-mx, Math.min(mx, dy * Math.min(1, dt * (mv ? 10 : 6))));
    }
    /* on s'assoit une fois tourné vers sa table (pas en pivotant), on se lève tout de suite */
    const facing = a.puppet || Math.abs(Math.atan2(Math.sin(a.tyaw - a.yaw), Math.cos(a.tyaw - a.yaw))) < .5;
    a.sit = lerp(a.sit, a.sitting && (facing || a.sit > .5) ? 1 : 0, Math.min(1, dt * 5));
    let hop = 0;
    if (a.jumpUntil > T) { const ph = T - a.jumpT0, n = Math.min(1, (a.jumpUntil - T) / .3, ph / .06); hop = Math.abs(Math.sin(ph * Math.PI / .52)) * .26 * n; }
    a.hopY = hop;
    a.lift = lerp(a.lift || 0, podiumLift(a.x, a.z), Math.min(1, dt * 6));   // monte sur sa marche du podium
    a.root.position.set(a.x, -0.46 * a.sit + hop + a.lift, a.z); a.root.rotation.y = a.yaw;
    if (a.label) a.label.position.y = a.arrow ? 2.55 : 1.98;
    if (a.ring) { const k = 1 + Math.sin(T * 4) * .08; a.ring.scale.set(k, k, 1); a.arrow.position.y = 2.25 - .46 * a.sit + Math.sin(T * 3) * .06; a.arrow.rotation.y = T * 1.5; if (a.label) a.label.position.y = 2.55 - .46 * a.sit; }
    if (a.ring) a.ring.position.y = .02 - hop;
    if (!a.mixer) return;
    const r = a.react && a.react.until > T ? a.react.kind : null, A = a.actions;
    /* poids des cycles : la démarche suit la vitesse réelle (pas plus courts quand on ralentit, course au-delà de
       2 m/s), la joie se fond par-dessus le repos ; la somme fait toujours 1 (jamais de pose de référence visible).
       Marche et course partagent une même phase : le même pied touche le sol au même moment. */
    a.vs = lerp(a.vs || 0, a.v || 0, 1 - Math.exp(-dt * 12));
    const vs = a.vs < 1e-3 ? 0 : a.vs, sf = Math.min(1, vs / GAIT.vFull), rk = A.run ? sstep(GAIT.run0, GAIT.run1, vs) : 0;
    if (vs > 0) {
      const DW = A.walk.getClip().duration, DR = A.run ? A.run.getClip().duration : DW;
      const S = Math.max(.05, sf) * a.leg * (GAIT.kw * DW * (1 - rk) + GAIT.kr * DR * rk);   // distance parcourue par cycle
      a.ph = ((a.ph || 0) + vs * dt / S) % 1;
      A.walk.time = a.ph * DW; if (A.run) A.run.time = ((a.ph + GAIT.runOff) % 1) * DR;
    }
    const ct = r === 'cheer' && a.sit < .5 && sf < .1 ? 1 : 0;
    if (ct && !a.cheerOn && (a.cw || 0) < .05) A.cheer.time = 0;     // nouvelle célébration : depuis le début
    a.cheerOn = ct; a.cw = lerp(a.cw || 0, ct, 1 - Math.exp(-dt * 6));
    const wc = a.cw * (1 - sf);
    A.walk.setEffectiveWeight(sf * (1 - rk)); if (A.run) A.run.setEffectiveWeight(sf * rk);
    A.cheer.setEffectiveWeight(wc); A.idle.setEffectiveWeight(Math.max(0, 1 - sf - wc));
    /* bassin : se balance sur la jambe d'appui (le pied posé ne bouge pas) ; sa hauteur suit le contact avec le sol
       (calculé plus bas, une fois la pose connue) et, en courant, le rebond de la course (phase de suspension) */
    const prr = ((a.ph || 0) + GAIT.runOff) % 1;
    a.body.position.x = sf > 0 ? a.leg * sf * (prof(SW_W, a.ph) * (1 - rk) + prof(SW_R, prr) * rk) : 0;
    a.body.position.z = sf > 0 ? a.leg * sf * (1 - rk) * prof(DZ_W, a.ph) : 0;
    a.body.position.y = a.gy || 0;
    a.acc = (a.acc || 0) + dt;
    if (!a.fast && !a.walking) {
      sph.center.set(a.x, .9, a.z);
      if (!frustum.intersectsSphere(sph) && a.acc < 1) return;          // hors champ : pose mise à jour au plus 1 fois par seconde
      const d2 = (a.x - camera.position.x) ** 2 + (a.z - camera.position.z) ** 2;
      if (d2 > (LITE ? 25 : 30) && (frameN + a.slot) % 2) return;   // de près : chaque image (mouvement fluide en gros plan)
    }
    const udt = a.acc; a.mixer.update(a.acc); a.acc = 0;
    const B = a.bones;
    /* regard : chacun tourne la tête vers celui qui parle (sinon vers le tableau), avec de petits coups d'œil naturels */
    if (B.Head) {
      const tg = speaker && speaker !== a ? speaker : null, tx = tg ? tg.x : 0, tz = tg ? tg.z : -5.8;
      /* en marchant : on regarde là où l'on va (la tête tourne avant le corps dans les virages) */
      let want = a.jumpUntil > T ? 0 : a.walking ? (a.lookYaw ?? a.yaw) - a.yaw : Math.atan2(tx - a.x, tz - a.z) - a.yaw;
      want = Math.atan2(Math.sin(want), Math.cos(want));
      if (a.walking) want = Math.max(-.6, Math.min(.6, want));
      else {
        if (!tg && Math.abs(want) > 1.4) want = 0;            // le tableau est derrière (profs face à la classe) : on regarde devant soi
        want = Math.max(-.95, Math.min(.95, want)) + (tg ? 0 : Math.sin(T * .23 + a.gs) * .28 + Math.sin(T * .61 + a.gs * 2.3) * .12);
      }
      a.gaze = lerp(a.gaze || 0, Math.max(-1.05, Math.min(1.05, want)), Math.min(1, udt * (a.walking ? 5 : tg ? 4 : 1.6)));
      if (B.Neck) B.Neck.quaternion.multiply(qx.setFromAxisAngle(AY, a.gaze * .4));
      B.Head.quaternion.multiply(qx.setFromAxisAngle(AY, a.gaze * (B.Neck ? .6 : 1)));
    }
    if (a.sit > .01) {
      const k = a.sit;
      rotB(B, 'LeftUpLeg', AX, 1.45 * k); rotB(B, 'RightUpLeg', AX, 1.45 * k); rotB(B, 'LeftLeg', AX, -1.45 * k); rotB(B, 'RightLeg', AX, -1.45 * k);
      if (r === 'cheer') ['LeftArm', 'RightArm'].forEach((n, i) => rotB(B, n, AX, -1.2 - (.5 - .5 * Math.cos(T * 6 + i * 1.3)) * .5));
    }
    /* assis : avant-bras posés sur la table (ou mains sur les genoux), buste un peu penché ; chacun a sa façon de s'asseoir
       et bouge un peu de temps en temps. Debout : épaules ouvertes, bras le long du corps, coudes souples (pas de
       « mains jointes devant soi » de mannequin). Tout se fond en douceur d'une posture à l'autre. */
    const still = !a.walking && r !== 'cheer' && !(a.jumpUntil > T);
    a.deskW = lerp(a.deskW || 0, still && a.sitting ? 1 : 0, Math.min(1, udt * 2.5));
    a.standW = lerp(a.standW || 0, still && !a.sitting && a.sit < .2 ? 1 : 0, Math.min(1, udt * 2.5));
    const br = Math.sin(T * 1.55 + a.gs);                         // respiration
    if (a.deskW > .01) {
      const P = SEAT_POSES[a.ptype ?? (a.ptype = Math.floor(a.gs / 6.2832 * SEAT_POSES.length) % SEAT_POSES.length)], w = a.deskW * Math.min(1, a.sit * 1.25);
      const sway = Math.sin(T * .27 + a.gs * 3) * .5 + Math.sin(T * .11 + a.gs) * .5;   // on se penche un peu, on se redresse
      rotB(B, 'Spine', AX, (P.lean + sway * .035 + br * .008) * w);
      rotB(B, 'LeftArm', AX, (P.ax + sway * .05) * w); rotB(B, 'RightArm', AX, (P.ax + sway * .05) * w);
      rotB(B, 'LeftArm', AZ, P.az * w); rotB(B, 'RightArm', AZ, -P.az * w);
      rotB(B, 'LeftForeArm', AZ, (P.fa - sway * .06) * w); rotB(B, 'RightForeArm', AZ, -(P.fa - sway * .06) * w);
    }
    if (a.standW > .01) {
      const w = a.standW;
      rotB(B, 'Spine2', AX, (-.06 + br * .012) * w); rotB(B, 'Neck', AX, -.05 * w);
      rotB(B, 'LeftArm', AZ, -.12 * w); rotB(B, 'RightArm', AZ, .12 * w); rotB(B, 'LeftArm', AX, .1 * w); rotB(B, 'RightArm', AX, .1 * w);
      rotB(B, 'LeftForeArm', AZ, (.08 + br * .02) * w); rotB(B, 'RightForeArm', AZ, -(.08 + br * .02) * w);
    }
    /* tristesse : le buste s'affaisse, la tête tombe (moins en marchant) */
    a.sadW = lerp(a.sadW || 0, r === 'sad' ? 1 : 0, Math.min(1, udt * 4));
    if (a.sadW > .01) { const w = a.sadW * (1 - .5 * sf); rotB(B, 'Spine', AX, .07 * w); rotB(B, 'Spine1', AX, .09 * w); rotB(B, 'Spine2', AX, .07 * w); rotB(B, 'Neck', AX, .12 * w); rotB(B, 'Head', AX, .27 * w); }
    /* s'asseoir, se lever : on se penche en avant pendant le mouvement (le poids passe au-dessus des pieds), tête droite */
    if (a.sit > .02 && a.sit < .98) { const tr = Math.sin(Math.PI * a.sit); rotB(B, 'Spine', AX, .2 * tr); rotB(B, 'Spine1', AX, .12 * tr); rotB(B, 'Neck', AX, -.14 * tr); }
    if (a.jumpUntil > T) {                    // saut de joie : bras en V au-dessus de la tête, jambes qui amortissent
      const k0 = Math.min(1, (T - a.jumpT0) / .2, (a.jumpUntil - T) / .35), k = k0 * k0 * (3 - 2 * k0), land = (1 - Math.min(1, hop / .07)) * k;
      if (B.LeftArm) B.LeftArm.quaternion.multiply(qx.setFromAxisAngle(AZ, -2.5 * k));
      if (B.RightArm) B.RightArm.quaternion.multiply(qx.setFromAxisAngle(AZ, 2.5 * k));
      ['LeftUpLeg', 'RightUpLeg'].forEach(n => B[n] && B[n].quaternion.multiply(qx.setFromAxisAngle(AX, .4 * land)));
      ['LeftLeg', 'RightLeg'].forEach(n => B[n] && B[n].quaternion.multiply(qx.setFromAxisAngle(AX, -.7 * land)));
    }
    if (r === 'laugh' && B.Head) {             // rire : tête qui bascule un peu en arrière, épaules qui sautillent
      const s1 = Math.sin(T * 15), s2 = Math.sin(T * 7.5);
      B.Head.quaternion.multiply(qx.setFromAxisAngle(AX, -.07 + s1 * .05));
      if (B.Spine2) B.Spine2.quaternion.multiply(qx.setFromAxisAngle(AX, -.03 + s2 * .025));
      if (B.LeftShoulder) B.LeftShoulder.quaternion.multiply(qx.setFromAxisAngle(AZ, s1 * .05));
      if (B.RightShoulder) B.RightShoulder.quaternion.multiply(qx.setFromAxisAngle(AZ, -s1 * .05));
    }
    /* parole : enveloppe douce (pas de geste qui démarre ou s'arrête d'un coup), gestes faits de plusieurs ondes lentes superposées */
    a.tk = lerp(a.tk || 0, a.talk > T ? 1 : 0, Math.min(1, udt * 4));
    if (a.tk > .005) {
      const tk = a.tk, ph = a.gs, beat = .5 + .5 * Math.sin(T * 2.3 + ph) * Math.sin(T * 1.13 + ph * .7), beat2 = Math.max(0, Math.sin(T * 1.7 + ph * 1.9));
      if (B.Head) {
        B.Head.quaternion.multiply(qx.setFromAxisAngle(AX, (Math.sin(T * 4.1 + ph) * .6 + Math.sin(T * 6.7 + ph * 1.3) * .4) * .04 * tk * (.5 + beat)));
        B.Head.quaternion.multiply(qx.setFromAxisAngle(AY, Math.sin(T * 1.05 + ph) * .1 * tk));
        B.Head.quaternion.multiply(qx.setFromAxisAngle(AZ, Math.sin(T * .77 + ph * 2) * .045 * tk));
      }
      if (B.Spine2) B.Spine2.quaternion.multiply(qx.setFromAxisAngle(AY, Math.sin(T * .63 + ph) * .045 * tk));
      if (a.sit < .5 && !(a.jumpUntil > T) && r !== 'cheer') {
        if (B.RightArm) B.RightArm.quaternion.multiply(qx.setFromAxisAngle(AZ, -.06 * tk));
        if (B.RightForeArm) { B.RightForeArm.quaternion.multiply(qx.setFromAxisAngle(AZ, -(.45 + .45 * beat) * tk)); B.RightForeArm.quaternion.multiply(qx.setFromAxisAngle(AX, -.22 * beat * tk)); }
        if (B.RightHand) B.RightHand.quaternion.multiply(qx.setFromAxisAngle(AY, (Math.sin(T * 2.9 + ph) * .35 - .2) * tk));
        if (B.LeftArm) B.LeftArm.quaternion.multiply(qx.setFromAxisAngle(AZ, .05 * beat2 * tk));
        if (B.LeftForeArm) { B.LeftForeArm.quaternion.multiply(qx.setFromAxisAngle(AZ, .6 * beat2 * tk)); B.LeftForeArm.quaternion.multiply(qx.setFromAxisAngle(AX, -.15 * beat2 * tk)); }
        if (B.LeftHand) B.LeftHand.quaternion.multiply(qx.setFromAxisAngle(AY, .3 * beat2 * tk));
      }
    }
    /* expressions : ouverture de la bouche (voix réelle si on l'entend, sinon syllabes), sourire, sourcils */
    if (a.faceU && !a.faceLock) {
      let open = 0;
      if (a.talk > T) { const lv = a.level ? a.level() : -1; open = lv >= 0 ? lv : Math.max(0, Math.min(1, Math.sin(T * 9.7 + a.gs) * .5 + Math.sin(T * 14.9 + a.gs * 1.7) * .32 + Math.sin(T * 3.3 + a.gs) * .3 + .2)); }
      let smile = a.id === 'P' ? .45 : a.id === 'M' ? .22 : .16, brw = a.talk > T ? .25 + .55 * Math.max(0, Math.sin(T * 1.9 + a.gs)) ** 3 : 0;
      if (r === 'laugh') { smile = 1; open = Math.max(open, .35 + .3 * (.5 + .5 * Math.sin(T * 15))); brw = .5; }
      else if (r === 'cheer') { smile = .95; open = Math.max(open, .45); brw = .8; }
      else if (r === 'sad') { smile = -.8; brw = -.2; }
      if (a.jumpUntil > T) { open = Math.max(open, .5); brw = 1; smile = 1; }
      const f = a.faceU.value, ko = 1 - Math.exp(-udt * (open > f.x ? 26 : 14));
      f.set(f.x + (open - f.x) * ko, f.y + (smile - f.y) * (1 - Math.exp(-udt * 5)), f.z + (brw - f.z) * (1 - Math.exp(-udt * 6)));
    }
    /* contact avec le sol : debout (repos ou marche), le point d'appui le plus bas (orteils ou chevilles) est ramené
       à sa hauteur de repos — ni pieds qui flottent ni pieds dans le sol, quelles que soient les proportions.
       En courant : le rebond de la course (phase de suspension), sans jamais passer sous le sol.
       Rien de tout cela assis, en sautant ou pendant la célébration. */
    const gw = (1 - wc) * Math.max(0, 1 - a.sit * 3) * (a.jumpUntil > T ? 0 : 1), bobR = rk > 0 ? a.leg * sf * prof(BOB_R, prr) : 0;
    let gt = rk * bobR;
    /* recalcul : à chaque image pour qui marche (de près sur téléphone) ; une image sur quatre à l'arrêt, où le
       contact ne change presque pas (même rendu, moins de calcul) */
    const gNow = a.gneed === undefined || ((a.gk = ((a.gk || 0) + 1) & 3) === 0) || (sf > 0 && (!LITE || (a.x - camera.position.x) ** 2 + (a.z - camera.position.z) ** 2 < 30));
    if (gw > .01 && a.rest && B.Hips && !gNow) { const need = a.gneed; gt = gw * ((1 - rk) * need + rk * Math.max(bobR, need)) + (1 - gw) * rk * bobR; }
    else if (gw > .01 && a.rest && B.Hips) {
      /* une seule mise à jour de chaque jambe (hanche → orteils), puis lecture directe des hauteurs */
      B.Hips.updateWorldMatrix(true, false);
      const by = a.root.position.y + a.body.position.y; let lo = 9;
      for (const L of LEGS) {
        if (!(B[L[0]] && B[L[1]] && B[L[2]] && B[L[3]])) continue;
        for (let i = 0; i < 4; i++) B[L[i]].updateWorldMatrix(false, false);
        lo = Math.min(lo, B[L[2]].matrixWorld.elements[13] - by - a.rest[L[4]], B[L[3]].matrixWorld.elements[13] - by - a.rest[L[5]]);
      }
      const need = Math.abs(lo) < .3 ? -lo : 0; a.gneed = need;                 // (sécurité : jamais d'écart aberrant)
      gt = gw * ((1 - rk) * need + rk * Math.max(bobR, need)) + (1 - gw) * rk * bobR;
    }
    a.gy = lerp(a.gy || 0, gt, 1 - Math.exp(-udt * 90));
    a.body.position.y = a.gy;
  }
  const LEGS = [['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'lf', 'lt'], ['RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', 'rf', 'rt']];

  /* foule : personne ne traverse personne. Derrière quelqu'un qui avance dans le même sens, on ralentit (file d'attente,
     un demi-mètre d'écart) ; tout près d'un autre, on s'écarte un peu de côté, comme dans un vrai couloir. */
  function crowd() {
    const arr = []; for (const a of people.values()) if (a.root.visible && !a.puppet) arr.push(a);
    for (const a of arr) {
      a.slow = 1; a.px = 0; a.pz = 0;
      if (!a.path.length || a.delay > 0) { a.queued = 0; continue; }
      const t = a.path[0]; let dx = t.x - a.x, dz = t.z - a.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      for (const b of arr) {
        if (b === a) continue;
        const rx = b.x - a.x, rz = b.z - a.z, r = Math.hypot(rx, rz);
        if (r > 1.2 || r < 1e-4) continue;
        const ahead = rx * dx + rz * dz, side = rz * dx - rx * dz;
        if (ahead > 0 && Math.abs(side) < .45 && b.path.length && !(b.delay > 0)) {
          const bt = b.path[0], bl = Math.hypot(bt.x - b.x, bt.z - b.z) || 1, cs = ((bt.x - b.x) * dx + (bt.z - b.z) * dz) / bl;
          /* même sens : on suit à distance ; chemins qui se rejoignent : le moins prioritaire cède le passage ;
             face à face : chacun s'écarte de son côté */
          const meet = Math.hypot(bt.x - t.x, bt.z - t.z) < .35;           // même point de passage (espace entre deux chaises)
          if ((cs > .5 || ((cs > -.5 || meet) && a.gs < b.gs)) && (a.queued || 0) < 3) a.slow = Math.min(a.slow, Math.max(0, Math.min(1, (ahead - .55) / .45)));
          else if (cs <= -.5) { const k = Math.max(0, 1 - r / 1.2) * .9, s2 = side >= 0 ? -1 : 1; a.px += -dz * s2 * k; a.pz += dx * s2 * k; }
        }
        if (r < .62 && b.sit < .5) { const k = (.62 - r) / .62 * 1.4; a.px -= rx / r * k; a.pz -= rz / r * k; }
        /* on arrive à sa place et quelqu'un s'y tient déjà : on s'arrête juste à côté (pas dans la personne) */
        if (a.path.length === 1 && !b.path.length && b.sit < .5 && ahead > 0 && ahead < .55 && Math.abs(side) < .4) { a.path = []; a.walking = false; if (a.faceYaw !== null) a.tyaw = a.faceYaw; break; }
      }
      a.queued = a.slow < .3 ? (a.queued || 0) + 1 / 60 : 0;   // jamais bloqué plus de 3 s
    }
    /* debout à l'arrêt trop près d'un autre (coins, ligne) : on fait un petit pas de côté pour lui laisser de la place */
    if ((crowdN = (crowdN + 1) % 20)) return;
    for (const a of arr) {
      if (a.path.length || a.sitting || a.sit > .1 || a.delay > 0 || a.fast) continue;
      let px = 0, pz = 0, n = 0;
      for (const b of arr) { if (b === a || b.sit > .1) continue; const rx = a.x - b.x, rz = a.z - b.z, r = Math.hypot(rx, rz); if (r < .5) { const k = r > 1e-3 ? 1 / r : 0; px += (rx || .1) * k; pz += (rz || .1) * k; n++; } }
      if (!n) continue;
      const l = Math.hypot(px, pz) || 1, x = Math.max(-7.3, Math.min(7.3, a.x + px / l * .32)), z = Math.max(-5.9, Math.min(6.0, a.z + pz / l * .32));
      if (inDesk({ x, z })) continue;
      a.path = [{ x, z }]; a.after = 'stand'; a.faceYaw = a.faceYaw ?? a.yaw;
    }
  }
  let crowdN = 0;
  /* étiquettes des prénoms : jamais les unes sur les autres. Sa propre étiquette et celle de qui parle d'abord,
     puis les plus proches de la caméra ; une étiquette qui en chevaucherait une autre s'efface en douceur. */
  const placed = [];
  function declutter(dt) {
    const list = [], k = 1 - Math.exp(-dt * 9), P = camera.projectionMatrix.elements, W = VW, H = VH;
    for (const a of people.values()) {
      if (!a.label) continue;
      if (!a.root.visible || (labelsOff && !a.ring) || !a.shown) { a.labelA = 0; a.label.visible = false; continue; }
      v3.set(a.x, a.root.position.y + a.label.position.y, a.z);
      const dist = v3.distanceTo(camera.position); v3.project(camera);
      if (v3.z > 1 || Math.abs(v3.x) > 1.2 || Math.abs(v3.y) > 1.2) { a.labelA = 0; a.label.visible = false; continue; }
      const hw = .25 * a.label.scale.x * P[0] * W + 3, hh = .25 * a.label.scale.y * P[5] * H + 2;   // demi-taille à l'écran (étiquette de taille fixe)
      list.push({ a, x: (v3.x + 1) * W / 2, y: (1 - v3.y) * H / 2, hw, hh, pri: a.ring ? -1e9 : a === speaker ? -1e8 : dist });
    }
    list.sort((p, q) => p.pri - q.pri); placed.length = 0;
    for (const L of list) {
      const free = !placed.some(o => Math.abs(o.x - L.x) < o.hw + L.hw && Math.abs(o.y - L.y) < o.hh + L.hh);
      if (free) placed.push(L);
      const a = L.a; a.labelA += ((free ? 1 : 0) - a.labelA) * k;
      a.label.material.opacity = a.labelA; a.label.visible = a.labelA > .02;
    }
  }
  /* ---------- caméra ---------- */
  const CAMS = {
    wide: [[7.2, 2.85, 6.2], [-1.6, .25, -2.6]],
    lobby: [[-1.0, 2.2, 1.6], [-1.05, 1.0, -5.0]],     // accueil : les deux profs au centre de l'écran, entre le titre et le code QR
    profs: [[-.3, 1.7, -2.3], [-1.1, 1.42, -5.6]],
    scene: [[7.5, 1.62, -3.0], [3.7, 1.25, -4.4]],
    line: [[0, 2.75, -.4], [0, .85, 5.6]],
    final: [[0, 2.4, 3.8], [0, 1.0, -4.2]],
    podium: [[0, 2.6, .6], [0, .6, -4.3]]
  };
  let camKey = 'lobby';
  const camPos = new THREE.Vector3(...CAMS.lobby[0]), camLook = new THREE.Vector3(...CAMS.lobby[1]);
  const tp = new THREE.Vector3(), tl = new THREE.Vector3();
  let fol = { id: null, mode: 'back' };
  /* [dx, hauteur, dz, visée] : de dos on regarde vers le tableau, de face on regarde le personnage */
  const FOLLOW = {
    back: [[.75, 2.15, 2.35, 'ahead'], [-.75, 2.15, 2.35, 'ahead'], [2.3, 2.0, 1.0, 'me'], [-2.3, 2.0, 1.0, 'me'], [.8, 2.3, -2.3, 'me'], [0, 2.8, 0, 'me']],
    front: [[.55, 1.75, -2.1, 'me'], [-.55, 1.75, -2.1, 'me'], [2.1, 1.7, -1.1, 'me'], [-2.1, 1.7, -1.1, 'me'], [2.2, 1.8, .9, 'me'], [-2.2, 1.8, .9, 'me'], [.6, 2.2, 2.3, 'me'], [0, 2.8, 0, 'me']]
  };
  function follow(id, mode = 'back', snap) { fol = { id, mode }; camKey = 'follow'; if (snap) snapNext = true; }
  let snapNext = false;
  function cam(k, snap) { if (!CAMS[k]) return; camKey = k; if (snap) { camPos.set(...CAMS[k][0]); camLook.set(...CAMS[k][1]); } }

  let T = 0, dofAp = 0, dofFocus = 3, dofPrime = 0, labelsOff = false;
  const v3 = new THREE.Vector3();
  function screenPos(id, y = 2.0) {
    const a = people.get(id); if (!a) return null;
    v3.set(a.x, y + (a.sit * -.38), a.z).project(camera);
    if (v3.z > 1) return null;
    const c = renderer.domElement; return { x: (v3.x + 1) / 2 * c.clientWidth, y: (1 - v3.y) / 2 * c.clientHeight };
  }
  let composer = null, gtao = null, grade = null, bloom = null, dof = null, hq = true;
  /* valeurs invalides (NaN, infini) : un seul pixel fautif (normale dégénérée, reflet trop intense) serait étalé par le halo
     sur tout l'écran et donnerait un écran noir pendant quelques images. On les neutralise à l'entrée du halo et en sortie. */
  /* test sur les bits (exposant à 255 = infini ou NaN) : le compilateur Direct3D de Windows supprime isnan()/isinf() */
  const SANE = `#if __VERSION__ >= 300
  vec3 sane( vec3 c ) { uvec3 e = floatBitsToUint( c ) & 0x7f800000u; return ( e.x == 0x7f800000u || e.y == 0x7f800000u || e.z == 0x7f800000u ) ? vec3( 0. ) : c; }
  #define TEX0( t, uv ) textureLod( t, uv, 0. )
#else
  vec3 sane( vec3 c ) { return ( any( isnan( c ) ) || any( isinf( c ) ) ) ? vec3( 0. ) : c; }
  #define TEX0( t, uv ) texture2D( t, uv )
#endif
`;
  if (!LITE) try {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(800, 450, { type: THREE.HalfFloatType, samples: BASE_PR > 1.2 ? 2 : 4 })); composer.addPass(new RenderPass(scene, camera));
    {
    gtao = new GTAOPass(scene, camera, 800, 450); gtao.updateGtaoMaterial({ radius: .5, distanceExponent: 1.6, thickness: 1.3, scale: 1.1 }); gtao.blendIntensity = 1.0; composer.addPass(gtao);
    const gtaoSize = gtao.setSize.bind(gtao); gtao.setSize = (w, h) => gtaoSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
    const gtaoRender = gtao.render.bind(gtao); gtao.render = (...args) => { fxObjects.forEach(o => o.visible = false); people.forEach(a => a.body.visible = false); gtaoRender(...args); fxObjects.forEach(o => o.visible = true); people.forEach(a => a.body.visible = true); };
    bloom = new UnrealBloomPass(new THREE.Vector2(400, 225), .3, .55, .82); const bloomSize = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => bloomSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); composer.addPass(bloom);
    const hp = bloom.materialHighPassFilter, TEX = 'vec4 texel = texture2D( tDiffuse, vUv );';
    if (!hp.fragmentShader.includes(TEX)) throw new Error('filtre du halo inattendu');
    hp.fragmentShader = SANE + hp.fragmentShader.replace(TEX, TEX + ' texel.rgb = min( sane( texel.rgb ), vec3( 24. ) );');
    }
    /* profondeur de champ des gros plans (comme une vraie caméra) : le personnage net, le fond doucement flou.
       La profondeur vient du rendu principal (aucun rendu supplémentaire de la scène) ; inactive en plan large. */
    [composer.renderTarget1, composer.renderTarget2].forEach(rt => { rt.depthTexture = new THREE.DepthTexture(); rt.depthTexture.type = THREE.UnsignedIntType; });
    dof = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, res: { value: new THREE.Vector2(800, 450) }, near: { value: camera.near }, far: { value: camera.far }, focus: { value: 3 }, aperture: { value: 0 }, maxCoc: { value: 9 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform vec2 res; uniform float near, far, focus, aperture, maxCoc; varying vec2 vUv;
        ${SANE}
        float viewZ(vec2 uv) { float d = TEX0(tDepth, uv).x; return near * far / (far - d * (far - near)); }
        float coc(float z) { return clamp(aperture * (z - focus) / z, -maxCoc, maxCoc) * res.y / 1080.; }
        void main() {
          vec3 c0 = sane(texture2D(tDiffuse, vUv).rgb); float z0 = viewZ(vUv), r0 = abs(coc(z0));
          if (r0 < .6) { gl_FragColor = vec4(c0, 1.); return; }
          vec4 acc = vec4(c0, 1.);
          for (int i = 0; i < 28; i++) {
            float t = (float(i) + .5) / 28., r = sqrt(t) * r0, a = float(i) * 2.39996;
            vec2 o = vec2(cos(a), sin(a)) * r / res, uv = vUv + o;
            float zs = viewZ(uv), rs = abs(coc(zs));
            float w = smoothstep(r - 1., r + .5, rs);              // un point net (le personnage) ne bave pas sur le fond flou
            if (zs > z0 + .05) w *= smoothstep(r - 1., r + .5, r0);  // fond derrière : jamais plus flou que ce pixel
            acc += vec4(sane(TEX0(tDiffuse, uv).rgb) * w, w);
          }
          gl_FragColor = vec4(acc.rgb / acc.a, 1.);
        }`
    });
    { const dr = dof.render.bind(dof); dof.render = (r, w, rb, dt, mask) => { dof.uniforms.tDepth.value = rb.depthTexture; dr(r, w, rb, dt, mask); }; }
    dof.enabled = false; composer.addPass(dof);
    composer.addPass(new OutputPass());
    grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2(800, 450) }, sharp: { value: .55 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform vec2 res; uniform float sharp; varying vec2 vUv;
        ${SANE}
        float rand(vec2 c){ return fract(sin(dot(c, vec2(12.9898,78.233))) * 43758.5453); }
        void main(){
          vec2 d = vUv - .5; float r2 = dot(d, d); vec2 off = d * r2 * .004; vec2 px = 1. / res;
          vec3 c = sane(vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b));
          vec3 nb = sane(texture2D(tDiffuse, vUv + vec2(px.x, 0.)).rgb + texture2D(tDiffuse, vUv - vec2(px.x, 0.)).rgb + texture2D(tDiffuse, vUv + vec2(0., px.y)).rgb + texture2D(tDiffuse, vUv - vec2(0., px.y)).rgb);
          c = clamp(c + (c - nb * .25) * sharp, 0., 1.);
          c = mix(c, c * c * (3. - 2. * c), .38);
          float l = dot(c, vec3(.2126, .7152, .0722));
          c = mix(vec3(l), c, 1.08);
          c += mix(vec3(-.009, .003, .015), vec3(.022, .008, -.015), smoothstep(.15, .85, l));
          c *= mix(1., smoothstep(1.05, .3, length(d) * 1.3), .5);
          c += (rand(vUv * res + fract(time) * 91.) - .5) * .018;
          gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
        }`
    });
    composer.addPass(grade);
  } catch (e) { console.warn('post-traitement indisponible', e); composer = null; }
  let VW = 800, VH = 450;
  /* changer la taille du canevas l'efface : on l'applique juste avant de dessiner, jamais entre deux images (sinon écran noir) */
  let resPending = true;
  function applyRes() { resPending = true; }
  function doRes() { resPending = false; const pr = BASE_PR * rs; renderer.setPixelRatio(pr); renderer.setSize(VW, VH, false); if (composer) { composer.setPixelRatio(pr); composer.setSize(VW, VH); } if (grade) { grade.uniforms.res.value.set(VW * pr, VH * pr); grade.uniforms.sharp.value = .45 + (1 - rs) * .6; } if (dof) dof.uniforms.res.value.set(VW * pr, VH * pr); }
  function resize(w, h) { VW = w; VH = h; applyRes(); camera.aspect = w / h; camera.fov = w / h < 1.2 ? 62 : 48; camera.updateProjectionMatrix(); }
  /* fait avancer les déplacements sans dessiner (rattrapage après une pause) */
  function advance(sec) { if (!(sec > 0)) return; const n = Math.ceil(sec / .1), d = sec / n; for (let i = 0; i < n; i++) { T += d; people.forEach(a => animate(a, d)); } }
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 1.3);
  function tick(dt) {
    /* pas de temps négatif : l'horodatage de la première image peut précéder la mise en route (fil principal occupé
       par le chargement) ; un pas négatif rendait le lissage de la caméra divergent et l'envoyait à des kilomètres */
    dt = dt > 0 ? Math.min(dt, .1) : 0;
    if (lost) return;
    { const now = performance.now(), fdt = now - lastFrame; lastFrame = now;          // images régulières : l'écran d'attente peut disparaître
      if (readyAt && settleRes) { settleN = fdt < 45 ? settleN + 1 : 0; if (settleN >= 12 || now - readyAt > 7000) { settleRes(true); settleRes = null; } } }
    adapt(); if (resPending) doRes();
    renderer.info.reset(); T += dt;
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    speaker = null; for (const a of people.values()) if (a.talk > T && a.root.visible) { speaker = a; break; }
    crowd(); people.forEach(a => animate(a, dt)); stepConfetti(dt); stepMarks();
    if (camKey === 'follow') {
      const a = people.get(fol.id);
      if (a && fol.mode === 'face') {        // gros plan de face, assez large pour voir les bras levés
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), d = 2.25;
        tp.set(a.x + fx * d + fz * .25, 1.62, a.z + fz * d - fx * .25); tl.set(a.x, 1.38 + (a.hopY || 0) * .6, a.z);
      } else if (a) {
        const sy = a.sit * -.3;
        /* plusieurs angles possibles : on prend le premier qui reste dans la salle (jamais derrière un mur) */
        const C = FOLLOW[fol.mode] || FOLLOW.back, inRoom = (x, z) => x > -7.3 && x < 7.3 && z > -5.9 && z < 6.0;
        let c = C.find(o => inRoom(a.x + o[0], a.z + o[2])) || C[C.length - 1];
        tp.set(Math.max(-7.3, Math.min(7.3, a.x + c[0])), c[1] + sy * .5, Math.max(-5.9, Math.min(6.0, a.z + c[2])));
        if (c[3] === 'ahead') tl.set(a.x - .25, .85, a.z - 2.6); else tl.set(a.x, 1.0 + sy, a.z);
      }
    } else { const [p, l] = CAMS[camKey]; tp.set(...p); tl.set(...l); }
    if (camKey === 'lobby' || camKey === 'wide') { tp.x += Math.sin(T * .12) * .35; tp.z += Math.cos(T * .1) * .2; }
    if (snapNext) { snapNext = false; camPos.copy(tp); camLook.copy(tl); }
    const k = 1 - Math.exp(-dt * (camKey === 'follow' && fol.mode === 'face' ? 6 : 2.2)); camPos.lerp(tp, k); camLook.lerp(tl, k);
    { const pl = camKey === 'profs' || (camKey === 'follow' && fol.mode === 'face' && (fol.id === 'P' || fol.id === 'M')) ? 1 : .4; profLight.value += (pl - profLight.value) * (1 - Math.exp(-dt * 3)); }
    camera.position.copy(camPos); camera.position.x += Math.sin(T * .9) * .012 + Math.sin(T * 2.3) * .004; camera.position.y += Math.sin(T * 1.3) * .01;
    camera.lookAt(camLook);
    /* gros plans (scène, profs, visage) : pas d'étiquettes de prénoms qui flottent et se chevauchent au fond de l'image */
    labelsOff = camKey === 'scene' || camKey === 'profs' || (camKey === 'follow' && fol.mode === 'face');
    camera.updateMatrixWorld(); declutter(dt);
    if (grade) grade.uniforms.time.value = T;
    if (dof) {
      let ap = 0, fz = dofFocus;
      if (camKey === 'follow' && fol.mode === 'face') { const a = people.get(fol.id); if (a) { ap = 12; fz = Math.hypot(a.x - camera.position.x, a.z - camera.position.z, 1.45 - camera.position.y); } }
      else if (camKey === 'scene') { ap = 6.5; fz = Math.hypot(3.7 - camera.position.x, -4.3 - camera.position.z); }
      else if (camKey === 'profs') { ap = 4; fz = 3.3; }
      if (lvl >= 2) ap = 0;                                         // ordinateur qui peine : pas de flou
      const kf = 1 - Math.exp(-dt * 4); dofAp += (ap - dofAp) * kf; dofFocus += (fz - dofFocus) * kf;
      dof.uniforms.aperture.value = dofAp; dof.uniforms.focus.value = dofFocus;
      dof.enabled = dofAp > .15 || dofPrime > 0; if (dofPrime > 0) dofPrime--;   // (amorçage : ouverture nulle, image identique)
    }
    if (!LITE) { const a = dustG.attributes.position.array; for (let i = 0; i < dustN; i++) { a[i * 3 + 1] += Math.sin(T * .6 + dSeed[i]) * .0009; a[i * 3] += Math.cos(T * .4 + dSeed[i]) * .0006; } dustG.attributes.position.needsUpdate = true; }
    zoneMeshes.forEach(m => { if (m.userData.hi) { const s = 1 + Math.sin(T * 5) * .05; m.scale.set(s, s, 1); } else m.scale.set(1, 1, 1); });
    flagM.rotation.y = Math.sin(T * 3) * .15;
    ++frameN; if (!LITE) renderer.shadowMap.needsUpdate = true;   // ombres à chaque image : même coût d'une image à l'autre (pas d'à-coups)
    if (composer && hq) composer.render(dt); else renderer.render(scene, camera);
  }
  /* qualité adaptative : baisse la résolution interne puis les effets si l'ordinateur peine,
     et annule toute baisse qui n'apporte pas de gain (écran plafonné à 30 ou 60 Hz, onglet en arrière-plan…) */
  let fpsT0 = performance.now(), fpsN = 0, fps = 60, auto = true, last = null, capped = false, lastL = null, cappedL = false, holdL = 0, lowL = 0, highL = 0, upL = 0;
  const levels = [() => { rs = 1; }, () => { rs = .85; }, () => { rs = .7; }, () => { rs = .7; if (gtao) gtao.enabled = false; }, () => { rs = .6; if (gtao) gtao.enabled = false; if (bloom) bloom.enabled = false; }];
  let lvl = 0;
  function setLevel(n) { lvl = n; if (gtao) gtao.enabled = useAO; if (bloom) bloom.enabled = true; levels[n](); applyRes(); }
  function adapt() {
    fpsN++; const now = performance.now(); if (now - fpsT0 < (LITE ? 1500 : 3000)) return;
    fps = fpsN * 1000 / (now - fpsT0); fpsN = 0; fpsT0 = now;
    if (!auto || !hq || document.hidden) return;
    if (LITE) {   /* téléphone : seule la résolution interne bouge, rarement et sans va-et-vient (chaque changement coûte une image) */
      if (lastL) { if (fps / lastL.fps < 1.08) { rs = lastL.rs; applyRes(); cappedL = true; } lastL = null; holdL = 4; return; }
      if (holdL > 0) { holdL--; return; }
      lowL = fps < 45 ? lowL + 1 : 0; highL = fps > 58.5 ? highL + 1 : 0;
      if (lowL >= 2 && rs > .6 && !cappedL) { lastL = { fps, rs }; lowL = 0; rs = Math.max(.6, Math.round((rs - .1) * 100) / 100); applyRes(); }
      else if (highL >= 5 && rs < 1 && upL < 2) { upL++; highL = 0; holdL = 4; rs = Math.min(1, Math.round((rs + .1) * 100) / 100); applyRes(); }
      return;
    }
    if (last) { const gain = fps / last.fps; if (gain < 1.12) { setLevel(last.lvl); capped = true; } last = null; return; }
    if (fps < 42 && lvl < levels.length - 1 && !capped) { last = { fps, lvl }; setLevel(lvl + 1); }
    else if (fps > 57 && lvl > 0) { capped = false; setLevel(lvl - 1); }
  }
  /* n : nombre de choix (trois zones A, B, C pour les situations) */
  /* ---------- podium (fin de partie) : trois marches devant le tableau, confettis ---------- */
  const podium = new THREE.Group(); podium.visible = false; scene.add(podium);
  PODIUM.forEach((P, i) => {
    const col = ['#e8b730', '#c9d1d6', '#c8834a'][i];
    const face = tex(256, 256, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.72)'; g.font = '800 150px Barlow, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), w / 2, h / 2 + 8); });
    const side = mat(col, .45, .25), front = new THREE.MeshStandardMaterial({ map: face, roughness: .45, metalness: .2 });
    const m = new THREE.Mesh(B(PODIUM_W, P.h, PODIUM_D), [side, side, side, side, front, side]);
    m.position.set(P.x, P.h / 2, PODIUM_Z); m.castShadow = true; m.receiveShadow = true; podium.add(m);
  });
  function setPodium(show) { podium.visible = !!show; }
  /* hauteur du podium sous un personnage (0 hors des marches) */
  const podiumLift = (x, z) => { if (!podium.visible || Math.abs(z - PODIUM_Z) > PODIUM_D / 2) return 0; const P = PODIUM.find(p => Math.abs(x - p.x) < PODIUM_W / 2); return P ? P.h : 0; };
  const CONF_N = 360, confGeo = new THREE.PlaneGeometry(.06, .1), confMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: false });
  const confetti = new THREE.InstancedMesh(confGeo, confMat, CONF_N); confetti.visible = false; confetti.frustumCulled = false; scene.add(confetti);
  const confP = [], confQ = new THREE.Object3D(), confC = new THREE.Color();
  for (let i = 0; i < CONF_N; i++) { confP.push({}); confetti.setColorAt(i, confC.set(['#e8b730', '#2fb3a1', '#e06a9a', '#3d74d6', '#d8453a', '#ffffff'][i % 6])); }
  let confT = -1;
  function burst() {
    confT = 0; confetti.visible = true;
    confP.forEach(c => { c.x = (Math.random() - .5) * 4.4; c.y = 2.6 + Math.random() * 1.6; c.z = PODIUM_Z + (Math.random() - .5) * 2.4; c.vy = -(.5 + Math.random() * .7); c.vx = (Math.random() - .5) * .5; c.r = Math.random() * 6; c.vr = (Math.random() - .5) * 9; });
  }
  function stepConfetti(dt) {
    if (confT < 0) return;
    confT += dt; if (confT > 7) { confT = -1; confetti.visible = false; return; }
    confP.forEach((c, i) => {
      c.y = Math.max(.02, c.y + c.vy * dt); c.x += (c.vx + Math.sin(T * 2 + i) * .25) * dt; c.r += c.vr * dt;
      confQ.position.set(c.x, c.y, c.z); confQ.rotation.set(c.r, c.r * .7, c.r * .3); confQ.updateMatrix(); confetti.setMatrixAt(i, confQ.matrix);
    });
    confetti.instanceMatrix.needsUpdate = true;
  }
  function setZones(show, hi = -1, n = zoneMeshes.length) { zoneMeshes.forEach((m, i) => { m.visible = !!show && i < n; m.userData.hi = i === hi; m.material.opacity = hi < 0 || i === hi ? 1 : .3; }); }
  /* max : la graduation affichée (la position sur la ligne reste en pourcentage, de 0 à 100) */
  function setLine(show, max = 100) {
    lineMesh.visible = show;
    if (show && max > 0 && max !== lineMax) { lineMax = max; const c = lineT.userData.canvas; drawLine(c.getContext('2d'), c.width, lineMax); lineT.needsUpdate = true; }
  }
  /* v : position en pourcentage de la ligne ; label : le nombre écrit sur le drapeau (v par défaut) */
  function setFlag(v, label = v) {
    if (v === null || v === undefined) { flag.visible = false; return; }
    const g = flagC.getContext('2d'); g.fillStyle = '#ffd34d'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#111'; g.font = '800 110px Barlow, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 128, 86); flagT.needsUpdate = true;
    flag.position.set(lineX(v), 0, LINE_Z); flag.visible = true;
  }
  function setQuality(high) {
    hq = high;
    rs = high ? 1 : .7; applyRes();
    if (LITE) return;
    renderer.shadowMap.enabled = high; sun.castShadow = high;
    scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true); });
  }
  const setScale = x => { rs = x; lastL = last = null; cappedL = capped = false; fpsN = 0; fpsT0 = performance.now(); applyRes(); };
  const stats = () => ({ fps: Math.round(fps), scale: rs, ao: !!(gtao && gtao.enabled), bloom: !!(bloom && bloom.enabled), dof: !!(dof && dof.enabled), calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
    shadows: renderer.shadowMap.enabled, post: !!(composer && hq), pr: renderer.getPixelRatio(), lite: LITE, lost, restored, programs: renderer.info.programs ? renderer.info.programs.length : 0, textures: renderer.info.memory.textures, sunBaked: roomSunBaked });
  return { get room() { return roomOn; }, get cams() { return Object.keys(CAMS); }, get progress() { return loadN ? Math.min(1, loadDone / loadN) : 0; }, settled, jump, setLevel: n => { setLevel(n); auto = false; }, get view() { return { key: camKey, follow: { ...fol } }; }, setScale, stats, ready, setQuality, gait: GAIT, scene, camera, renderer, addPerson, removePerson, moveTo, sitAt, react, talk, voice, place, setVisible, cam, follow, advance, drive, tick, resize, screenPos, setZones, setLine, setFlag, setScreen, setPodium, burst, people, get T() { return T; } };
}
