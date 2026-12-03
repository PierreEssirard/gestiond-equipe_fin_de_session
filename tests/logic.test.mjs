// Tests rapides des règles du jeu (aucun navigateur) : node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGameId, answerKey, countAnswered, allAnswered, pruneSent, phoneMode, scoreRound, zoneSpot, lineSpot, crowdSpot, finalSpots, winner, podiumTop, makeJitter } from '../logic.js';
import { GAME, LINES, PROFS } from '../config.js';

const P = { a: { name: 'Ana', team: 0 }, b: { name: 'Ben', team: 1 }, ghost: { score: 3 } };

test('chaque partie a des clés de réponses différentes', () => {
  const g1 = newGameId(), g2 = newGameId();
  assert.notEqual(g1, g2);
  assert.notEqual(answerKey(g1, 3), answerKey(g2, 3));
  assert.match(answerKey(g1, 3), /^[a-z0-9]+_s3$/); // clé valide pour Firebase
});

test('régression : une réponse d’une partie précédente ne ferme pas la question', () => {
  // ancienne partie : tout le monde avait répondu à la question 3
  const old = answerKey('ancienne', 3), now = answerKey('nouvelle', 3);
  const db = { [old]: { a: { v: 1 }, b: { v: 2 } } };
  assert.equal(allAnswered(db[now] || {}, P), false);
  // le téléphone oublie ses anciennes réponses et montre les boutons
  const sent = pruneSent({ [old]: 1 }, 'nouvelle');
  assert.deepEqual(sent, {});
  assert.equal(phoneMode({ kind: 'q', phase: 'open', key: now }, sent, P.a), 'open');
});

test('la question se ferme seulement quand tous les joueurs présents ont répondu', () => {
  assert.equal(allAnswered({}, {}), false);
  assert.equal(allAnswered({ a: { v: 1 } }, P), false);
  assert.equal(allAnswered({ a: { v: 1 }, intrus: { v: 2 } }, P), false); // réponse d'un joueur absent : ignorée
  assert.equal(countAnswered({ a: { v: 1 }, intrus: { v: 2 } }, P), 1);
  assert.equal(allAnswered({ a: { v: 1 }, b: { v: 0 } }, P), true);
});

test('pruneSent garde les réponses de la partie en cours', () => {
  assert.deepEqual(pruneSent({ g1_s3: 1, g2_s3: 0, g1_s4: true }, 'g1'), { g1_s3: 1, g1_s4: true });
  assert.deepEqual(pruneSent({ g1_s3: 1 }, undefined), {});
});

test('affichage du téléphone selon l’état', () => {
  const me = P.a, k = 'g_s3';
  assert.equal(phoneMode(null, {}, null), 'join');
  assert.equal(phoneMode(null, {}, me), 'lobby');
  assert.equal(phoneMode({ kind: 'intro' }, {}, me), 'intro');
  assert.equal(phoneMode({ kind: 'q', phase: 'scene', key: k }, {}, me), 'scene');
  assert.equal(phoneMode({ kind: 'q', phase: 'open', key: k }, {}, me), 'open');
  assert.equal(phoneMode({ kind: 'q', phase: 'open', key: k }, { [k]: 2 }, me), 'sent');
  assert.equal(phoneMode({ kind: 'q', phase: 'open', key: k }, { [k]: false }, me), 'sent'); // « Faux » est une vraie réponse
  assert.equal(phoneMode({ kind: 'q', phase: 'closed', key: k }, {}, me), 'closed');
  assert.equal(phoneMode({ kind: 'q', phase: 'reveal', key: k }, {}, me), 'reveal');
  assert.equal(phoneMode({ kind: 'final' }, {}, me), 'final');
});

const team = id => (P[id] || { team: id.startsWith('b') ? 1 : 0 }).team;
test('points : bonne réponse + bonus de rapidité', () => {
  const r = scoreRound('corners', { ok: 1 }, [{ pid: 'a', v: 1, t: 1 }, { pid: 'b', v: 1, t: 2 }, { pid: 'c', v: 0, t: 3 }], team);
  assert.equal(r.pts.a, 150); assert.equal(r.pts.b, 125); assert.equal(r.pts.c, undefined);
  assert.ok(r.okSet.has('a') && !r.okSet.has('c'));
});
test('points : vrai / faux accepte false comme bonne réponse', () => {
  const r = scoreRound('standsit', { ok: false }, [{ pid: 'a', v: false, t: 1 }, { pid: 'b', v: true, t: 2 }], team);
  assert.ok(r.okSet.has('a')); assert.ok(!r.okSet.has('b'));
});
test('points : ligne (plus on est proche, plus on gagne)', () => {
  const r = scoreRound('line', { val: 80 }, [{ pid: 'a', v: 80 }, { pid: 'b', v: 70 }, { pid: 'c', v: 10 }], team);
  assert.equal(r.pts.a, 150); assert.equal(r.pts.b, 120); assert.equal(r.pts.c, 0);
  assert.ok(r.okSet.has('b') && !r.okSet.has('c'));
});
test('points : ligne de 0 à 10, l’écart compte en pourcentage du curseur', () => {
  const r = scoreRound('line', { val: 4, max: 10 }, [{ pid: 'a', v: 4 }, { pid: 'b', v: 5 }, { pid: 'c', v: 7 }, { pid: 'd', v: 10 }], team);
  assert.equal(r.pts.a, 150); assert.equal(r.pts.b, 120); assert.equal(r.pts.c, 60); assert.equal(r.pts.d, 0);
  assert.ok(r.okSet.has('a') && r.okSet.has('b') && !r.okSet.has('c'));
});
test('points : course, +50 aux trois premières bonnes réponses (jeu individuel)', () => {
  const r = scoreRound('race', { ok: 2 }, [{ pid: 'a', v: 2, t: 1 }, { pid: 'b', v: 2, t: 2 }, { pid: 'a2', v: 2, t: 3 }], team);
  assert.deepEqual(r.extra.firsts, ['a', 'b', 'a2']);
  assert.equal(r.pts.a, 200);
});
import { dealCards, cardForLate, matchCheck, pairsLeft, matchScore } from '../logic.js';
test('fusion à l’aveugle : consignes réparties pareil dans les deux équipes, distribution identique partout', () => {
  const list = []; for (let i = 0; i < 9; i++) list.push({ pid: 's' + i, team: 0 }, { pid: 'd' + i, team: 1 });
  const c = dealCards(list, 3, 'partie1');
  for (const t of ['s', 'd']) for (let k = 0; k < 3; k++) assert.equal(Object.keys(c).filter(p => p[0] === t && c[p] === k).length, 3, `équipe ${t}, consigne ${k}`);
  assert.deepEqual(dealCards(list, 3, 'partie1'), c, 'même tirage sur le projecteur, à chaque fois');
  const tm = p => p[0] === 'd' ? 1 : 0;
  assert.equal(cardForLate({ s0: 0, s1: 1, d0: 0 }, tm, 0, 3), 2, 'retardataire : la consigne la moins donnée dans son équipe');
});
test('fusion à l’aveugle : un binôme = l’autre équipe et la même consigne ; chacun une seule fois', () => {
  const tm = p => p[0] === 'd' ? 1 : 0, m = { cards: { s0: 0, s1: 1, s2: 0, d0: 0, d1: 1 }, paired: {} };
  assert.equal(matchCheck(m, tm, 's0', 'd0'), 'ok');
  assert.equal(matchCheck(m, tm, 's0', 'd1'), 'carte');
  assert.equal(matchCheck(m, tm, 's0', 's2'), 'equipe');
  assert.equal(matchCheck(m, tm, 's0', 's0'), 'soi');
  assert.equal(matchCheck(m, tm, 's0', 'x9'), 'inconnu');
  assert.equal(pairsLeft(m, tm, 2), 2);
  m.paired = { s0: 'd0', d0: 's0' };
  assert.equal(matchCheck(m, tm, 's2', 'd0'), 'pris', 'déjà en binôme avec quelqu’un d’autre');
  assert.equal(matchCheck(m, tm, 's0', 'd1'), 'deja');
  assert.equal(pairsLeft(m, tm, 2), 1, 'reste s1 et d1');
  const pts = matchScore([['s0', 'd0'], ['s1', 'd1']]);
  assert.equal(pts.s0, 150); assert.equal(pts.d0, 150); assert.equal(pts.s1, 125); assert.equal(pts.d1, 125); assert.equal(pts.s2, undefined);
});

test('configuration : questions cohérentes', () => {
  assert.equal(GAME.teams.length, 2);
  assert.equal(GAME.corners.length, 4);
  for (const a of GAME.acts) {
    assert.ok(['corners', 'line', 'standsit', 'race', 'match'].includes(a.type), a.type);
    assert.ok(a.name && a.rule, 'activité sans nom ou consigne');
    assert.ok(a.qs.length > 0);
    for (const q of a.qs) {
      assert.ok(q.q && q.q.length > 5, 'question vide');
      assert.ok(q.t >= 5, 'temps trop court');
      if (a.type === 'line') {
        assert.ok(q.max === undefined || (Number.isInteger(q.max) && q.max >= 5 && q.max <= 100), 'fin du curseur entre 5 et 100');
        assert.ok(Number.isInteger(q.val) && q.val >= 0 && q.val <= (q.max || 100), 'valeur de ligne hors du curseur');
        /* la réponse doit être sur une diapo montrée avant le jeu (diapos 1 à 19), et l'explication le dit */
        assert.ok(Number.isInteger(q.diapo) && q.diapo >= 1 && q.diapo <= 19, `ligne : diapo manquante pour « ${q.q} »`);
        assert.ok(q.why.includes(`diapo ${q.diapo}`), `ligne : l'explication ne cite pas la diapo ${q.diapo}`);
        assert.ok(q.ans === undefined || String(q.ans).includes(String(q.val)), `ligne : « ${q.ans} » ne correspond pas à ${q.val}`);
        assert.equal(NARR.reveal(a, q, GAME.corners), `La réponse était ${q.ans ?? q.val}.`);
      }
      else if (a.type === 'standsit') assert.equal(typeof q.ok, 'boolean');
      else if (a.type === 'match') {
        assert.ok(q.cards.length >= 2, 'au moins deux consignes');
        for (const c of q.cards) { assert.ok(c.dim && c.score, 'consigne sans dimension'); for (const k of ['play', 'find', 'short']) assert.equal(c[k].length, 2, `${c.dim} : ${k} pour les deux équipes`); }
        assert.ok(q.why && q.t >= 30);
      }
      else {
        assert.ok(q.opts.length >= 2 && q.opts.length <= 4, 'de 2 à 4 choix');
        assert.ok(Number.isInteger(q.ok) && q.ok >= 0 && q.ok < q.opts.length, 'bonne réponse hors des choix');
        for (const h of q.half || []) assert.ok(Number.isInteger(h) && h >= 0 && h < q.opts.length && h !== q.ok, 'réponse défendable invalide');
        if (q.notes) assert.equal(q.notes.length, q.opts.length, 'une note par choix');
        assert.ok(q.why, 'explication manquante');
      }
      if (a.type === 'race') assert.ok(Array.isArray(q.scene) && q.scene.length > 0, 'course sans scène');
      for (const [w, t] of q.scene || []) { assert.ok(['k', 'mi'].includes(w), 'acteur inconnu ' + w); assert.ok(t.length > 0); }
      if (q.sit) assert.ok(q.title && q.ask && q.opts && q.who, 'situation sans titre, question ou présentateur');
    }
  }
});
test('situations : les quatre du diapo, dans l’ordre, avec leurs réponses de référence (B, C, A, B)', () => {
  const sits = GAME.acts.flatMap(a => a.qs.filter(q => q.sit).map(q => ({ ...q, type: a.type })));
  assert.deepEqual(sits.map(q => q.sit), [1, 2, 3, 4], 'numérotées dans l’ordre du diapo');
  assert.deepEqual(sits.map(q => q.title), ['Un risque reste silencieux en réunion', 'Un commentaire est pris pour un reproche', 'Le partenaire souhaite construire la relation', 'Un message ambigu à distance']);
  assert.deepEqual(sits.map(q => GAME.corners[q.ok].l), ['B', 'C', 'A', 'B']);
  assert.deepEqual(sits.map(q => q.who), ['Arthur', 'Pierre E.', 'Pierre-Louis', 'Malcom']);
  for (const q of sits) { assert.equal(q.opts.length, 3, 'A, B ou C'); assert.equal(q.t, 45, 'vote de 45 s'); assert.ok(['corners', 'race'].includes(q.type)); }
});
test('activités : les cinq jeux, deux questions au plus chacun, le podium éclair à la fin', () => {
  assert.deepEqual(GAME.acts.map(a => a.type), ['corners', 'line', 'standsit', 'race', 'corners']);
  const last = GAME.acts[GAME.acts.length - 1];
  assert.ok(last.podium && last.qs.every(q => q.mult === 2 && q.opts.length === 4), 'podium éclair : points doubles, quatre coins');
  for (const k of ['start', 'cheer']) assert.ok(LINES.podium[k].length, 'réplique du podium : ' + k);
  for (const a of GAME.acts) assert.ok(a.qs.length >= 1 && a.qs.length <= 2, `${a.name} : ${a.qs.length} questions`);
});
test('téléphone : retard d’affichage adapté au réseau (300 ms au calme, plus si le wifi est irrégulier, 750 ms au plus)', () => {
  const j = makeJitter(200); assert.equal(j.target(), 300);
  for (let i = 0; i < 30; i++) j.add(i % 3 ? 10 : 30); assert.equal(j.target(), 300, 'réseau régulier');
  for (let i = 0; i < 60; i++) j.add(i % 4 ? 40 : 350); assert.ok(j.target() >= 600 && j.target() <= 620, 'à-coups de 350 ms absorbés : ' + j.target());
  for (let i = 0; i < 60; i++) j.add(5000); assert.equal(j.target(), 750, 'jamais plus de 750 ms');
});
test('podium éclair : points doubles et classement stable', () => {
  const r = scoreRound('corners', { ok: 0, mult: 2 }, [{ pid: 'a', v: 0 }, { pid: 'b', v: 1 }], team);
  assert.ok(r.pts.a >= 200 && r.pts.a <= 300); assert.equal(r.pts.b, undefined);
  const top = podiumTop([{ id: 'x', name: 'Zoé', score: 300 }, { id: 'y', name: 'Alice', score: 300 }, { id: 'z', name: 'Bruno', score: 500 }, { id: 'w', name: 'Léa', score: 10 }, { id: 'v', score: 999 }]);
  assert.deepEqual(top.map(p => p.id), ['z', 'y', 'x'], 'score, puis prénom ; sans prénom, pas sur le podium');
});
test('points : réponse défendable = 40 points, sans bonus ; réponse de référence = 100 et plus', () => {
  const q = { ok: 1, half: [2] }, r = scoreRound('corners', q, [{ pid: 'a', v: 1 }, { pid: 'b', v: 2 }, { pid: 'c', v: 0 }], team);
  assert.ok(r.okSet.has('a') && r.pts.a >= 100);
  assert.ok(r.halfSet.has('b') && !r.okSet.has('b')); assert.equal(r.pts.b, 40);
  assert.equal(r.pts.c, undefined); assert.ok(!r.halfSet.has('c'));
  assert.equal(scoreRound('corners', { ok: 0 }, [{ pid: 'a', v: 1 }], team).halfSet.size, 0, 'sans half, rien de défendable');
});
test('répliques : profs connus et « Tabarnak » rare', () => {
  const all = JSON.stringify(LINES);
  for (const m of all.matchAll(/\["(\w+)",/g)) assert.ok(PROFS[m[1]] || ['N', 'k', 'mi'].includes(m[1]), 'locuteur inconnu ' + m[1]);
  assert.ok((all.match(/tabarnak/gi) || []).length <= 3, 'trop de Tabarnak');
  assert.ok((all.match(/vilains/gi) || []).length <= 3, 'trop de « vilains étudiants »');
});

test('placements identiques sur tous les écrans (déterministes)', () => {
  const Z = { x: 6.5, z: 5.3 };
  assert.deepEqual(zoneSpot(Z, 'pA', 'g_s3'), zoneSpot(Z, 'pA', 'g_s3'));
  assert.notDeepEqual(zoneSpot(Z, 'pA', 'g_s3'), zoneSpot(Z, 'pB', 'g_s3'));
  const z = zoneSpot(Z, 'pA', 'g_s3'); assert.ok(Math.hypot(z.x - Z.x, z.z - Z.z) <= .8 + 1e-9);
  assert.deepEqual(lineSpot(40, 'pA', 'k', v => 5 - v / 10, 5.55), lineSpot(40, 'pA', 'k', v => 5 - v / 10, 5.55));
  assert.deepEqual(crowdSpot('pA', 'k'), crowdSpot('pA', 'k'));
  const L = [{ pid: 'b', team: 1 }, { pid: 'a', team: 0 }, { pid: 'c', team: 0 }];
  assert.deepEqual(finalSpots(L), finalSpots([...L].reverse())); // l'ordre d'arrivée ne change rien
  const F = finalSpots(L); assert.equal(new Set(Object.values(F).map(f => f.x)).size, 3, 'trois places distinctes'); assert.ok(Math.abs(F.a.x + F.c.x) < 1e-9, 'rangée centrée');
});
test('gagnant final', () => {
  assert.equal(winner({ a: { name: 'a', team: 0, score: 300 }, b: { name: 'b', team: 1, score: 100 } }).w, 0);
  assert.equal(winner({ a: { name: 'a', team: 0, score: 100 }, b: { name: 'b', team: 1, score: 100 } }).w, -1);
});

import { packPerson, unpackPerson, sampleSnaps, makeClock, GAP } from '../logic.js';
test('instantanés : encodage compact sans perte utile', () => {
  const p = { x: 1.234, z: -4.567, yaw: 7, sitting: true, walking: false, react: 'cheer', talk: true, hidden: false };
  const q = unpackPerson(packPerson(p));
  assert.equal(q.x, 1.23); assert.equal(q.z, -4.57); assert.ok(Math.abs(Math.sin(q.yaw) - Math.sin(7)) < .01);
  assert.equal(q.sitting, true); assert.equal(q.react, 'cheer'); assert.equal(q.talk, true); assert.equal(q.hidden, false);
  assert.ok(packPerson({ x: 0, z: 0, yaw: 0 }).every(Number.isFinite));
});
test('instantanés : interpolation fluide entre deux positions', () => {
  const P = (x, z, o = {}) => packPerson({ x, z, yaw: 0, ...o });
  const buf = [{ t: 1000, a: { a: P(0, 0) } }, { t: 1200, a: { a: P(1, 0, { walking: true }) } }, { t: 1400, a: { a: P(2, 0) } }];
  assert.equal(sampleSnaps(buf, 900).a.x, 0);              // avant : premier état
  assert.equal(sampleSnaps(buf, 1100).a.x, .5);            // au milieu
  assert.ok(sampleSnaps(buf, 1100).a.walking);
  assert.equal(sampleSnaps(buf, 1300).a.x, 1.5);
  assert.equal(sampleSnaps(buf, 5000).a.x, 2);             // après : dernier état, à l'arrêt
  assert.equal(sampleSnaps(buf, 5000).a.walking, false);
  assert.deepEqual(sampleSnaps([], 1000), {});
});
test('instantanés : après une longue pause, le départ n’est pas étiré', () => {
  const P = x => packPerson({ x, z: 0, yaw: 0 });
  const buf = [{ t: 0, a: { a: P(0) } }, { t: 10000, a: { a: P(.3) } }];
  assert.equal(sampleSnaps(buf, 5000).a.x, 0);              // immobile jusqu'à 300 ms avant
  assert.equal(sampleSnaps(buf, 10000 - GAP / 2).a.x, .15);
});
test('instantanés : projecteur lent pendant une marche = mouvement continu, sans saccade', () => {
  const P = (x, w) => packPerson({ x, z: 0, yaw: 0, walking: w });
  const buf = [{ t: 0, a: { a: P(0, true) } }, { t: 1000, a: { a: P(1.3, true) } }];
  assert.equal(sampleSnaps(buf, 500).a.x, .65);
});
test('instantanés : téléportation et personnages qui arrivent ou partent', () => {
  const P = x => packPerson({ x, z: 0, yaw: 0 });
  const buf = [{ t: 0, a: { a: P(0), gone: P(1) } }, { t: 200, a: { a: P(6), b: P(2) } }];
  assert.equal(sampleSnaps(buf, 100).a.x, 0);               // 6 m en 200 ms : pas de glissade
  assert.equal(sampleSnaps(buf, 200).a.x, 6);
  assert.equal(sampleSnaps(buf, 100).b.x, 2);               // nouveau : apparaît directement
  assert.equal(sampleSnaps(buf, 100).gone, undefined);      // parti : retiré
});
test('horloge : latence minimale et redémarrage du projecteur', () => {
  const c = makeClock();
  assert.equal(c.toHost(5000), null);
  c.sample(1000, 5300, 'x'); c.sample(1200, 5450, 'x'); c.sample(1400, 5800, 'x');
  assert.equal(c.offset, 4250); assert.equal(c.toHost(6250), 2000);
  assert.equal(c.sample(1600, 5900, 'x'), false);
  assert.equal(c.sample(50, 6000, 'y'), true);              // nouveau projecteur : on repart de zéro
  assert.equal(c.offset, 5950);
});

import { freeSpot, floorOk } from '../logic.js';
test('placement : 30 joueurs dans le même coin, sans chevauchement ni meuble', () => {
  for (const Z of [{ x: -6.5, z: -4.7 }, { x: 6.5, z: -4.7 }, { x: -6.5, z: 5.3 }, { x: 6.5, z: 5.3 }]) {
    const taken = [{ x: -2.7, z: -5.3 }, { x: .5, z: -5.4 }];
    for (let i = 0; i < 30; i++) taken.push(freeSpot(Z, taken));
    for (let i = 0; i < taken.length; i++) for (let j = i + 1; j < taken.length; j++) assert.ok(Math.hypot(taken[i].x - taken[j].x, taken[i].z - taken[j].z) >= .61, 'chevauchement');
    taken.slice(2).forEach(p => assert.ok(floorOk(p), 'dans un meuble ou un mur : ' + JSON.stringify(p)));
    assert.ok(Math.hypot(taken[2].x - Z.x, taken[2].z - Z.z) < .01, 'le premier arrivé est au centre du coin');
  }
});
test('placement : sur la ligne, on s’écarte vers l’avant ou l’arrière plutôt que de changer de valeur', () => {
  const taken = [], T = { x: 0, z: 5.55 };
  for (let i = 0; i < 3; i++) taken.push(freeSpot(T, taken, { wx: 3 }));
  assert.ok(taken.slice(0, 2).every(p => Math.abs(p.x) < .35), JSON.stringify(taken)); // deux rangées dans le couloir du fond
  assert.ok(Math.abs(taken[2].x) < .75, JSON.stringify(taken));                      // la troisième juste à côté
});
test('placement : obstacles', () => {
  assert.equal(floorOk({ x: 0, z: 0 }), false);       // tables
  assert.equal(floorOk({ x: -4.4, z: -4.9 }), false); // bureau du prof
  assert.equal(floorOk({ x: 9, z: 0 }), false);       // hors salle
  assert.equal(floorOk({ x: 0, z: -4.5 }), true);     // devant le tableau
});

/* ---------- voix ---------- */
import { allLines, keyFor, NARR } from '../voices.js';
import { ELEVEN } from '../config.js';
import { sampleSnaps as sample2, packPerson as pack2 } from '../logic.js';

test('voix : chaque réplique a une voix ElevenLabs et une clé unique', () => {
  const L = allLines(GAME, LINES), keys = new Map();
  for (const l of L) {
    assert.ok(ELEVEN.voices[l.who], 'voix manquante pour ' + l.who);
    const k = keyFor(l.who, l.text);
    if (keys.has(k)) assert.equal(keys.get(k), l.text, 'deux répliques différentes avec la même clé : ' + k);
    keys.set(k, l.text);
  }
  assert.ok(L.length > 60);
});

test('instantanés : un même tampon donne toujours le même résultat (cache de décodage sans effet de bord)', () => {
  const p = (x, z, w) => pack2({ x, z, yaw: 0, walking: w });
  const buf = [{ t: 0, a: { a: p(0, 0, false), b: p(1, 1, false) } }, { t: 200, a: { a: p(1, 0, true), b: p(1, 1, false) } }, { t: 400, a: { a: p(2, 0, true) } }];
  const r1 = sample2(buf, 300), r2 = sample2(buf, 300);
  assert.deepEqual(r1, r2);
  r1.a.x = 99; r1.b && (r1.b.x = 99);                 // modifier un résultat ne doit pas toucher les suivants
  assert.deepEqual(sample2(buf, 300), r2);
  assert.deepEqual(Object.keys(buf[0]), ['t', 'a']);  // le cache n'apparaît pas dans l'instantané (envoi réseau, comparaison)
  assert.equal(sample2(buf, 500).b, undefined);       // personnage parti : plus affiché
});

/* ---------- répliques des profs ---------- */
import { spoken as spoken2 } from '../voices.js';
test('répliques : expressions de Philippe garanties à chaque partie, réserves assez grandes pour ne rien répéter', () => {
  const all = JSON.stringify(LINES);
  assert.ok(!/tabarnak/i.test(all), 'tabarnak remplacé par tabarouette');
  const count = (arr, re) => arr.filter(([, t]) => re.test(t)).length, tab = /Tabarouette/;
  // moments toujours joués : consignes des activités présentes, échanges des profs propres aux questions, bilan de la fusion (quel qu'il soit)
  const types = new Set(GAME.acts.map(a => a.type));
  let always = [...types].reduce((n, t) => n + count(LINES.intro[t] || [], tab), 0);
  always += GAME.acts.reduce((n, a) => n + a.qs.reduce((m, q) => m + count(q.talk || [], tab), 0), 0);
  if (types.has('match')) always += Math.min(count(LINES.matchGreat, tab), count(LINES.matchMid, tab), count(LINES.matchBad, tab));
  assert.ok(always >= 3, `Tabarouette ${always} fois seulement`);
  assert.ok(GAME.acts.some(a => a.type === 'line' || a.qs.some(q => q.claude)), 'la blague sur Claude a une question où passer');
  assert.deepEqual(LINES.sitDown[0], ['P', 'Tout le monde s’assoit !', 'sit']);
  const nv = [...LINES.lobby, ...LINES.final].reduce((n, [w, t]) => n + (w === 'P' ? (t.match(/vilains étudiants/g) || []).length : 0), 0);
  assert.ok(nv >= 2, 'vilains étudiants au moins 2 fois');
  assert.equal(LINES.claude[0][0], 'P'); assert.match(LINES.claude[0][1], /CréH, arrête d’utiliser Claude/);
  assert.equal(LINES.youhou[0][0], 'P'); assert.equal(LINES.youhou[0][2], 'youhou'); assert.match(LINES.youhou[0][1], /^YOUHOU/);
  assert.equal(LINES.youhou[1][0], 'M'); assert.match(LINES.youhou[1][1], /^Ha ha/);
  const nq = GAME.acts.filter(a => a.type !== 'match').reduce((n, a) => n + a.qs.length, 0);
  for (const k of ['great', 'mid', 'bad']) {
    assert.ok(LINES[k].length >= nq, `${k} : ${LINES[k].length} échanges pour ${nq} questions`);
    assert.ok(LINES[k].some(ex => ex.some(([w, t]) => w === 'M' && /^Ha\b/.test(t))), 'Mélanie rit dans ' + k);
  }
  assert.ok(LINES.waiting.length >= GAME.acts.reduce((n, a) => n + a.qs.length, 0) - 2);
  const texts = [], walk = x => { if (Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string') texts.push(x[0] + '|' + x[1]); else if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') Object.values(x).forEach(walk); };
  walk(LINES); GAME.acts.forEach(a => { walk(a.intro || []); a.qs.forEach(q => walk(q.talk || [])); });
  assert.equal(new Set(texts).size, texts.length, 'aucune réplique écrite deux fois');
});
test('prononciation : « CréH » se dit « cré » puis H, le cri n’est pas épelé', () => {
  assert.equal(spoken2('CréH, arrête'), 'Cré-ache, arrête');
  assert.equal(spoken2('YOUHOUUUUU !'), 'Youhouuuuuuuuuu !!!');
});
test('instantanés : le saut et le rire passent aux téléphones', () => {
  const q = unpackPerson(packPerson({ x: 1, z: 2, yaw: 0, jump: true, react: 'laugh' }));
  assert.equal(q.jump, true); assert.equal(q.react, 'laugh');
  assert.equal(unpackPerson(packPerson({ x: 0, z: 0, yaw: 0 })).jump, false);
});
import { voiceSettings, voiceText } from '../config.js';
import { readFileSync, existsSync } from 'node:fs';
import { JEU } from '../tools/voix-jeu.js';
test('voix : chaque réplique a son jeu d’acteur pour ElevenLabs v4 (balises en mots simples)', () => {
  for (const l of allLines(GAME, LINES)) {
    const k = keyFor(l.who, l.text), j = JEU[k];
    assert.ok(j, `jeu d’acteur manquant : ${l.who} « ${l.text} » (compléter tools/voix-jeu.txt puis lancer node tools/voix-jeu.mjs)`);
    for (const t of j.match(/\[[^\]]*\]/g) || []) assert.ok(/^\[[a-z ]+\]$/i.test(t), `balise « ${t} » : des mots simples, sans trait d’union`);
  }
});
test('Babillage : une seule réplique de Philippe, criée, avec son clip dans le dépôt', () => {
  assert.deepEqual(LINES.babil, [['P', 'Babillage !']]);
  assert.equal(voiceText('P', 'Babillage !'), 'BABILLAGE !');
  assert.equal(voiceText('P', 'Bonjour'), null);
  assert.ok(voiceSettings('P', 'Babillage !').stability < voiceSettings('P', 'Bonjour').stability, 'plus expressif que d’habitude');
  assert.ok(allLines(GAME, LINES).some(l => l.who === 'P' && l.text === 'Babillage !'), 'la réplique fait partie des voix à générer');
  const repo = JSON.parse(readFileSync(new URL('../voix/index.json', import.meta.url), 'utf8')), all = new Set(allLines(GAME, LINES).map(l => keyFor(l.who, l.text)));
  assert.ok(repo.includes(keyFor('P', 'Babillage !')), 'clip « Babillage ! » listé dans voix/index.json');
  for (const k of repo) {
    assert.ok(existsSync(new URL(`../voix/${k}.mp3`, import.meta.url)), `voix/${k}.mp3 manquant`);
    assert.ok(all.has(k), `voix/${k}.mp3 ne correspond à aucune réplique`);
  }
});
import { genreDuPrenom } from '../prenoms.js';
import { LOOK, POOL, genreDe, choisirTenue, tenue } from '../avatars.js';
test('prénoms : homme ou femme (France et Québec), composés, accents, majuscules ; mixtes et inconnus laissés au joueur', () => {
  const m = ['Pierre-Nicolas', 'Philippe', 'Jean-François', 'Maxime', 'Pier-Luc', 'Mohamed', 'Félix', 'RAPHAËL', 'Louis-Philippe', 'Zachary', 'Gaël', 'Noël', 'Pierre Essirard'];
  const f = ['Mélanie', 'Camille', 'Romane', 'Marie-Ève', 'Marie-Pier', 'Andréanne', 'Laurence', 'Frédérique', 'Inès', 'Gaëlle', 'Noëlle', 'Maude', 'julie'];
  for (const n of m) assert.equal(genreDuPrenom(n), 'm', n);
  for (const n of f) assert.equal(genreDuPrenom(n), 'f', n);
  for (const n of ['Dominique', 'Charlie', 'Sasha', '', 'X', '42']) assert.equal(genreDuPrenom(n), null, n);
});
test('avatars : tenue d’homme ou de femme selon le prénom ou le choix du joueur, sans jumeaux tant que possible', () => {
  assert.equal(genreDe({ name: 'Bruno' }), 'm'); assert.equal(genreDe({ name: 'Alice' }), 'f');
  assert.equal(genreDe({ name: 'Dominique' }), 'x'); assert.equal(genreDe({ name: 'Dominique', g: 'f' }), 'f'); assert.equal(genreDe({ name: 'Alice', g: 'm' }), 'm');
  const prises = [];
  for (let i = 0; i < POOL.m.length; i++) { const k = choisirTenue('h' + i, 'm', prises); assert.ok(POOL.m.includes(k)); assert.ok(!prises.includes(k), 'pas de jumeau'); prises.push(k); }
  assert.ok(POOL.m.includes(choisirTenue('h99', 'm', prises)), 'classe pleine : une tenue d’homme quand même');
  for (const k of POOL.m) assert.ok(/^s_(ben|leonard)$/.test(LOOK[k][0]) && LOOK[k][1], 'homme : jamais la tenue de Mike ou de Klaus ' + k);
  for (const k of POOL.f) assert.ok(/^s_(kate|jody|megan|suzie)$/.test(LOOK[k][0]), 'femme ' + k);
  assert.equal(choisirTenue('p1', 'f', []), choisirTenue('p1', 'f', []), 'même résultat sur le projecteur et les téléphones');
  const t = tenue('leo_c', 'p1'); assert.equal(t.model, 's_leonard'); assert.equal(t.variant, 'leo_c'); assert.ok(t.hair); assert.ok(t.scale > .95 && t.scale < 1.05);
});
test('avatars : chaque texture de tenue existe en deux tailles (projecteur et téléphone), chaque modèle aussi', () => {
  for (const [k, [model, ...tex]] of Object.entries(LOOK)) {
    assert.ok(existsSync(new URL(`../assets/${model}.glb`, import.meta.url)), `${k} : ${model}.glb`);
    for (const t of tex.filter(Boolean)) for (const sfx of ['', '_m']) assert.ok(existsSync(new URL(`../assets/var/${t}${sfx}.webp`, import.meta.url)), `${k} : var/${t}${sfx}.webp`);
  }
});
