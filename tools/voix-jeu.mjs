/* Construit tools/voix-jeu.js (jeu d'acteur des répliques pour ElevenLabs v4) à partir de tools/voix-jeu.txt.
   Chaque ligne du .txt : personnage + numéro dans l'ordre de allLines (P1, M12, N3…), une tabulation, le texte joué.
   Vérifie que le texte joué garde les mots de la réplique (seuls changent les balises, les « Ha ha » et la ponctuation).
   Lancer depuis la racine du dépôt : node tools/voix-jeu.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
import { GAME, LINES, voiceText } from '../config.js';
import { allLines, keyFor, spoken } from '../voices.js';

const src = readFileSync(new URL('voix-jeu.txt', import.meta.url), 'utf8');
const perf = new Map();
for (const row of src.split('\n')) {
  if (!row.trim() || row.startsWith('#')) continue;
  const [id, ...rest] = row.split('\t'), m = /^([A-Za-z]+)(\d+)$/.exec(id || '');
  if (!m || !rest.length) throw new Error('ligne illisible : ' + row);
  perf.set(m[1] + '|' + m[2], rest.join('\t').trim());
}
const norm = s => s.replace(/\[[^\]]*\]/g, ' ').replace(/'/g, '’').toLowerCase()
  .replace(/[«»"“”…,.!?:;–—()]/g, ' ').replace(/(^|\s)ha(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
const lines = allLines(GAME, LINES), count = {}, out = {}, errors = [];
for (const l of lines) {
  const n = count[l.who] = (count[l.who] || 0) + 1, p = perf.get(l.who + '|' + n);
  if (!p) { errors.push(`${l.who}${n} manquant : « ${l.text} »`); continue; }
  const said = voiceText(l.who, l.text) || spoken(l.text);
  if (norm(p) !== norm(said)) errors.push(`${l.who}${n} ne garde pas les mots :\n   réplique : ${norm(said)}\n   jouée    : ${norm(p)}`);
  out[keyFor(l.who, l.text)] = p;
}
const extra = [...perf.keys()].filter(k => { const [w, n] = k.split('|'); return +n > (count[w] || 0); });
if (extra.length) errors.push('numéros en trop : ' + extra.join(', '));
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
writeFileSync(new URL('voix-jeu.js', import.meta.url),
  '/* Généré par tools/voix-jeu.mjs depuis tools/voix-jeu.txt : ne pas modifier à la main.\n' +
  '   Texte joué par ElevenLabs v4 pour chaque réplique (clé du clip → texte avec balises). */\n' +
  'export const JEU = ' + JSON.stringify(out, null, 1) + ';\n');
console.log(`${Object.keys(out).length} répliques jouées écrites dans tools/voix-jeu.js`);
