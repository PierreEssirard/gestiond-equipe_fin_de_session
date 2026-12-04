/* Mesure du réalisme des déplacements, image par image (60 images/s, sans dessiner) :
   - glissement des pieds : vitesse horizontale d'un pied posé au sol (idéal : 0) ;
   - contact avec le sol : hauteur du pied le plus bas par rapport au repos (idéal : 0, ni flottant ni enfoncé) ;
   - démarrages et arrêts : pas d'à-coup de vitesse (accélération bornée) ;
   - virages : pas de pivot sur place à pleine vitesse, le corps regarde où il va.
   Lancer : node tests/mouvement.mjs
     MOUV_JSON=1        écrit aussi les chiffres bruts
     MOUV_SWEEP=kw:1.4,1.5,1.6   essaie plusieurs réglages de la démarche (R.gait) et compare le glissement
     --strict (ou MOUV_STRICT=1) : échoue (code 1) si une mesure dépasse son seuil */
import { BASE, browser, ctx } from './harness.mjs';

const page = await ctx.newPage(), errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(BASE + 'tests/mouvement.html?v=' + Date.now());
await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
await page.evaluate(() => window.__ready);

const MODELS = ['s_ben', 's_leonard', 's_kate', 's_jody', 's_megan', 's_suzie', 'louise', 'joe'];
await page.evaluate(models => {
  models.forEach((m, i) => R.addPerson('m' + i, { model: m }, { x: -6 + i * 1.6, z: 5.2, yaw: 0, fast: true }));
}, MODELS);
await page.waitForFunction(n => [...R.people.values()].filter(a => a.bones).length >= n, MODELS.length, { timeout: 120000 });

/* fait marcher un personnage sur un chemin donné et relève, à chaque image, sa position et celle de ses pieds
   (orteils et chevilles), plus leur hauteur au repos (référence du contact avec le sol) */
const walk = (id, from, path, frames, extra = {}) => page.evaluate(({ id, from, path, frames, extra }) => {
  const a = R.people.get(id), dt = 1 / 60, out = [];
  R.place(id, from.x, from.z, from.yaw); a.sit = 0; a.sitting = false; a.react = null;
  if (extra.spd) { a.spd = extra.spd; a.base = extra.spd; }
  const V = a.root.position.constructor, P = n => { a.root.updateMatrixWorld(true); return a.bones[n] ? a.bones[n].getWorldPosition(new V()) : new V(); };
  for (let i = 0; i < 90; i++) R.advance(dt);
  const rest = { LT: a.rest.lt, RT: a.rest.rt, LF: a.rest.lf, RF: a.rest.rf };    // pieds à plat au sol (pose de référence)
  if (extra.moveTo) R.moveTo(id, path[0].x, path[0].z, extra.moveTo); else { a.path = path.map(p => ({ ...p })); a.after = 'stand'; a.faceYaw = null; a.delay = 0; }
  for (let i = 0; i < frames; i++) {
    R.advance(dt);
    const L = P('LeftToeBase'), Rt = P('RightToeBase'), LF = P('LeftFoot'), RF = P('RightFoot');
    out.push([+(i * dt).toFixed(4), a.x, a.z, a.yaw, L.x, L.y - rest.LT, L.z, Rt.x, Rt.y - rest.RT, Rt.z, a.walking ? 1 : 0, a.path.length,
      Math.min(L.y - rest.LT, Rt.y - rest.RT, LF.y - rest.LF, RF.y - rest.RF), a.v || 0, LF.y - rest.LF, RF.y - rest.RF]);
  }
  return out;
}, { id, from, path, frames, extra });

/* glissement : pour chaque pied, images où il est à plat au sol (orteils ET cheville à moins de 1,2 cm de leur
   hauteur de repos, sur deux images de suite) : vitesse horizontale des orteils, qui devrait être nulle */
function skate(S, t0, t1) {
  const sp = [], flat = (s, iy, ia) => s[iy] < .012 && s[ia] < .012;
  for (const [ix, iy, iz, ia] of [[4, 5, 6, 14], [7, 8, 9, 15]]) {
    for (let i = 1; i < S.length; i++) {
      const s = S[i], p = S[i - 1];
      if (s[0] < t0 || s[0] > t1 || !flat(s, iy, ia) || !flat(p, iy, ia)) continue;
      sp.push(Math.hypot(s[ix] - p[ix], s[iz] - p[iz]) * 60);
    }
  }
  sp.sort((a, b) => a - b);
  return { mean: sp.reduce((x, y) => x + y, 0) / (sp.length || 1), p90: sp[Math.floor(sp.length * .9)] || 0, n: sp.length };
}
/* contact : hauteur (cm) du point d'appui le plus bas par rapport au repos, sur la fenêtre */
function ground(S, t0, t1) {
  const g = S.filter(s => s[0] >= t0 && s[0] <= t1).map(s => s[12] * 100).sort((a, b) => a - b);
  if (!g.length) return { mean: 0, p5: 0, p95: 0 };
  return { mean: g.reduce((x, y) => x + y, 0) / g.length, p5: g[Math.floor(g.length * .05)], p95: g[Math.floor(g.length * .95)] };
}
/* vitesse du corps, accélération, vitesse de rotation et « crabe » (angle entre le regard et la marche) */
function body(S) {
  const v = [], acc = [], yr = [], crab = [];
  for (let i = 1; i < S.length; i++) { const d = Math.hypot(S[i][1] - S[i - 1][1], S[i][2] - S[i - 1][2]) * 60; v.push(d);
    let dy = S[i][3] - S[i - 1][3]; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yr.push(Math.abs(dy) * 60);
    if (d > .3) { let c = Math.atan2(S[i][1] - S[i - 1][1], S[i][2] - S[i - 1][2]) - S[i][3]; c = Math.atan2(Math.sin(c), Math.cos(c)); crab.push(Math.abs(c)); } }
  /* accélération vectorielle (changement de vitesse ET de direction) */
  for (let i = 2; i < S.length; i++) {
    const vx1 = (S[i][1] - S[i - 1][1]) * 60, vz1 = (S[i][2] - S[i - 1][2]) * 60, vx0 = (S[i - 1][1] - S[i - 2][1]) * 60, vz0 = (S[i - 1][2] - S[i - 2][2]) * 60;
    acc.push(Math.hypot(vx1 - vx0, vz1 - vz0) * 60);
  }
  const mx = a => a.length ? Math.max(...a) : 0, p95 = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length * .95)] || 0; };
  const tEnd = (S.find(s => s[11] === 0) || S[S.length - 1])[0];
  return { vmax: mx(v), accMax: mx(acc), accP95: p95(acc), yawRateMax: mx(yr), crabP95: p95(crab) * 180 / Math.PI, crabMax: mx(crab) * 180 / Math.PI, tEnd };
}
const f = (x, n = 2) => (+x).toFixed(n);
const straight = (i, extra = {}, frames = 420) => walk('m' + i, { x: -6, z: 0.4, yaw: Math.PI / 2 }, [{ x: 6, z: 0.4 }], frames, extra);

/* réglage : plusieurs valeurs d'un paramètre de la démarche, glissement moyen sur trois modèles */
if (process.env.MOUV_DETAIL) {   // détail du glissement : vers l'avant (sens de la marche) ou de côté, par phase du pas
  const S = await straight(+(process.env.MOUV_DETAIL) || 0, { spd: 1.35 });
  const ph = await page.evaluate(() => R.gait);
  const rows = [];
  for (const [ix, iy, iz, ia] of [[4, 5, 6, 14], [7, 8, 9, 15]])
    for (let i = 1; i < S.length; i++) { const s = S[i], p = S[i - 1]; if (s[0] < 1.6 || s[0] > 6.5 || !(s[iy] < .012 && s[ia] < .012 && p[iy] < .012 && p[ia] < .012)) continue; rows.push([(s[ix] - p[ix]) * 60, (s[iz] - p[iz]) * 60]); }
  const m = (a, k) => a.reduce((x, r) => x + r[k], 0) / a.length, ab = (a, k) => a.reduce((x, r) => x + Math.abs(r[k]), 0) / a.length;
  console.log(`images à plat : ${rows.length} · vers l'avant : moyenne ${f(m(rows, 0), 3)} m/s, |moy| ${f(ab(rows, 0), 3)} · de côté : moyenne ${f(m(rows, 1), 3)}, |moy| ${f(ab(rows, 1), 3)}`);
  console.log('suite des vitesses avant (m/s) :', rows.slice(0, 60).map(r => f(r[0], 2)).join(' '));
  await browser.close(); process.exit(0);
}
if (process.env.MOUV_SWEEP) {
  const [key, vals] = process.env.MOUV_SWEEP.split(':'), spd = +(process.env.MOUV_SPD || 1.35);
  for (const val of vals.split(',').map(Number)) {
    await page.evaluate(([k, v]) => { R.gait[k] = v; }, [key, val]);
    const r = [];
    for (const i of [0, 2, 7]) { const S = await straight(i, { spd }, spd > 2 ? 300 : 420); const t1 = spd > 2 ? 4 : 6.5; r.push({ sk: skate(S, 1.6, t1).mean, g: ground(S, 1.6, t1) }); }
    console.log(`${key}=${val} (allure ${spd}) : glisse ${r.map(x => f(x.sk, 3)).join(' / ')}  moyenne ${f(r.reduce((s, x) => s + x.sk, 0) / r.length, 3)} · contact moyen ${r.map(x => f(x.g.mean, 1)).join(' / ')} cm (p5 ${r.map(x => f(x.g.p5, 1)).join(' / ')}, p95 ${r.map(x => f(x.g.p95, 1)).join(' / ')})`);
  }
  console.log('Erreurs JavaScript :', errs.length ? errs : 'aucune');
  await browser.close(); process.exit(0);
}

const res = { straight: {}, slow: {}, run: {}, corner: {}, stop: {}, seat: {} };
for (let i = 0; i < MODELS.length; i++) {
  const S = await straight(i);
  res.straight[MODELS[i]] = { ...skate(S, 1.6, 6.5), g: ground(S, 1.6, 6.5), ...body(S) };
}
{ // pas lents (file d'attente) : pas plus courts, pieds toujours posés
  const S = await straight(1, { spd: .55 }, 600);
  res.slow = { ...skate(S, 2, 9), g: ground(S, 2, 9), ...body(S) };
}
{ // course (podium) : 2,8 m/s
  const S = await straight(3, { spd: 2.8 }, 300);
  res.run = { ...skate(S, 1.8, 4), g: ground(S, 1.8, 4), ...body(S) };
}
{ // virage à angle droit (couloir puis allée), comme entre deux rangées de tables
  const S = await walk('m0', { x: -5, z: 2.6, yaw: Math.PI / 2 }, [{ x: -2.3, z: 2.6 }, { x: -2.3, z: -1.6 }], 420, { spd: 1.35 });
  /* écart au chemin idéal (polyligne) : on arrondit le coin sans couper dans les tables */
  let dev = 0; for (const s of S) { const d = Math.min(Math.abs(s[2] - 2.6) + (s[1] > -2.3 ? s[1] + 2.3 : 0), Math.abs(s[1] + 2.3) + (s[2] > 2.6 ? s[2] - 2.6 : 0)); dev = Math.max(dev, Math.min(Math.abs(s[2] - 2.6), Math.abs(s[1] + 2.3))); }
  const last = S[S.length - 1];
  res.corner = { ...body(S), skate: skate(S, 0, 6).mean, dev, endErr: Math.hypot(last[1] + 2.3, last[2] + 1.6) };
}
{ // démarrage et arrêt : la vitesse ne saute pas d'un coup, arrivée pile au point visé
  const S = await walk('m2', { x: -4, z: -4.4, yaw: Math.PI / 2 }, [{ x: -1, z: -4.4 }], 300, { spd: 1.35 });
  const B = body(S), last = S[S.length - 1];
  res.stop = { accMax: B.accMax, accP95: B.accP95, skateStart: skate(S, 0, 1).mean, skateEnd: skate(S, 1.8, 5).mean, endErr: Math.hypot(last[1] + 1, last[2] + 4.4), tEnd: B.tEnd };
}
{ // vrai trajet : de sa chaise à une autre chaise (se lever, allées, virages, s'asseoir)
  const r = await page.evaluate(() => {
    const a = R.people.get('m4'), dt = 1 / 60, s0 = SEATS[3], s1 = SEATS[SEATS.length - 4];
    R.place('m4', s0.x, s0.z, Math.PI); a.sitting = true; a.sit = 1; for (let i = 0; i < 60; i++) R.advance(dt);
    R.sitAt('m4', s1); let t = 0, maxJump = 0, px = a.x, pz = a.z;
    while ((a.path.length || a.sit < .97) && t < 30) { R.advance(dt); t += dt; maxJump = Math.max(maxJump, Math.hypot(a.x - px, a.z - pz) * 60); px = a.x; pz = a.z; }
    return { t, maxJump, err: Math.hypot(a.x - s1.x, a.z - s1.z), sitting: a.sitting, yaw: a.yaw };
  });
  res.seat = r;
}
console.log('Marche en ligne droite (glissement moyen des pieds posés, m/s ; contact = pied le plus bas vs repos, cm) :');
for (const [m, r] of Object.entries(res.straight)) console.log(`  ${m.padEnd(10)} glisse ${f(r.mean, 3)} (p90 ${f(r.p90, 3)})  contact ${f(r.g.mean, 1)} [${f(r.g.p5, 1)} ; ${f(r.g.p95, 1)}]  vitesse ${f(r.vmax)}`);
console.log(`Pas lents (0,55 m/s) : glisse ${f(res.slow.mean, 3)} · contact ${f(res.slow.g.mean, 1)} [${f(res.slow.g.p5, 1)} ; ${f(res.slow.g.p95, 1)}] cm`);
console.log(`Course (2,8 m/s) : glisse ${f(res.run.mean, 3)} · contact ${f(res.run.g.mean, 1)} [${f(res.run.g.p5, 1)} ; ${f(res.run.g.p95, 1)}] cm · vitesse ${f(res.run.vmax)}`);
console.log(`Virage à angle droit : rotation max ${f(res.corner.yawRateMax)} rad/s · crabe p95 ${f(res.corner.crabP95, 0)}° (max ${f(res.corner.crabMax, 0)}°) · accélération max ${f(res.corner.accMax)} m/s² (p95 ${f(res.corner.accP95)}) · glisse ${f(res.corner.skate, 3)} · coin coupé de ${f(res.corner.dev * 100, 0)} cm · arrivée à ${f(res.corner.endErr * 100, 1)} cm`);
console.log(`Démarrage / arrêt : accélération max ${f(res.stop.accMax)} m/s² (p95 ${f(res.stop.accP95)}) · glisse au départ ${f(res.stop.skateStart, 3)} · à l'arrêt ${f(res.stop.skateEnd, 3)} · arrivée à ${f(res.stop.endErr * 100, 1)} cm en ${f(res.stop.tEnd, 1)} s`);
console.log(`De chaise à chaise : ${f(res.seat.t, 1)} s · assis ${res.seat.sitting} à ${f(res.seat.err * 100, 1)} cm de sa place · saut max ${f(res.seat.maxJump)} m/s`);
console.log('Erreurs JavaScript :', errs.length ? errs : 'aucune');
if (process.env.MOUV_JSON) console.log(JSON.stringify(res));
let bad = [];
if (process.env.MOUV_STRICT || process.argv.includes('--strict')) {
  for (const [m, r] of Object.entries(res.straight)) { if (r.mean > .12) bad.push(`glisse ${m}`); if (Math.abs(r.g.mean) > 2.5) bad.push(`contact ${m}`); }
  if (res.corner.accMax > 12) bad.push('à-coup dans le virage'); if (res.stop.accMax > 8) bad.push('à-coup au départ/arrêt');
  if (res.corner.endErr > .01 || res.stop.endErr > .01) bad.push('arrivée imprécise'); if (!res.seat.sitting || res.seat.err > .01) bad.push('pas assis à sa place');
  if (errs.length) bad.push('erreurs JS');
  console.log(bad.length ? 'ÉCHEC : ' + bad.join(', ') : 'Tous les seuils sont respectés.');
}
await browser.close();
process.exit(bad.length ? 1 : 0);
