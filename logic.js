/* Règles du jeu sans affichage : partagées par le projecteur (index.html) et le téléphone (player.html),
   et testées automatiquement (npm test). */

/* Identifiant unique de partie : chaque partie a ses propres clés de réponses,
   donc une réponse d'une partie précédente (même code de salle) ne compte jamais. */
export const newGameId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
export const answerKey = (gid, step) => `${gid}_s${step}`;

/* Joueurs inscrits (avec un prénom). */
export const isLive = p => !!(p && p.name);
export const liveIds = players => Object.entries(players || {}).filter(([, p]) => isLive(p)).map(([id]) => id);

/* Nombre de réponses venant de joueurs présents dans la partie. */
export function countAnswered(answers, players) {
  return Object.keys(answers || {}).filter(id => isLive((players || {})[id])).length;
}
/* La question se ferme toute seule quand tous les joueurs présents ont répondu. */
export function allAnswered(answers, players) {
  const n = liveIds(players).length;
  return n > 0 && countAnswered(answers, players) >= n;
}

/* Mémoire locale du téléphone : ne garde que les réponses de la partie en cours. */
export function pruneSent(sent, gid) {
  const o = {};
  if (!gid) return o;
  for (const [k, v] of Object.entries(sent || {})) if (k.startsWith(gid + '_')) o[k] = v;
  return o;
}

/* Ce que le téléphone doit afficher. */
export function phoneMode(state, sent, me) {
  if (!me || !me.name) return 'join';
  const s = state;
  if (!s || s.kind === 'lobby') return 'lobby';
  if (s.kind === 'intro') return 'intro';
  if (s.kind === 'final') return 'final';
  if (s.phase === 'scene') return 'scene';
  if (s.phase === 'reveal') return 'reveal';
  if (sent && sent[s.key] !== undefined) return 'sent';
  if (s.phase === 'closed') return 'closed';
  if (s.phase === 'open') return 'open';
  return 'wait';
}

/* Points d'une question.
   ans : [{pid, v, t}] trié par temps de réponse ; teamOf(pid) -> 0 | 1 */
/* réponse défendable (q.half) : des points, mais moins que la réponse de référence */
export const HALF_PTS = 40;
export function scoreRound(type, q, ans, teamOf) {
  const pts = {}, okSet = new Set(), halfSet = new Set(); let extra = {};
  /* ligne : l'écart compte en pourcentage du curseur (de 0 à q.max, 100 par défaut) */
  const gap = x => Math.abs(+x.v - q.val) * 100 / (q.max || 100);
  const isOk = x => type === 'line' ? gap(x) <= 10 : x.v === q.ok;
  ans.forEach(x => { if (isOk(x)) okSet.add(x.pid); else if (type !== 'line' && Array.isArray(q.half) && q.half.includes(x.v)) halfSet.add(x.pid); });
  if (type === 'line') ans.forEach(x => pts[x.pid] = Math.max(0, Math.round(150 - 3 * gap(x))));
  else {
    const good = ans.filter(x => okSet.has(x.pid));
    good.forEach((x, i) => pts[x.pid] = 100 + Math.round(50 * (1 - i / Math.max(1, good.length))));
    halfSet.forEach(pid => pts[pid] = HALF_PTS);
    if (type === 'race') {
      const firsts = good.slice(0, 3);   // jeu individuel : les trois premières bonnes réponses courent au tableau
      firsts.forEach(x => pts[x.pid] += 50); extra.firsts = firsts.map(x => x.pid);
    }
  }
  if (q.mult > 1) for (const k in pts) pts[k] *= q.mult;     // points doubles (podium éclair)
  return { pts, okSet, halfSet, extra };
}
/* classement pour le podium : score décroissant, puis prénom, puis identifiant (même ordre partout) */
export function podiumTop(list, n = 3) {
  return list.filter(p => p && p.name).slice().sort((a, b) => (b.score || 0) - (a.score || 0) || String(a.name).localeCompare(String(b.name)) || (a.id < b.id ? -1 : 1)).slice(0, n);
}

/* ---------- La fusion à l'aveugle ----------
   Chaque joueur reçoit une consigne secrète (un indice de q.cards) ; son binôme est quelqu'un de l'autre équipe
   qui a la même consigne, donc le comportement opposé. m = { cards: {pid: indice}, paired: {pid: binôme} }. */
/* consignes distribuées à tour de rôle dans chaque équipe : autant de chaque consigne des deux côtés */
export function dealCards(list, n, seed) {
  const out = {};
  [0, 1].forEach(t => list.filter(p => (p.team ? 1 : 0) === t)
    .sort((a, b) => (hash(a.pid + seed) - hash(b.pid + seed)) || (a.pid < b.pid ? -1 : 1))
    .forEach((p, i) => { out[p.pid] = i % n; }));
  return out;
}
/* joueur arrivé en cours de jeu : la consigne la moins distribuée dans son équipe */
export function cardForLate(cards, teamOf, team, n) {
  const c = new Array(n).fill(0);
  Object.entries(cards).forEach(([pid, k]) => { if (teamOf(pid) === team) c[k]++; });
  return c.indexOf(Math.min(...c));
}
/* a pense que b est son binôme : « ok », ou la raison de l'échec */
export function matchCheck(m, teamOf, a, b) {
  if (!b || !(b in m.cards) || !(a in m.cards)) return 'inconnu';
  if (a === b) return 'soi';
  if (m.paired[a]) return 'deja';
  if (teamOf(a) === teamOf(b)) return 'equipe';
  if (m.paired[b]) return 'pris';
  return m.cards[a] === m.cards[b] ? 'ok' : 'carte';
}
/* binômes encore possibles (s'il n'en reste aucun, le jeu se termine tout de suite) */
export function pairsLeft(m, teamOf, n) {
  let k = 0;
  for (let c = 0; c < n; c++) {
    const free = t => Object.keys(m.cards).filter(p => m.cards[p] === c && !m.paired[p] && teamOf(p) === t).length;
    k += Math.min(free(0), free(1));
  }
  return k;
}
/* points : 100 pour chaque joueur qui a trouvé son binôme, jusqu'à 50 de plus pour les premiers */
export function matchScore(pairs) {
  const pts = {};
  pairs.forEach(([a, b], i) => { const g = 100 + Math.round(50 * (1 - i / Math.max(1, pairs.length))); pts[a] = g; pts[b] = g; });
  return pts;
}

/* ---------- placements identiques sur le projecteur et les téléphones ----------
   Au lieu de positions au hasard, chaque position dépend du joueur et de la question :
   tout le monde voit la même scène. */
export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export const rand = seed => (hash(seed) % 100000) / 100000;
/* point dans un disque autour d'une zone (coins) */
export function zoneSpot(zone, pid, key, r = .8) {
  const a = rand(pid + key + 'a') * Math.PI * 2, d = Math.sqrt(rand(pid + key + 'd')) * r;
  return { x: zone.x + Math.cos(a) * d, z: zone.z + Math.sin(a) * d, face: rand(pid + key + 'f') * Math.PI * 2 };
}
/* place sur la ligne 0-100 */
export function lineSpot(v, pid, key, lineX, LINE_Z) {
  return { x: lineX(+v) + (rand(pid + key + 'x') - .5) * .3, z: LINE_Z - .35 + rand(pid + key + 'z') * .7, face: Math.PI };
}
/* attroupement devant le tableau (fusion à l'aveugle) */
export function crowdSpot(pid, key) {
  return { x: -3.5 + rand(pid + key + 'cx') * 7, z: -3.4 - rand(pid + key + 'cz') * 1.2, face: 0, delay: rand(pid + key + 'cd') * 1.5 };
}
/* alignement final : tout le monde ensemble devant le tableau, rangées de 10, ordre stable (par identifiant) */
export function finalSpots(list) {
  const out = {}, L = [...list].sort((a, b) => a.pid < b.pid ? -1 : a.pid > b.pid ? 1 : 0);
  L.forEach(({ pid }, i) => { const row = Math.floor(i / 10), n = Math.min(10, L.length - row * 10), c = i % 10;
    out[pid] = { x: (c - (n - 1) / 2) * .6, z: -2.9 - row * .55, face: 0 }; });
  return out;
}
/* couleur d'un joueur (pastille et prénom), la même sur le projecteur et les téléphones */
export const PCOLORS = ['#3d74d6', '#d8453a', '#2fb36a', '#e08a1e', '#8e5bd6', '#1fa6b8', '#d6489a', '#7a8c2e', '#c2643a', '#4a5fc1'];
export const colorOf = pid => PCOLORS[hash(pid) % PCOLORS.length];
/* gagnant final d'après la moyenne de points par joueur (-1 = égalité) */
export function winner(players) {
  const s = [0, 1].map(t => { const L = Object.values(players || {}).filter(p => isLive(p) && (p.team ? 1 : 0) === t); return L.length ? Math.round(L.reduce((x, p) => x + (p.score || 0), 0) / L.length) : 0; });
  return { avg: s, w: s[0] === s[1] ? -1 : s[0] > s[1] ? 0 : 1 };
}

/* ---------- synchronisation : instantanés publiés par le projecteur ----------
   Le projecteur est la seule source de vérité. Il publie l'état de chaque personnage
   (position, orientation, posture) ; les téléphones l'affichent avec un léger retard
   en interpolant entre deux instantanés : mouvement fluide et identique partout. */
export const BIT = { sit: 1, walk: 2, cheer: 4, sad: 8, talk: 16, hidden: 32, jump: 64, laugh: 128 };
export function packPerson(p) {
  const b = (p.sitting ? BIT.sit : 0) | (p.walking ? BIT.walk : 0) | (p.react === 'cheer' ? BIT.cheer : 0) | (p.react === 'sad' ? BIT.sad : 0) | (p.react === 'laugh' ? BIT.laugh : 0) | (p.talk ? BIT.talk : 0) | (p.hidden ? BIT.hidden : 0) | (p.jump ? BIT.jump : 0);
  const yaw = Math.atan2(Math.sin(p.yaw || 0), Math.cos(p.yaw || 0));
  return [Math.round(p.x * 100), Math.round(p.z * 100), Math.round(yaw * 100), b];
}
export function unpackPerson(v) {
  const [x, z, y, b] = v;
  return { x: x / 100, z: z / 100, yaw: y / 100, sitting: !!(b & BIT.sit), walking: !!(b & BIT.walk), react: b & BIT.cheer ? 'cheer' : b & BIT.sad ? 'sad' : b & BIT.laugh ? 'laugh' : null, talk: !!(b & BIT.talk), hidden: !!(b & BIT.hidden), jump: !!(b & BIT.jump) };
}
const angLerp = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };
/* État de chaque personnage à l'instant rt (temps du projecteur).
   buf : instantanés {t, a:{id:[...]}} triés par t croissant. */
export const GAP = 300;     // un mouvement ne démarre jamais plus de 300 ms avant l'instantané qui le montre
export const TELEPORT = 3;  // au-delà de 3 m entre deux instantanés : déplacement instantané
/* chaque instantané n'est décodé qu'une fois (appelé à chaque image sur le téléphone : pas de travail répété) */
const dec = (s, id) => { const u = s.u || Object.defineProperty(s, 'u', { value: {}, enumerable: false }).u; return u[id] || (u[id] = unpackPerson(s.a[id])); };
export function sampleSnaps(buf, rt) {
  const out = {};
  if (!buf || !buf.length) return out;
  const hold = s => { for (const id in s.a || {}) out[id] = { ...dec(s, id), v: 0 }; return out; };
  if (rt <= buf[0].t) return hold(buf[0]);
  let i = buf.length - 1;
  while (i > 0 && buf[i].t > rt) i--;
  if (i === buf.length - 1) return hold(buf[i]);
  const s0 = buf[i], s1 = buf[i + 1];
  for (const id in s1.a || {}) {
    const p1 = dec(s1, id);
    if (!s0.a || !s0.a[id]) { out[id] = { ...p1, v: 0 }; continue; }
    const p0 = dec(s0, id), dist = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    /* immobile avant : le mouvement a commencé juste avant s1 (pas d'étirement) ;
       déjà en marche : le projecteur a simplement publié moins souvent, on interpole sur tout l'intervalle */
    const t0 = p0.walking ? s0.t : Math.max(s0.t, s1.t - GAP), span = Math.max(1, s1.t - t0), k = Math.min(1, Math.max(0, (rt - t0) / span));
    if (dist > TELEPORT) { out[id] = { ...(k < 1 ? p0 : p1), v: 0 }; continue; }
    const base = k >= 1 ? p1 : p0;
    out[id] = { ...base, x: p0.x + (p1.x - p0.x) * k, z: p0.z + (p1.z - p0.z) * k, yaw: angLerp(p0.yaw, p1.yaw, k),
      walking: k >= 1 ? p1.walking : (p0.walking || p1.walking), v: k >= 1 ? 0 : dist / (span / 1000) };
  }
  return out;
}
/* Retard d'affichage adaptatif : chaque instantané arrive avec un retard réseau variable (latence - latence minimale).
   Pour ne jamais tomber à court d'instantanés (personnages figés puis qui sautent), le téléphone affiche le passé
   avec une marge = intervalle de publication + 90e centile de ces écarts (entre 300 et 750 ms). */
export function makeJitter(interval = 200) {
  const lags = [];
  return {
    add(lag) { if (!(lag >= 0) || !isFinite(lag)) return; lags.push(lag); if (lags.length > 60) lags.shift(); },
    target() {
      if (lags.length < 5) return 300;
      const s = lags.slice().sort((a, b) => a - b), p90 = s[Math.min(s.length - 1, Math.floor(s.length * .9))];
      return Math.max(300, Math.min(750, interval + 60 + p90));
    },
    reset() { lags.length = 0; }
  };
}
/* Horloge : convertit le temps du projecteur en temps local (latence minimale observée). */
export function makeClock() {
  let off = null, sid = null, lastT = -Infinity;
  return {
    /* renvoie true si le projecteur a redémarré (le tampon doit être vidé) */
    sample(hostT, localT, hostSid) {
      let reset = false;
      if (hostSid !== sid || hostT < lastT - 1) { off = null; reset = sid !== null || lastT > -Infinity; sid = hostSid; }
      lastT = hostT;
      const o = localT - hostT; off = off === null ? o : Math.min(off, o);
      return reset;
    },
    toHost: localT => off === null ? null : localT - off,
    get offset() { return off; }
  };
}

/* ---------- placement sans chevauchement ----------
   Le projecteur attribue à chaque joueur la place libre la plus proche de sa cible
   (coin, valeur sur la ligne, devant le tableau), à au moins `gap` mètres des autres
   et hors des meubles. Résultat déterministe : même ordre d'arrivée = mêmes places. */
const OBST = [
  { x0: -5.6, x1: -3.2, z0: -5.65, z1: -4.2 },            // bureau du prof
  { x0: -6.35, x1: 6.35, z0: -3.3, z1: 4.6 }              // tables et chaises
];
const ROUND = [{ x: -7.4, z: 6.0, r: .6 }, { x: 7.4, z: -6.0, r: .6 }, { x: -7.4, z: -6.0, r: .6 }, { x: 7.6, z: .2, r: .5 }];
export function floorOk(p) {
  if (p.x < -7.55 || p.x > 7.55 || p.z < -6.15 || p.z > 6.15) return false;
  if (OBST.some(o => p.x > o.x0 && p.x < o.x1 && p.z > o.z0 && p.z < o.z1)) return false;
  return !ROUND.some(o => Math.hypot(p.x - o.x, p.z - o.z) < o.r);
}
let CAND = null;
function candidates() {
  if (CAND) return CAND;
  CAND = [{ dx: 0, dz: 0 }];
  for (let r = .3; r <= 9; r += .3) { const n = Math.max(6, Math.round(2 * Math.PI * r / .3)); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; CAND.push({ dx: Math.cos(a) * r, dz: Math.sin(a) * r }); } }
  return CAND;
}
export function freeSpot(target, taken, { gap = .62, wx = 1, wz = 1, ok = floorOk } = {}) {
  const C = candidates().map(c => ({ x: target.x + c.dx, z: target.z + c.dz, d: Math.hypot(c.dx * wx, c.dz * wz) })).sort((a, b) => a.d - b.d);
  for (const c of C) if (ok(c) && taken.every(t => Math.hypot(t.x - c.x, t.z - c.z) >= gap)) return { x: Math.round(c.x * 100) / 100, z: Math.round(c.z * 100) / 100 };
  return { x: target.x, z: target.z };
}
