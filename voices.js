/* Textes parlés du jeu, partagés entre l'écran (index.html) et le script
   de génération ElevenLabs (tools/generer-voix.mjs).
   Chaque réplique a une clé stable (qui + texte) qui donne le nom du fichier audio. */

export function keyFor(who, text) {
  let h = 2166136261;
  for (const c of who + '|' + text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return who + '_' + (h >>> 0).toString(16).padStart(8, '0');
}

/* Texte envoyé à la synthèse (sans guillemets typographiques, montants lisibles). */
export const spoken = t => t.replace(/[«»]/g, '').replace(/(\d+(?:,\d+)?) ?G\$/g, '$1 milliards de dollars')
  .replace(/CréH/g, 'Cré-ache')                                         // prénom : « cré » puis la lettre H
  .replace(/\b(\d{1,2}) h (\d{2})\b/g, '$1 heures $2').replace(/\b(\d{1,2}) h\b/g, '$1 heures')   // « 16 h » : seize heures
  .replace(/\bYOUHOU+ *!*/g, 'Youhouuuuuuuuuu !!!')                     // un long cri (1,8 s), pas des lettres épelées
  .replace(/\s+/g, ' ').trim();

export const NARR = {
  welcome: 'Bienvenue dans Choc des cultures. Scannez le code à l’écran avec votre téléphone pour rejoindre la partie.',
  intro: (i, a) => `Activité ${i + 1} : ${a.name}. ${a.rule}`,
  /* une situation du diapo : « Situation 2. Titre. Situation. Question ? » ; sinon la question seule */
  question: (a, q) => q.sit ? `Situation ${q.sit}. ${q.title}. ${q.q} ${q.ask}` : (a.type === 'standsit' ? 'Vrai ou faux ? ' : '') + q.q,
  reveal: (a, q, corners) => a.type === 'line' ? `La réponse était ${q.ans ?? q.val}.` : a.type === 'standsit' ? `C’était ${q.ok ? 'vrai' : 'faux'}.` : a.type === 'match' ? null
    : a.refLabel ? `${a.refLabel} : ${corners[q.ok].l}. ${q.opts[q.ok]}` : `Bonne réponse : ${corners[q.ok].l}, ${q.opts[q.ok]}.`,
  final: (w, teams) => w < 0 ? 'Égalité parfaite ! La fusion est réussie.' : teams[w].name + ' remporte la partie !'
};

/* Toutes les répliques possibles : [{ who, text }]. who = N (narrateur), M, P, k (Klaus), mi (Mike). */
export function allLines(GAME, LINES) {
  const out = [], add = (who, text) => { if (text) out.push({ who, text }); };
  const pairs = arr => arr.forEach(([w, t]) => add(w, t));
  add('N', NARR.welcome);
  GAME.acts.forEach((a, i) => {
    add('N', NARR.intro(i, a));
    (a.intro || []).forEach(([w, t]) => add(w, t));
    a.qs.forEach((q, qi) => {
      add('N', NARR.question(a, q, qi));
      add('N', NARR.reveal(a, q, GAME.corners));
      (q.scene || []).forEach(([w, t]) => add(w === 'k' ? 'k' : 'mi', t));
      pairs(q.talk || []);
    });
  });
  [-1, 0, 1].forEach(w => add('N', NARR.final(w, GAME.teams)));
  pairs(LINES.lobby);
  Object.values(LINES.intro).forEach(pairs);
  ['lobbyMore', 'waiting', 'great', 'mid', 'bad', 'none'].forEach(k => (LINES[k] || []).forEach(pairs));
  Object.values(LINES.podium || {}).forEach(pairs);
  ['claude', 'waitMatch', 'tenSec', 'sitDown', 'youhou', 'babil', 'raceWin', 'matchGreat', 'matchMid', 'matchBad', 'final'].forEach(k => pairs(LINES[k] || []));
  const seen = new Set();
  return out.filter(l => { const k = keyFor(l.who, l.text); if (seen.has(k)) return false; seen.add(k); return true; });
}
