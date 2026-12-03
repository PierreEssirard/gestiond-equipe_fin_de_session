/* =====================================================================
   CHOC DES CULTURES — configuration
   1) Collez votre configuration Firebase ci-dessous (voir README.md).
      Laissez null pour le mode répétition (joueurs fictifs, sans réseau).
   2) Modifiez librement les questions et les répliques des profs.
   ===================================================================== */

export const FIREBASE = {
  apiKey: "AIzaSyC-QuYAp71_j0g5mWNRL7qMLRo7kkeHZ24",
  authDomain: "gin761-jeu.firebaseapp.com",
  databaseURL: "https://gin761-jeu-default-rtdb.firebaseio.com",
  projectId: "gin761-jeu",
  appId: "1:945359943688:web:74eb17f23a1b332297b9bd"
};
/* Exemple :
export const FIREBASE = {
  apiKey: "AIza...",
  authDomain: "choc-des-cultures.firebaseapp.com",
  databaseURL: "https://choc-des-cultures-default-rtdb.firebaseio.com",
  projectId: "choc-des-cultures",
  appId: "1:...:web:..."
};
*/

/* La fusion à l'aveugle (désactivée) : pour la remettre, ajoutez MATCH_ACT à la fin de GAME.acts. */
export const MATCH_ACT =
    /* Fusion à l'aveugle : tout le monde se lève. Chaque téléphone donne une consigne secrète (play : à jouer en discutant,
       find : qui chercher). Le binôme est quelqu'un de l'autre équipe qui a la même consigne, donc le comportement opposé.
       Indice 0 = Stuttgart (Daimler), 1 = Detroit (Chrysler). Les écarts viennent du cas (diapo 16). */
    { type: 'match', name: 'La fusion à l’aveugle', bloc: 'Cas Daimler-Chrysler · 1998',
      rule: 'Tout le monde se lève ! Votre téléphone vous donne une consigne secrète : jouez-la en discutant, sans la dire. Trouvez quelqu’un de l’autre équipe qui joue l’opposé, puis entrez son prénom. Vous avez 60 secondes.',
      qs: [
        { q: 'Levez-vous et trouvez votre miroir culturel dans l’autre équipe !', t: 60,
          cards: [
            { dim: 'Standardisation ou flexibilité', score: 'Daimler : une norme commune · Chrysler : l’adaptation', short: ['une seule norme', 'du cas par cas'],
              play: ['Vous voulez une seule norme pour tout : « Même pièce, même procédure, partout. »', 'Vous adaptez tout au cas par cas : « Chaque modèle est différent, on s’ajuste ! »'],
              find: ['quelqu’un de Detroit qui adapte tout au cas par cas', 'quelqu’un de Stuttgart qui veut une seule norme pour tout'] },
            { dim: 'Qualité technique ou réponse rapide', score: 'Daimler : la qualité technique · Chrysler : la rapidité', short: ['valider d’abord', 'lancer vite'],
              play: ['Vous ne lancez rien sans essais complets : « On valide d’abord, on lance ensuite. »', 'Vous voulez sortir vite : « On lance maintenant, on corrigera en route ! »'],
              find: ['quelqu’un de Detroit qui veut lancer tout de suite', 'quelqu’un de Stuttgart qui veut tout valider avant'] },
            { dim: 'Intégration ou sous-traitance', score: 'Daimler : tout en interne · Chrysler : des fournisseurs', short: ['tout en interne', 'tout sous-traiter'],
              play: ['Vous voulez tout faire en interne : « Nos ingénieurs, nos usines, notre savoir-faire. »', 'Vous confiez tout à des fournisseurs : « Un partenaire le fera plus vite et moins cher ! »'],
              find: ['quelqu’un de Detroit qui veut tout sous-traiter', 'quelqu’un de Stuttgart qui veut tout faire en interne'] }
          ],
          why: 'Trois vrais écarts de méthode entre Daimler et Chrysler. Annoncer une « fusion entre égaux » ne suffit pas : il faut clarifier qui décide, tester des critères communs sur un projet pilote et prendre le temps de comprendre les méthodes de l’autre.' }
      ] };

export const GAME = {
  title: 'Choc des cultures',
  subtitle: 'Équipe Charlie · GIN761 · Management interculturel (O. Meier)',
  minutes: 15,
  teams: [
    { name: 'Stuttgart', tag: 'Daimler-Benz', color: '#3d74d6' },
    { name: 'Detroit', tag: 'Chrysler', color: '#d8453a' }
  ],
  corners: [
    { l: 'A', color: '#e8b730' },
    { l: 'B', color: '#2fb3a1' },
    { l: 'C', color: '#e06a9a' },
    { l: 'D', color: '#ee8434' }
  ],
  /* Cinq activités, deux questions au plus chacune, toutes tirées du diapo de l'équipe Charlie.
     Les quatre situations de l'activité du diapo (écrans A2 à A5, mêmes choix, mêmes réponses de référence)
     sont jouées dans les coins (situations 1 et 2) et dans la course au tableau (situations 3 et 4) :
     le vote à main levée de l'annexe reste un plan de secours équivalent.
     Champs d'une situation :
       sit           : numéro de la situation dans le diapo (1 à 4)
       title, q, ask : titre de la diapo, situation, question (lus par le narrateur, affichés partout)
       opts, ok      : les trois choix et la réponse de référence (0 = A, 1 = B, 2 = C)
       half          : choix défendables (40 points au lieu de 100 et plus)
       notes         : une ligne par choix, affichée au résultat ; why : l'explication du résultat
       who, bloc     : qui présente la situation, bloc du livre
       scene, cast   : petite scène jouée avant la question (k = Klaus, mi = Mike) et nom affiché de chacun
       screen        : texte de l'écran de la salle pendant la scène ; talk : échange des profs pendant le vote
     Une question peut aussi avoir claude: true (« CréH, arrête d'utiliser Claude » pendant son vote) ;
     sans cette marque, la blague passe pendant la première question de la ligne humaine. */
  acts: [
    { type: 'corners', name: 'Les trois coins', refLabel: 'Réponse de référence', bloc: 'Situations 1 et 2 · scénarios de l’équipe Charlie',
      rule: 'Deux situations de projet. Choisissez l’action que vous feriez en premier : votre avatar va dans le coin A, B ou C. 45 secondes de vote, puis le résultat et l’explication.',
      qs: [
        { sit: 1, title: 'Un risque reste silencieux en réunion', who: 'Arthur', bloc: 'Bloc A · Culture et styles de management',
          q: 'Après une revue d’essais, Sam dit en privé avoir repéré un risque. Sam a hésité à contredire la responsable en réunion.',
          ask: 'Quelle action faites-vous en premier ?',
          opts: ['Demander à Sam de prendre la parole au prochain point.', 'Vérifier le risque maintenant, puis organiser un tour des objections.', 'Demander aux membres d’envoyer leurs réserves au responsable après chaque réunion.'],
          ok: 1, half: [2], t: 45,
          notes: ['Repose tout sur Sam et reporte le traitement.', 'Traite le risque, puis change la façon de demander les objections.', 'Canal utile, mais les réserves arrivent après la décision.'],
          why: 'Deux gestes : traiter le risque tout de suite, puis changer le moment et la façon de demander les objections, par exemple « Avant de décider, je veux entendre un risque par métier. » Repères : distance hiérarchique (Meier, ch. 2), sécurité psychologique (séance 4).',
          talk: [['P', 'Tout le monde est d’accord ? Parfait : personne n’a rien dit.'], ['M', 'Ha ha ! Justement, Philippe : un silence, ce n’est pas un accord.']] },
        { sit: 2, title: 'Un commentaire est pris pour un reproche', who: 'Pierre E.', bloc: 'Bloc B · Diversité et conflits',
          q: 'Une équipe écrit « à reprendre » sur un plan. L’autre pense que tout son travail est rejeté et veut faire remonter le conflit.',
          ask: 'Vous coordonnez les deux équipes : que faites-vous d’abord ?',
          opts: ['Faire arbitrer tout de suite par les deux responsables.', 'Reprendre l’ensemble du plan avant de demander un avis.', 'Demander quel point bloque et confirmer le critère attendu.'],
          ok: 2, half: [0], t: 45,
          notes: ['Utile si le désaccord persiste ou devient urgent.', 'Crée du retravail sur une simple hypothèse.', 'Vérifie le sens avant de décider.'],
          why: 'Le seul fait certain, c’est le commentaire. On demande : « Le plan entier, ou une hypothèse précise ? Quel critère n’est pas respecté ? » On intervient entre le fait et le jugement. Repères : Meier, ch. 4 ; séances 7 et 8.',
          talk: [['P', '« À reprendre. » Deux mots, et voilà deux équipes en guerre.'], ['M', 'Ha ! Avant de juger, on vérifie ce que l’autre voulait dire.']] }
      ] },
    /* La ligne humaine : deux repères clés du cours, écrits sur une diapo montrée avant le jeu (diapo, cité dans why).
       val : la bonne position sur le curseur ; max : la fin du curseur (100 par défaut, 10 pour les petits nombres) ;
       ans : la réponse affichée et dite au résultat (sinon val). */
    { type: 'line', name: 'La ligne humaine', bloc: 'Bloc A et cas Daimler–Chrysler · les repères du cours',
      rule: 'Répondez avec le curseur de votre téléphone : votre avatar se place sur la ligne. Plus vous êtes proche, plus vous gagnez.',
      qs: [
        { q: 'Pour comparer les cultures, combien de dimensions fondatrices d’Hofstede Meier présente-t-il ?', val: 4, max: 10, ans: '4 dimensions', diapo: 5, t: 25,
          why: 'Distance hiérarchique, contrôle de l’incertitude, individualisme et collectivisme, masculinité et féminité. Des tendances collectives, à vérifier auprès de l’équipe (diapo 5). Hofstede en a ajouté deux plus tard.' },
        { q: 'Cas Daimler–Chrysler : combien de niveaux d’intégration faut-il travailler pour réussir un rapprochement ?', val: 3, max: 10, ans: '3 niveaux', diapo: 17, t: 25,
          why: 'Structurel : clarifier l’autorité. Opérationnel : des critères communs, testés sur un projet pilote. Culturel : du temps pour comprendre les méthodes de l’autre (diapo 17).',
          talk: [['P', 'Trois niveaux ? Chez Daimler, ils auraient écrit une norme pour chacun.'], ['M', 'Ha ! Et chez Chrysler, ils les auraient confiés à un sous-traitant.']] }
      ] },
    { type: 'standsit', name: 'Vrai ou faux', bloc: 'Blocs A et C · Hofstede et organisation',
      rule: 'Vrai : votre avatar se lève. Faux : il reste assis. 15 secondes par affirmation.',
      qs: [
        { q: 'Les dimensions d’Hofstede décrivent la façon de travailler de chaque personne d’un pays.', ok: false, t: 15,
          why: 'Ce sont des tendances collectives : des hypothèses à vérifier auprès de l’équipe, pas des portraits individuels (diapo 5).' },
        { q: 'Dans le modèle ethnocentrique, le siège diffuse surtout ses propres méthodes à ses filiales.', ok: true, t: 15,
          why: 'Moins d’écarts entre les sites, mais moins de latitude locale. Les trois autres orientations : polycentrique, régiocentrique, géocentrique (Meier, ch. 5 ; diapo 11).' }
      ] },
    { type: 'race', name: 'La course au tableau', refLabel: 'Réponse de référence', bloc: 'Situations 3 et 4 · scénarios de l’équipe Charlie',
      rule: 'Regardez la scène, puis choisissez le plus vite possible l’action que vous feriez en premier : A, B ou C. La première bonne réponse de chaque équipe court au tableau.',
      qs: [
        { sit: 3, title: 'Le partenaire souhaite construire la relation', who: 'Pierre-Louis', bloc: 'Bloc C · Organisation et négociation',
          cast: { k: 'Votre équipe', mi: 'Le partenaire' },
          scene: [['k', 'Voici le contrat. On doit revoir les clauses d’ici vendredi.'], ['mi', 'Avant les clauses, j’aimerais rencontrer votre équipe technique.'], ['mi', 'Comment nos équipes vont-elles travailler ensemble ?']],
          q: 'Votre équipe doit revoir le contrat d’ici vendredi. Le partenaire veut d’abord parler de la coopération et rencontrer l’équipe technique.',
          ask: 'Quelle première réponse proposez-vous ?',
          opts: ['Proposer un échange sur la coopération et fixer une revue des clauses avec les décideurs.', 'Envoyer le contrat dès maintenant et demander des commentaires avant vendredi.', 'Reporter les clauses à une rencontre ultérieure sans fixer de date.'],
          ok: 0, half: [1, 2], t: 45,
          notes: ['Répond aux deux besoins : la relation et le calendrier.', 'Prépare les clauses, mais répond peu au besoin exprimé.', 'Fait place à la relation, mais sans date.'],
          why: 'On rencontre d’abord les personnes qui exécuteront le projet, et on fixe dès maintenant la revue des clauses avec ceux qui peuvent valider. Avant, pendant, après : intérêts et décideurs, relation et rythme, puis suivi écrit. Repère : Meier, ch. 6.',
          talk: [['P', 'Moi, en négociation, j’envoie le contrat et je pars en vacances.'], ['M', 'Ha ha ! Et le partenaire signe avec quelqu’un d’autre.']] },
        { sit: 4, title: 'Un message ambigu à distance', who: 'Malcom', bloc: 'Bloc D · Équipe et communication',
          cast: { k: 'Site B · essais', mi: 'Collègue du site A' },
          screen: { top: '# essais-site-B · 16 h 02', main: '« Ça devrait aller pour demain. »', foot: 'Message reçu sur le canal de l’équipe' },
          scene: [['mi', 'Ça devrait aller pour demain.'], ['k', 'Parfait ! Je réserve l’équipe d’essais pour demain matin.']],
          q: 'À 16 h, un collègue écrit « Ça devrait aller pour demain ». Un autre site s’apprête à réserver une équipe pour les essais.',
          ask: 'Comment réagissez-vous avant qu’il engage ses ressources ?',
          opts: ['Réserver l’équipe en considérant la date comme confirmée.', 'Vérifier le livrable, l’heure, le blocage éventuel et la confirmation.', 'Attendre demain matin avant de poser une question.'],
          ok: 1, t: 45,
          notes: ['Réservation prématurée sur une simple estimation.', 'Transforme l’estimation en confirmation vérifiable.', 'Perd une demi-journée pour réagir.'],
          why: '« Ça devrait aller » peut être une estimation. On confirme : quel livrable, à quelle heure et dans quel fuseau, quel blocage possible ? Si le doute persiste, un court appel, puis la décision écrite. Repères : Meier, ch. 8 ; séances 7 et 12.',
          talk: [['P', 'Ça devrait aller pour demain.'], ['M', 'Ha ! Philippe, ça veut dire oui, ou ça veut dire peut-être ?'], ['P', 'Ça devrait aller.']] }
      ] },
    /* Le podium éclair : deux questions de récapitulation à points doubles (mult), dans les quatre coins,
       puis les trois meilleurs joueurs montent sur le podium (podium: true), confettis et annonce des profs. */
    { type: 'corners', name: 'Le podium éclair', bloc: 'Récapitulatif · points doubles', podium: true,
      rule: 'Deux dernières questions, 15 secondes chacune, points doubles ! Votre avatar va dans le coin A, B, C ou D. Ensuite, les trois meilleurs joueurs montent sur le podium.',
      intro: [['P', 'Tabarouette, c’est la finale ! Points doubles !'], ['M', 'Tout se joue maintenant. Répondez vite, mais lisez bien.']],
      qs: [
        { q: 'Dans le cas raconté par Meier, quelle méthode est attribuée à Chrysler ?',
          opts: ['La standardisation', 'La flexibilité et les réponses rapides', 'La qualité technique avant tout', 'La planification à long terme'], ok: 1, t: 15, mult: 2,
          why: 'Daimler : standardisation, planification et qualité technique. Chrysler : flexibilité, réponses rapides et sous-traitance (diapo 16).' },
        { q: 'Deux sites se disputent un équipement. Pour Thomas–Kilmann, coopérer, c’est…',
          opts: ['Céder à l’autre site', 'Couper la poire en deux', 'Refaire le calendrier à partir des besoins des deux sites', 'Attendre que ça se calme'], ok: 2, t: 15, mult: 2,
          why: 'Coopérer, c’est chercher une solution qui répond aux besoins des deux. Couper la poire en deux, c’est le compromis ; céder, accommoder ; attendre, éviter (diapo 18).' }
      ] }
  ],
  /* écran final (diapo 22) */
  takeaways: [
    'Observer les habitudes : mes repères, vos repères.',
    'Vérifier les interprétations : un fait, une question, puis une décision.',
    'Construire des règles communes : qui décide, qui est consulté, avant quand.'
  ],
  closing: 'Comment saurons-nous que nous avons tous compris la même décision ?'
};

/* ---------- Voix ElevenLabs (tools/voix.html, modèle Eleven v4) ----------
   Profs québécois de la bibliothèque ElevenLabs, narrateur dynamique, Klaus et Mike avec un accent (balise).
   Le jeu d'acteur de chaque réplique (rires, ton taquin, surprise…) est écrit dans tools/voix-jeu.txt. */
export const ELEVEN = {
  model: 'eleven_v4',   // v4 : le plus expressif, avec les balises de jeu ([laughs], [mischievously]…)
  voices: {
    N: 'ctilxqiD5xHFsAqEwjvS',  // narrateur : Grégory, voix française jeune et dynamique
    M: 'noFfZd5hWSczK22nwc12',  // Mélanie Cloutier : Julie, voix québécoise chaleureuse et très expressive
    P: 'SiR4zZ1flVz0NT6S7XGX',  // Philippe Joly : Darren, voix québécoise d'homme dans la cinquantaine
    k: 'onwK4e9ZLuTAKqWW03F9',  // Klaus (Daniel, avec un accent allemand demandé par balise)
    mi: 'CwhRBWXzGAHq8TQ4Fs17'  // Mike (Roger, avec un accent américain demandé par balise)
  },
  settings: {
    default: { stability: 0.35, similarity_boost: 0.8 },   // stabilité basse : plus d'expression
    N: { stability: 0.5, similarity_boost: 0.8 }
  },
  /* réglages particuliers : le cri de Philippe, très expressif ; « Babillage ! » lancé en majuscules
     pour un vrai coup de gueule (say = texte envoyé à ElevenLabs à la place de la réplique) */
  lineSettings: [
    { who: 'P', match: /^YOUHOU/, settings: { stability: 0.2, similarity_boost: 0.75 } },
    { who: 'P', match: /^Babillage/, say: 'BABILLAGE !', settings: { stability: 0.25, similarity_boost: 0.8 } }
  ]
};
const lineSet = (who, text) => ELEVEN.lineSettings.find(x => x.who === who && x.match.test(text)) || {};
const V3 = () => ELEVEN.model === 'eleven_v3';
/* modèles qui jouent les balises entre crochets au lieu de les lire */
export const tagged = (model = ELEVEN.model) => /^eleven_v[34]/.test(model);
export const voiceSettings = (who, text) => {
  const st = lineSet(who, text).settings || ELEVEN.settings[who] || ELEVEN.settings.default;
  return V3() ? { ...st, stability: st.stability < .3 ? 0 : st.stability > .75 ? 1 : .5 } : st;   // v3 n'accepte que 0, 0,5 ou 1
};
export const voiceText = (who, text) => lineSet(who, text).say || null;   // null : le texte normal (spoken)
/* texte envoyé à ElevenLabs : avec v3 et v4, « Ha ! », « Ha ha ha ! » deviennent un vrai rire
   (le jeu d'acteur complet de chaque réplique est dans tools/voix-jeu.js, prioritaire) */
export const ttsText = (who, text, plain) => {
  const t = voiceText(who, text) || plain;
  if (!tagged()) return t;
  return t.replace(/^(?:Ha(?: ha)*\s*!\s*)/i, '[laughs] ').replace(/\s+Ha(?: ha)*\s*!/g, ' [laughs]').trim();
};

/* ---------- Voix Microsoft Azure Speech (tools/voix-azure.html) ----------
   Profs québécois (voix fr-CA), narrateur français, Klaus avec un accent allemand et Mike avec un accent américain
   (voix multilingues qui parlent français). rate/pitch : débit et hauteur, pour un rythme de vraie conversation. */
export const AZURE = {
  voices: {
    N: { name: 'fr-FR-RemyMultilingualNeural', lang: 'fr-FR', rate: '+0%' },
    M: { name: 'fr-CA-SylvieNeural', lang: 'fr-CA', rate: '+3%' },
    P: { name: 'fr-CA-JeanNeural', lang: 'fr-CA', rate: '+4%', pitch: '-6%' },   // voix plus grave
    k: { name: 'de-DE-FlorianMultilingualNeural', lang: 'fr-FR', rate: '-4%' },
    mi: { name: 'en-US-AndrewMultilingualNeural', lang: 'fr-FR', rate: '+4%' }
  },
  /* répliques criées : plus haut, plus fort, plus vite */
  shout: [{ who: 'P', match: /^(YOUHOU|Babillage|Tout le monde s’assoit|Plus que trente)/, say: { Babillage: 'BABILLAGE !' }, rate: '+10%', pitch: '+4%', volume: '+30%' }]
};
const xml = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function azureSSML(who, text, plain) {
  const v = AZURE.voices[who] || AZURE.voices.N, sh = AZURE.shout.find(x => x.who === who && x.match.test(text));
  let t = plain; if (sh) for (const [k, w] of Object.entries(sh.say || {})) if (text.startsWith(k)) t = w;
  const rate = sh ? sh.rate : v.rate || '+0%', pitch = sh ? sh.pitch : v.pitch || '+0%', vol = sh ? sh.volume : '+0%';
  const body = `<prosody rate="${rate}" pitch="${pitch}" volume="${vol}">${xml(t)}</prosody>`;
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="${v.lang}"><voice name="${v.name}">${/Multilingual/.test(v.name) ? `<lang xml:lang="${v.lang}">${body}</lang>` : body}</voice></speak>`;
}

/* ---------- Les profs (apparence générique, pas des portraits) ---------- */
export const PROFS = {
  M: { name: 'Mélanie Cloutier', role: 'Professeure, GIN761', voice: 'f' },
  P: { name: 'Philippe Joly', role: 'Professeur invité', voice: 'm' }
};

/* Répliques. M = Mélanie Cloutier (sérieuse et souriante, rit aux blagues de Philippe), P = Philippe Joly (le drôle).
   Chaque entrée est un petit échange : une liste de [qui, texte] joués à la suite.
   Aucune réplique ne revient deux fois dans une partie : chaque réserve est tirée sans remise
   (great, mid, bad : au moins 9 échanges, autant que de questions hors fusion ; waiting : une par question).
   Expressions fétiches de Philippe, à des moments fixes : « Tabarouette » (consignes des coins, de la ligne, de la course
   et de la fusion, fin de la fusion, course gagnée), « vilains étudiants » (accueil et fin), « CréH, arrête d’utiliser Claude »
   (première question de la ligne, des chiffres qu'on pourrait chercher en ligne), « YOUHOUUUUU » à la première bonne
   réponse majoritaire (gros plan, saut). Pendant le vote d'une question, les profs disent son échange talk ;
   à défaut, une réplique de waiting.
   great : ≥ 75 % de bonnes réponses · mid : 40 à 75 % · bad : < 40 % · none : personne n'a répondu */
export const LINES = {
  lobby: [
    ['M', 'Bonjour à tous. Sortez vos téléphones et scannez le code : pour une fois, c’est permis.'],
    ['P', 'Profitez-en. Sont vilains étudiants, mais aujourd’hui, on vous fait confiance.'],
    ['M', 'Ha ! Il plaisante. Enfin, je crois.']
  ],
  /* pendant l'attente des joueurs, toutes les 30 s environ */
  lobbyMore: [
    [['P', 'Je vois encore des téléphones dans les poches. Allez, on scanne le code !'], ['M', 'Ha ha ! Plus vite on commence, plus vite on apprend.']],
    [['P', 'Choisissez bien votre camp : Stuttgart ou Detroit, c’est pour la vie.'], ['M', 'Ha ! Pour dix minutes, Philippe. Pas pour la vie.']],
    [['M', 'Pendant que tout le monde se connecte : qui a lu le chapitre sur Daimler-Chrysler ?'], ['P', 'Moi. Deux fois. Je ne comprends toujours pas pourquoi ils ont fusionné.'], ['M', 'Ha ha ! Vous allez comprendre aujourd’hui.']],
    [['P', 'Moi, je reste neutre. Ni Stuttgart ni Detroit : aujourd’hui, je suis Suisse.'], ['M', 'Ha ha ! L’évitement, c’est aussi un mode de gestion de conflit.']],
    [['M', 'Si le code ne fonctionne pas, demandez à votre voisin. C’est déjà du travail d’équipe.'], ['P', 'Et si votre voisin ne répond pas, c’est une culture à contexte fort.']],
    [['M', 'On attend encore quelques retardataires. Profitez-en pour choisir un pseudonyme dont vous serez fiers.'], ['P', 'Évitez « Philippe ». C’est déjà pris, et il est irremplaçable.'], ['M', 'Ha ha ! Modeste, en plus.']],
    [['P', 'Petit rappel : il n’y a pas de mauvaise réponse.'], ['M', 'Philippe… il y a des mauvaises réponses.'], ['P', 'D’accord. Mais elles sont rares. Et souvent drôles.']],
    [['M', 'Le jeu reprend notre présentation : Hofstede, Hall, Thomas–Kilmann. Rien que vous ne connaissiez déjà.'], ['P', 'Rien que vous n’auriez dû connaître, disons.']],
    [['P', 'J’ai demandé un café allemand et un café américain. J’ai reçu un thé.'], ['M', 'Ha ha ! Le compromis, Philippe. Personne n’est content, mais tout le monde boit.']]
  ],
  intro: {
    corners: [['P', 'Tabarouette, de vraies situations de projet ! Ici, pas de piège : seulement des choix.'], ['M', 'Et parfois plusieurs réactions raisonnables. L’important, c’est de savoir pourquoi vous commencez par celle-là.']],
    line: [['M', 'Une estimation, ça se justifie. Pensez à ce que vous avez vu dans notre présentation.'], ['P', 'Tabarouette, des chiffres ! Si vous n’avez aucune idée, visez le milieu. Ça marche rarement.'], ['M', 'Ha ha ! Ne l’écoutez pas. Fiez-vous plutôt à votre cours.']],
    standsit: [['P', 'Vrai ou faux. Simple, rapide, sans appel.'], ['M', 'Lisez bien la phrase : un seul mot peut tout changer.']],
    race: [['M', 'Observez bien la scène : ce qui n’est pas dit compte autant que ce qui l’est.'], ['P', 'Tabarouette, une course ! Soyez rapides : ici, la vitesse compte aussi.']],
    match: [['P', 'Dernière épreuve : tout le monde debout. Tabarouette, ça va bouger !'], ['M', 'Lisez bien votre consigne secrète, et écoutez comment les autres parlent : c’est là qu’est l’indice.']]
  },
  /* pendant le vote de la question marquée claude (sinon, la première question de la ligne humaine) */
  claude: [['P', 'Je vois des téléphones qui chauffent… CréH, arrête d’utiliser Claude !'], ['M', 'Ha ha ha ! Il vous a à l’œil, je vous préviens.']],
  /* fusion à l'aveugle : à 30 et 10 secondes de la fin, puis à l'alarme (Philippe crie, en gros plan) */
  waitMatch: [['P', 'Plus que trente secondes ! Trouvez votre miroir dans l’autre équipe !']],
  tenSec: [['N', 'Dix secondes !']],
  sitDown: [['P', 'Tout le monde s’assoit !', 'sit']],
  /* pendant les questions, une fois la question lue (sans changer de caméra) */
  waiting: [
    [['P', 'Allez, on se décide. Même un comité allemand aurait déjà voté.'], ['M', 'Ha ! Pas sûr. Il leur faudrait d’abord un rapport de quatre-vingts pages.']],
    [['M', 'Ne vous fiez pas à la foule : la bonne réponse n’est pas toujours la plus populaire.']],
    [['P', 'Je vois des gens qui changent d’avis. C’est ça, la flexibilité culturelle ?'], ['M', 'Ha ha ! Disons que c’est permis.']],
    [['P', 'Le chrono tourne. Un Américain aurait déjà répondu deux fois.']],
    [['M', 'Pensez au contexte, pas seulement aux mots. Edward Hall serait fier de vous.']],
    [['P', 'Si vous hésitez, choisissez avec confiance. Au pire, vous aurez tort avec style.'], ['M', 'Ha ha ! Ce n’est pas une méthode que je recommande.']],
    [['P', 'Je ne dis rien. Mais je regarde.']],
    [['M', 'Vous pouvez en discuter entre vous. Dans une équipe, on a le droit de se parler.']],
    [['P', 'Petite pression amicale : votre note n’en dépend pas. Enfin, presque pas.'], ['M', 'Ha ha ! Elle n’en dépend pas du tout, rassurez-vous.']],
    [['P', 'Ça réfléchit fort dans la salle. J’entends presque les neurones.']],
    [['M', 'Prenez une seconde pour relire la question. La réponse est souvent dans un détail.'], ['P', 'Moi, je relis toujours. Surtout quand je me suis déjà trompé.']],
    [['P', 'Je sens une grande tension dans la salle. C’est beau, l’engagement.'], ['M', 'Ha ! Ou c’est le chrono.']],
    [['M', 'Rappelez-vous : comprendre l’autre culture, ce n’est pas l’adopter. C’est la décoder.']],
    [['P', 'Si votre voisin répond très vite, ne le copiez pas. Il bluffe peut-être.'], ['M', 'Ha ha ! Ou il a simplement étudié.']],
    [['M', 'Encore quelques secondes. Fiez-vous à votre raisonnement, pas à votre premier réflexe.'], ['P', 'Mon premier réflexe, c’est toujours de manger. Ça ne m’aide pas beaucoup ici.']],
    [['P', 'Ça me rappelle mes réunions du lundi matin : beaucoup de réflexion, peu de décisions.'], ['M', 'Ha ! Sauf qu’ici, le chrono décide pour vous.']]
  ],
  /* première bonne réponse majoritaire : gros plan sur Philippe qui crie et saute, bras levés */
  youhou: [['P', 'YOUHOUUUUU !', 'youhou'], ['M', 'Ha ha ha ! Philippe, on se calme, il reste encore des questions !'], ['P', 'Je ne me calme jamais quand mes étudiants ont raison.']],
  great: [
    [['P', 'Impressionnant. Je soupçonne que quelqu’un a vraiment lu le livre.'], ['M', 'Ha ! Plusieurs, même. Bravo à tous.']],
    [['M', 'Excellent. Une équipe qui partage le même cadre de référence, c’est exactement ce qu’on cherche.'], ['P', 'Je n’ai rien à ajouter. Pour une fois.']],
    [['P', 'C’est presque trop beau. Je soupçonne une fusion secrète entre Stuttgart et Detroit.'], ['M', 'Ha ha ! Ce serait la première fusion réussie de l’histoire de l’automobile.']],
    [['M', 'Très bien. Vous êtes passés de la formation à la performance, comme chez Tuckman.'], ['P', 'Tuckman serait fier. Moi aussi, un peu.']],
    [['P', 'Là, je suis inquiet. Vous êtes trop bons, ça cache quelque chose.'], ['M', 'Ha ha ! Ou alors ils ont simplement étudié, Philippe.']],
    [['M', 'Bravo. Vous avez nommé la différence au lieu de l’ignorer : c’est toute la clé.'], ['P', 'Je prends des notes. Pour mon propre cours.']],
    [['P', 'Regardez-moi cette synergie ! Daimler et Chrysler auraient payé cher pour ça.'], ['M', 'Ha ! Trente-six milliards, pour être exacte.']],
    [['M', 'Belle réponse d’équipe : diverse, mais alignée.'], ['P', 'Je n’aurais pas dit mieux. Alors je ne dis rien.'], ['M', 'Ha ha ! Une première.']],
    [['P', 'Si ça continue, je vais devoir vous mettre une bonne note.'], ['M', 'Ha ha ! Heureusement, ce n’est pas lui qui corrige.']],
    [['M', 'Superbe. Vous avez vérifié avant de décider : exactement ce que recommande Meier.'], ['P', 'Moi, je n’ai rien vérifié. Mais j’ai eu de la chance.']],
    [['P', 'Franchement, je suis ému. Vous avez écouté en classe.'], ['M', 'Ha ha ! Ne pleure pas, Philippe, il reste des questions.']],
    [['M', 'Très belle lecture de la situation. Vous avez vu ce qui n’était pas dit.'], ['P', 'Moi, je n’ai rien vu. Mais je fais semblant depuis le début.']],
    [['P', 'Bravo ! Même le service des ressources humaines de Chrysler n’aurait pas trouvé.'], ['M', 'Ha ! Surtout pas eux, en fait.']]
  ],
  mid: [
    [['M', 'La moitié de la classe a compris. L’autre moitié, on en reparle en révision.'], ['P', 'L’autre moitié regardait son téléphone pour autre chose que le jeu, à mon avis.']],
    [['P', 'Moitié-moitié. On dirait une fusion entre égaux : ça a l’air bien sur papier.'], ['M', 'Ha ! C’est exactement le cas Daimler-Chrysler.']],
    [['M', 'Petite question pour vous : avez-vous osé dire les vraies choses à votre équipe ?'], ['P', 'Moi, je les dis toujours. C’est d’ailleurs ce qu’on me reproche.'], ['M', 'Ha ha ! C’est vrai.']],
    [['P', 'On dirait une réunion sans ordre du jour : tout le monde parle, personne ne décide.'], ['M', 'Ha ! Pensez à votre animateur de réunion.']],
    [['P', 'La moitié a raison, l’autre moitié a de l’assurance. Ce n’est pas pareil.'], ['M', 'Ha ! Mais c’est un excellent début de discussion.']],
    [['M', 'Résultat partagé. C’est souvent là qu’une équipe apprend le plus.'], ['P', 'Traduction : vous allez réviser.']],
    [['P', 'On dirait le conseil d’administration de 1998 : personne n’est d’accord.'], ['M', 'Ha ha ! Et on connaît la suite.']],
    [['P', 'Moitié Stuttgart, moitié Detroit. Au moins, c’est équitable.'], ['M', 'Ha ! Équitable, oui. Efficace, pas encore.']],
    [['M', 'Quand une équipe se divise, prenez le temps de comprendre pourquoi.'], ['P', 'Ou tirez à pile ou face. Non, oubliez ce que je viens de dire.'], ['M', 'Ha ha !']],
    [['P', 'Moitié juste, moitié créatif. On appelle ça une équipe multiculturelle.'], ['M', 'Ha ha ! Et c’est justement le moment de faire circuler les points de vue.']],
    [['M', 'Partagé. Et c’est intéressant : les deux camps avaient de bons arguments.'], ['P', 'L’un des deux camps avait surtout de l’imagination.']],
    [['P', 'Ni bon ni mauvais. On appelle ça un résultat très canadien.'], ['M', 'Ha ha ! Poli, raisonnable, et un peu indécis.']],
    [['M', 'Ceux qui se sont trompés : regardez la réponse de référence, puis celle de votre voisin.'], ['P', 'Et si votre voisin s’est trompé aussi, regardez le mien.']]
  ],
  bad: [
    [['P', 'Bon. On ne va pas se mentir, ce n’était pas votre meilleure.'], ['M', 'Ce n’est pas un échec, c’est un apprentissage. On relira ce chapitre ensemble.']],
    [['M', 'Celle-là était difficile, je vous l’accorde.'], ['P', 'Difficile, oui. Impossible, non.']],
    [['P', 'Même Daimler-Chrysler a fait mieux. Et ils ont perdu vingt-neuf milliards.'], ['M', 'Ha ha ! Ne le prenez pas mal, il dit ça avec affection.']],
    [['M', 'Au moins, la sécurité psychologique est là : personne n’a eu peur de se tromper.'], ['P', 'Ça, je confirme. Personne n’a eu peur.']],
    [['P', 'Ouch. Je vais faire comme si je n’avais rien vu.'], ['M', 'Ha ha ! Moi, j’ai tout vu. On en reparle au prochain cours.']],
    [['M', 'Ce n’est pas grave : c’est justement pour ça qu’on fait l’exercice.'], ['P', 'Voilà. Et c’est aussi pour ça que l’examen existe.']],
    [['P', 'Celle-là, même Hofstede l’aurait ratée. Enfin… peut-être pas.'], ['M', 'Ha ! Non, lui l’aurait réussie.']],
    [['P', 'Je constate que l’ethnocentrisme se porte bien dans cette salle.'], ['M', 'Ha ha ! C’est normal : c’est pour ça qu’on l’étudie.']],
    [['M', 'Pas de panique. Un conflit bien géré commence par reconnaître l’erreur.'], ['P', 'Je reconnais. Ce n’était pas fameux.']],
    [['M', 'Pas grave : on essaie deux semaines, puis on ajuste. Comme dans notre présentation.'], ['P', 'Deux semaines ? Moi, je ne me souviens déjà plus de la question.']],
    [['P', 'Hum. Je crois qu’on a trouvé la question piège sans le vouloir.'], ['M', 'Ha ! Elle n’était pas piège. Mais elle demandait de bien lire.']],
    [['M', 'Beaucoup d’erreurs, et c’est normal : nos réflexes culturels sont forts.'], ['P', 'Les miens aussi. Je dis encore « tabernouche » en réunion.'], ['M', 'Ha ha ha ! Ça, ce n’est pas culturel, c’est toi.']],
    [['P', 'Bon, on respire. Ce n’est qu’un jeu. Et une session complète.'], ['M', 'Ha ha ! Il est très rassurant, comme toujours.']]
  ],
  none: [
    [['P', 'Allô ? Il y a quelqu’un ? Réveillez-vous !'], ['M', 'Ha ! Le Wi-Fi a peut-être plus de retard que vous.']],
    [['M', 'Personne n’a répondu. Silence culturel, ou silence de fin de session ?'], ['P', 'Fin de session. Je reconnais l’odeur du café froid.']],
    [['P', 'Silence radio. Un vrai réflexe de culture à contexte fort.'], ['M', 'Ha ha ! Ou alors c’est le réseau. Essayons la suivante.']],
    [['M', 'Personne ? Vérifiez votre connexion, on continue.'], ['P', 'Ou réveillez votre voisin. Gentiment.']],
    [['P', 'Personne ? Même pas une réponse au hasard ? Je suis déçu.'], ['M', 'Ha ! Le hasard, ce n’est pas une stratégie. Mais c’est mieux que rien.']]
  ],
  raceWin: [['P', 'Tabarouette, regardez-moi ça courir ! On se croirait aux Jeux olympiques.'], ['M', 'Ha ! C’est bien la première fois qu’on court vers le tableau dans mon cours.']],
  /* bilan de la fusion à l'aveugle (part des joueurs qui ont trouvé leur binôme : 70 % et plus, 35 % et plus, moins) */
  matchGreat: [['P', 'Tabarouette ! Vous avez fusionné mieux que Daimler et Chrysler en neuf ans.'], ['M', 'Ha ha ! Parce que vous avez écouté l’autre avant de le juger. C’est toute la leçon.']],
  matchMid: [['P', 'Tabarouette, la moitié de la fusion est faite. C’est déjà plus que Daimler-Chrysler.'], ['M', 'Ha ! Décoder la culture de l’autre, ça s’apprend. Et ça prend plus que soixante secondes.']],
  matchBad: [['P', 'Tabarouette… On dirait la première réunion entre Stuttgart et Detroit.'], ['M', 'Ha ha ! Exactement : sans décoder la culture de l’autre, la fusion échoue.']],
  /* podium de fin de partie : les trois gagnants montent ensemble, un bravo, puis le mot de fin */
  podium: {
    start: [['N', 'Le podium !']],
    cheer: [['P', 'Tabarouette, bravo à nos trois champions !'], ['M', 'Ha ha ! Applaudissez-les bien fort !']]
  },
  /* bouton « Babillage » du projecteur : Philippe interrompt la classe (ou la personne qui parle) */
  babil: [['P', 'Babillage !']],
  final: [['M', 'Bravo à tous. Une belle démonstration de ce que la diversité apporte quand elle est bien gérée.'], ['P', 'Sont vilains étudiants… mais ce sont mes vilains étudiants préférés.'], ['M', 'Ha ha ! Il ne le dira qu’une fois. Merci à l’équipe Charlie !']]
};

