# Choc des cultures : le jeu de l'équipe Charlie (GIN761)

Jeu interactif de 10 minutes pour la fin de votre présentation sur *Management interculturel* (O. Meier).
L'écran du projecteur montre une salle de classe en 3D. Les élèves scannent un QR code, jouent **chacun pour soi** et répondent sur leur téléphone. Leur avatar bouge dans la salle selon leurs réponses, et Mélanie Cloutier et Philippe Joly commentent à voix haute.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Écran du projecteur (hôte) : salle 3D, QR code, questions, scores, profs |
| `player.html` | Page téléphone des élèves (ouverte par le QR code) |
| `config.js` | **À modifier** : config Firebase, questions, répliques des profs |
| `scene.js` | La salle 3D (Three.js) |
| `net.js` | Connexion temps réel (Firebase, ou mode répétition local) |
| `logic.js` | Règles sans affichage : points, places sans chevauchement, synchronisation (testées par `npm test`) |
| `tests/` | Tests automatiques (voir plus bas) |
| `database.rules.json` | Règles de sécurité Firebase à coller dans la console |
| `voices.js` | Textes parlés (narrateur, profs) partagés entre le jeu et le script de voix |
| `tools/voix.html` | Génère toutes les voix ElevenLabs dans le navigateur et les télécharge en zip, à mettre dans `voix/` |
| `tools/voix-azure.html` | Même chose avec Microsoft Azure Speech |
| `tools/generer-voix.mjs` | Génère les voix ElevenLabs dans `voix/` (à lancer sur votre ordinateur) |
| `tools/bench3d.html` | Banc d'essai de la fluidité 3D sur l'appareil qui l'ouvre (`?m=phone` : rendu téléphone, `?n=26` : nombre d'étudiants) |
| `avatars.js` | Avatar de chaque joueur : homme ou femme selon le prénom, tenue la moins portée de la classe |
| `prenoms.js` | Genre le plus probable d'un prénom (généré depuis le fichier des prénoms de l'INSEE) |

## 1. Répéter tout de suite (sans Firebase)

Le jeu tourne déjà en **mode répétition** tant que `FIREBASE = null` dans `config.js`.

1. Servez le dossier en local, car les modules JavaScript ne marchent pas en double-cliquant le fichier. Dans le dossier :
   `python -m http.server 8000`
2. Ouvrez `http://localhost:8000/index.html` dans Chrome.
3. Appuyez sur **B** pour ajouter 12 joueurs fictifs (vous pouvez appuyer plusieurs fois).
4. Pour jouer vous-même, ouvrez `http://localhost:8000/player.html?r=CODE` dans un **autre onglet du même navigateur**, avec le code affiché à l'écran.

En mode répétition, seuls les onglets du même navigateur se parlent. Pour de vrais téléphones, il faut Firebase.

## 2. Créer la base Firebase (gratuit, environ 10 minutes)

1. Allez sur <https://console.firebase.google.com>, puis **Ajouter un projet** (ex. `choc-des-cultures`). Google Analytics est inutile.
2. Dans le projet : **Créer > Realtime Database > Créer une base de données**. Prenez la région `us-central1` et démarrez en **mode verrouillé**.
3. Onglet **Règles** : remplacez tout par le contenu de `database.rules.json`, puis **Publier**.
4. Roue dentée **Paramètres du projet > Général > Vos applications > icône Web `</>`**. Donnez un nom, sans Hosting, puis copiez l'objet `firebaseConfig`.
5. Dans `config.js`, remplacez `export const FIREBASE = null;` par :

```js
export const FIREBASE = {
  apiKey: "…",
  authDomain: "…firebaseapp.com",
  databaseURL: "https://…-default-rtdb.firebaseio.com",
  projectId: "…",
  appId: "…"
};
```

Vérifiez que `databaseURL` est bien présent. S'il manque, copiez l'URL affichée en haut de l'onglet **Realtime Database**.

## 3. Mettre en ligne avec GitHub Pages

1. Créez un dépôt GitHub public (ex. `choc-des-cultures`) et poussez le contenu de ce dossier à la racine :
   ```bash
   git init && git add . && git commit -m "Jeu Choc des cultures"
   git branch -M main
   git remote add origin https://github.com/VOTRE-COMPTE/choc-des-cultures.git
   git push -u origin main
   ```
2. Sur GitHub : **Settings > Pages > Source : Deploy from a branch > main / (root) > Save**.
3. Après une minute, le jeu est en ligne sur `https://VOTRE-COMPTE.github.io/choc-des-cultures/`.

Le QR code pointe automatiquement vers `player.html` à la même adresse.

## 4. Le jour de la présentation

Au lancement, un écran « Chargement de la salle 3D » reste affiché tant que la salle, tous les personnages,
leurs textures et leurs shaders ne sont pas prêts et que l'image n'est pas fluide. Cliquez ensuite sur
**Lancer la partie** (ou Espace) : ce clic active aussi le son, sinon le navigateur coupe les voix.
Les téléphones ont le même écran de chargement : la 3D n'apparaît qu'une fois prête.


- Sur l'ordinateur branché au projecteur, ouvrez l'adresse GitHub Pages dans **Chrome**, puis appuyez sur **F** (plein écran).
- Branchez le son : les profs parlent avec la synthèse vocale du navigateur. Sous Windows, une voix française du Canada (ex. *Microsoft Sylvie*) est utilisée si elle est installée (Paramètres > Heure et langue > Voix). Sinon, le jeu prend la meilleure voix française disponible.
- Testez la veille avec deux ou trois téléphones sur le Wi-Fi de l'université.
- Si l'ordinateur rame, appuyez sur **Q** (qualité réduite, sans ombres).

### Commandes (clavier ou télécommande de présentation)

À l'écran, il y a le bouton **Suivant** et le bouton rouge **Babillage**. Le reste se fait au clavier :

| Touche | Action |
|---|---|
| Espace, →, Page suivante | Suivant · ferme la question et révèle la réponse |
| ←, Page précédente | Étape précédente |
| B | Ajouter 12 joueurs fictifs |
| S | Voix on/off |
| F | Plein écran |
| Q | Qualité haute / réduite (si l'ordinateur rame) |
| N (deux fois) | Nouvelle partie (efface les joueurs et les scores) |
| X (ou bouton rouge **Babillage**) | Philippe coupe la parole : « Babillage ! » en gros plan, puis la personne interrompue reprend |

### Répliques des profs

Plus de 100 répliques, tirées sans remise : aucune ne revient pendant une partie. Philippe dit au moins
3 fois « Tabarouette » et 2 fois « vilains étudiants », lance un « CréH, arrête d'utiliser Claude ! » pendant
la ligne, et crie « YOUHOUUUUU » à la première bonne réponse majoritaire (gros plan, saut bras levés).
Mélanie rit à ses blagues puis revient au contenu du cours. Le tout est vérifié par `npm run e2e:jeu`.

Le bouton rouge **Babillage** (ou la touche X) fait crier « BABILLAGE ! » à Philippe à n'importe quel moment,
en gros plan. La voix en cours est mise en pause, pas coupée : elle reprend juste après, là où elle s'était
arrêtée (si « Suivant » fait passer à l'étape suivante pendant le cri, elle est abandonnée, comme d'habitude).
Ce clip est rangé dans le dépôt (`voix/P_0ef3bea7.mp3`, listé dans `voix/index.json`) et gardé en mémoire
dès le chargement : il part sans délai.

### Voix du narrateur et des profs (Microsoft Azure Speech)

**Voix actuelles : Microsoft Azure.** Les répliques sont dans `voix/` (mp3), générées avec `tools/voix-azure.html` :
Philippe (fr-CA Jean, plus grave), Mélanie (fr-CA Sylvie), narrateur (fr-FR Rémy), Klaus (accent allemand, Florian) et Mike
(accent américain, Andrew). Réglages dans `config.js` (`AZURE`). Pour régénérer après un changement de répliques :
créez une ressource *Speech* gratuite (F0) dans le portail Azure, ouvrez `tools/voix-azure.html`, collez la clé,
choisissez la région de la ressource, testez, générez, téléchargez `voix-azure.zip` et décompressez-le dans `voix/`.
Le jeu précharge ces voix dès que la 3D est prête : les répliques s'enchaînent sans blanc.

#### Voix ElevenLabs (plus naturelles)

Un narrateur lit les consignes, les questions et les réponses, puis les profs commentent. Klaus et Mike jouent leur scène à voix haute.

**Voix humaines ElevenLabs.** `tools/voix.html` génère toutes les répliques avec ElevenLabs, dans le navigateur, puis
télécharge `voix-elevenlabs.zip` à décompresser dans `voix/` (rien n'est écrit dans Firebase, la clé API n'est stockée
nulle part). Par défaut : Eleven v4, le modèle le plus expressif, avec les voix de `config.js` (`ELEVEN`) : Philippe
(Darren, québécois), Mélanie (Julie, québécoise), le narrateur (Grégory), Klaus et Mike (accent demandé par balise).
La section *Auditions* compare plusieurs voix sur une même réplique.

**Le jeu d'acteur** de chaque réplique est écrit dans `tools/voix-jeu.txt` : des balises en anglais entre crochets,
placées devant les mots qu'elles colorent (`[laughs]`, `[mischievously]`, `[whispers]`, `[shouting]`…). Après une
modification, lancez `node tools/voix-jeu.mjs` : il vérifie que chaque réplique garde ses mots et écrit
`tools/voix-jeu.js`. Avec l'offre gratuite, seules vos propres voix (Voice Design) et les voix par défaut passent par
l'API : les voix de la bibliothèque demandent un forfait payant. Le jeu charge les voix au démarrage ; une réplique
sans clip est lue par la synthèse vocale du navigateur.

Depuis le dossier du dépôt sur votre ordinateur, vous pouvez aussi lancer
`ELEVENLABS_API_KEY=votre_clé node tools/generer-voix.mjs` (PowerShell : `$env:ELEVENLABS_API_KEY="votre_clé"; node tools/generer-voix.mjs`),
puis `git add voix && git commit -m "Voix" && git push`. Le script ne génère que les répliques qui n'ont de voix
ni dans `voix/` ni dans Firebase, en commençant par les plus importantes. Si les crédits ElevenLabs s'épuisent, il s'arrête
et garde ce qui est fait. `node tools/generer-voix.mjs --dry` liste les répliques manquantes et le nombre de caractères
sans rien générer ; `--force` régénère tout (changement de voix).

**Sans fichiers ElevenLabs**, le jeu utilise la synthèse vocale du navigateur. Dans ce cas, préférez Microsoft Edge, qui propose des voix naturelles en français du Canada (*Sylvie*, *Antoine*…).

Les navigateurs bloquent le son tant qu'on n'a pas cliqué sur la page : cliquez une fois sur l'écran d'accueil (ou appuyez sur F pour le plein écran) avant que la classe arrive.

## 5. Déroulement (environ 17 minutes, connexion comprise)

Cinq activités, deux questions au plus chacune, toutes tirées du diapo de l'équipe Charlie. Les quatre situations de
l'activité du diapo (écrans A2 à A5 : mêmes choix A, B ou C, mêmes réponses de référence) sont jouées dans les coins
(situations 1 et 2) et dans la course au tableau (situations 3 et 4) : le vote à main levée de l'annexe reste un plan
de secours équivalent.

| # | Activité | Questions | Mécanique |
|---|---|---|---|
| 1 | Les trois coins | Situation 1 · Un risque reste silencieux en réunion (Arthur, réf. B) · Situation 2 · Un commentaire est pris pour un reproche (Pierre E., réf. C) | Choix A, B ou C, l'avatar va dans le coin choisi. 45 s de vote |
| 2 | La ligne humaine | Nombre de dimensions fondatrices d'Hofstede (4, diapo 5) · Nombre de niveaux d'intégration dans le cas Daimler–Chrysler (3, diapo 17) | Curseur de 0 à 10, l'avatar se place sur la ligne |
| 3 | Vrai ou faux | Les dimensions d'Hofstede décrivent chaque personne (faux, diapo 5) · Modèle ethnocentrique : le siège diffuse ses méthodes (vrai, diapo 11) | Vrai = l'avatar se lève, faux = il reste assis |
| 4 | La course au tableau | Situation 3 · Le partenaire souhaite construire la relation (Pierre-Louis, réf. A) · Situation 4 · Un message ambigu à distance (Malcom, réf. B) | Scène jouée par deux personnages, puis choix A, B ou C : l'avatar va dans la zone choisie, les trois premières bonnes réponses courent au tableau |
| 5 | Le podium éclair | Méthode attribuée à Chrysler (diapo 16) · « Coopérer » selon Thomas–Kilmann (diapo 18) | Deux questions de 15 s à points doubles dans les quatre coins, puis les trois meilleurs montent ensemble sur le podium, confettis, et le mot de fin enchaîne tout seul |

Pour chaque situation, le narrateur lit la situation et la question (après la scène, pour la course), puis les profs
commentent pendant le vote. Au résultat, l'écran montre la réponse de référence, une ligne d'explication sous chaque
choix et le pourcentage de la classe : la personne qui présente enchaîne avec son explication, puis appuie sur Suivant.

**Points** : bonne réponse ou réponse de référence 100 + bonus de vitesse jusqu'à 50 · réponse défendable (par exemple
« utile, mais trop tard ») 40 · ligne humaine : jusqu'à 150 selon l'écart · course : +50 aux trois premières bonnes
réponses · podium éclair : points doubles.
Le jeu est **individuel** : chaque joueur a sa couleur, l'écran affiche le joueur en tête, et le classement final
désigne le gagnant.

## 6. Modifier le contenu

Tout se trouve dans `config.js` : situations, explications, durées (`t`, en secondes) et répliques des profs, classées par situation (`great`, `mid`, `bad`, `none`, `retort`…).

### Les situations

Chaque situation (dans les coins et la course) a : `sit` (son numéro dans le diapo), `title`, `q` et `ask` (titre, situation et question, lus par le narrateur),
`opts` et `ok` (les choix et la réponse de référence, 0 = A), `half` (choix défendables, 40 points), `notes` (une ligne
par choix, affichée au résultat), `why` (l'explication), `who` et `bloc` (qui présente, bloc du livre), `scene` et `cast`
(la petite scène et le nom affiché des deux personnages), `screen` (texte de l'écran de la salle pendant la scène) et
`talk` (l'échange des profs pendant le vote). Le commentaire de fin de jeu reprend la diapo 22 (`takeaways`, `closing`).

### La ligne humaine

Chaque question a sa réponse écrite sur une diapo montrée avant le jeu : `diapo` (son numéro), `val` (la bonne position
sur le curseur), `max` (la fin du curseur : 100 par défaut, 10 pour les petits nombres, la ligne au sol et le téléphone
suivent) et `ans` (la réponse affichée et dite au résultat, par exemple « 4 dimensions »). Les points dépendent de
l'écart en pourcentage du curseur : 150 pour la bonne réponse, 30 de moins par dixième d'écart. Un test vérifie
qu'aucune question de la ligne n'est sans diapo.

### La fusion à l'aveugle

1. Philippe et Mélanie lisent la consigne, puis le présentateur la répète à l'oral et la classe se lève.
2. Chaque téléphone affiche une **consigne secrète** : une attitude à jouer en discutant, sans la dire (« Vous voulez tout planifier… »). Il indique aussi qui chercher dans l'autre équipe (« quelqu'un de Detroit qui improvise tout »).
3. On tape les premières lettres du prénom de la personne trouvée, puis on la touche dans la liste.
4. Le projecteur valide. Un binôme est juste quand les deux personnes sont d'équipes différentes et ont reçu la même consigne, vue de chaque côté. Sinon, le téléphone dit pourquoi (« pas la même consigne », « déjà en binôme ») et bloque 3 secondes.
5. Les binômes formés vont se serrer la main au fond de la salle 3D.
6. Au bout de 60 secondes, l'alarme sonne et Philippe crie « Tout le monde s'assoit ! ». Le jeu s'arrête aussi plus tôt si tout le monde a trouvé. Le bilan affiche le pourcentage de la classe qui a trouvé son miroir culturel.

Pour changer le contenu, modifiez la liste `cards` de l'activité `match` dans `config.js`. Chaque consigne a :
- `dim` (l'écart de méthode) et `score` (ce que fait chaque entreprise, affiché au bilan) ;
- `play` (ce qu'on joue), `find` (qui chercher) et `short` (le résumé du bilan), chacun en deux versions : indice 0 pour Stuttgart (Daimler), indice 1 pour Detroit (Chrysler).

Deux consignes au minimum, autant qu'on veut : elles sont réparties à parts égales dans chaque équipe. Le texte `why` est la conclusion affichée au bilan.
Les situations, les choix et les réponses de référence reprennent mot pour mot les écrans A2 à A5 du diapo de l'équipe : si le diapo change, modifiez `config.js` de la même façon.

## 7. Personnages 3D

Les personnages (dossier `assets/`) sont des modèles humains de type Mixamo (Adobe), repris du dépôt public [4-Impact/inequality-simulator](https://github.com/4-Impact/inequality-simulator), puis compressés pour le web (textures 1024 px, environ 1 Mo par personnage). Animations : attente et célébration (`anim_idle`, `anim_celebrating`), marche et course (`anim_walk`, `anim_run` : cycles Mixamo du « X Bot » des exemples three.js). La position assise, la tristesse, les gestes de parole et le saut de joie sont calculés par le jeu.

### Démarche réaliste

- **Cycles adaptés à chaque personnage** : la marche et la course viennent d'un autre squelette ; au chargement, chaque rotation est convertie dans les axes des os du personnage (les deux squelettes sont en T au repos).
- **Pieds qui ne glissent pas** : le rythme des pas suit la vitesse réelle (longueur de pas proportionnelle à la hauteur de hanche) ; en dessous de 0,95 m/s, les pas raccourcissent au lieu de ralentir ; au-delà de 1,9 m/s, la marche se fond dans la course (même phase : le même pied touche le sol au même moment). Le bassin se balance sur la jambe d'appui et avance un peu plus ou un peu moins vite au fil du pas, comme en vrai.
- **Pieds au sol** : le point d'appui le plus bas (orteils ou cheville) est ramené à sa hauteur de repos, quelles que soient les proportions ; en courant, rebond de la course sans jamais passer sous le sol.
- **Trajectoires** : démarrage et arrêt progressifs, freinage avant l'arrivée et avant chaque virage, coins arrondis (rayon ≤ 42 cm, sans quitter l'espace entre les chaises), corps et regard qui anticipent les virages, pivot sans brusquerie à l'arrêt ; on se lève avant de partir et on s'assoit une fois tourné vers sa table, en se penchant en avant.
- Les réglages sont dans `GAIT` (`scene.js`) ; `npm run e2e:mouvement` les mesure image par image.

### Avatars des joueurs : homme ou femme selon le prénom

Quand un élève tape son prénom, le téléphone propose aussitôt l'avatar **Homme** ou **Femme**
(« Mélanie » → Femme, « Pier-Luc » → Homme). Un appui sur l'autre bouton corrige ; pour un prénom mixte
(Dominique, Charlie, Sasha…) ou inconnu, rien n'est coché et le joueur choisit (sinon, un avatar au hasard).
Le genre vient de `prenoms.js`, construit par `tools/prenoms/build.py` à partir du
[Fichier des prénoms de l'INSEE](https://www.insee.fr/fr/statistiques/2540004) (naissances depuis 1955,
Licence Ouverte) : 16 000 prénoms, plus les prénoms composés et quelques prénoms québécois (Marie-Pier,
Pier-Luc, Andréanne…) ; pour un prénom absent, sa terminaison décide quand elle est nettement marquée.

Chaque joueur reçoit la tenue **la moins portée** de la classe : 9 tenues d'homme et 12 de femme
(couleurs de hauts et de pantalons, teints de peau, cheveux châtains, blonds, bruns ou auburn), donc pas de
jumeaux avant 21 joueurs. Les hommes ne portent jamais la tenue de Klaus ou de Mike (mêmes personnages).
La tenue est enregistrée avec le joueur : le projecteur et les téléphones montrent exactement le même personnage.
Les tenues sont des variantes de texture (`assets/var/`, version allégée `_m` pour les téléphones),
recolorées vêtement par vêtement en gardant plis et coutures, par `tools/avatars/variants.py`
(même maillage, même shader : aucune recompilation quand un joueur arrive).

### Avatars des profs (ressemblance)

Philippe et Mélanie ont leur propre visage : la photo est projetée sur la tête 3D depuis une caméra
ajustée sur des repères (yeux, nez, bouche, menton), puis le teint du visage, du cou et des mains est harmonisé.
Philippe : cheveux bruns poivre et sel, veste anthracite, chemise sombre à motifs, sans cravate.
Mélanie : cheveux blonds mi-longs avec raie (mèches générées autour du crâne), chemisier blanc,
perles d'oreilles et collier. Les outils sont dans `tools/profs/` (les photos ne sont pas dans le dépôt :
les placer dans `tools/profs/photos/` pour régénérer). Projecteur : `joe_hd.glb`, `louise_hd.glb` ;
téléphones : `joe.glb`, `louise.glb` (textures 1024 px, cheveux allégés).

## 7 bis. Salle de classe réaliste (éclairage précalculé)

La salle est modélisée dans Blender par un script (`tools/room/build_room.py`), aux mêmes cotes que le jeu :
fenêtres avec cadres, convecteurs et store, plafond suspendu avec ossature et luminaires encastrés,
murs en blocs de béton peints, tables en stratifié, chaises à coque, bureau en chêne, portables, cahiers,
gourdes, sacs à dos, plantes, babillard, horloge, porte avec hublot…
Les textures (sol en dalles de vinyle, blocs, plafond, bois, stratifié…) sont générées par `tools/room/textures.py`.

Tout l'éclairage de la salle est **précalculé par lancer de rayons** (moteur Cycles de Blender) :
lumière des plafonniers et du ciel, ombres douces, lumière qui rebondit sur les murs et le sol,
coins plus sombres. Le résultat est débruité (OpenImageDenoise) et stocké dans une texture (`assets/room_lm.webp`).
Seul le soleil direct reste calculé en temps réel, pour les ombres mobiles des personnages.
Les personnages sont éclairés par une capture à 360° de la salle elle-même.
C'est plus réaliste **et** plus léger pour l'ordinateur que l'ancien éclairage (9 lampes en temps réel + occlusion).

Rendu des personnages et de la caméra :
- **matières** : la texture de brillance de chaque personnage règle la rugosité zone par zone (peau satinée,
  yeux et lèvres humides, cuir brillant, tissus mats) au lieu d'une valeur unique pour tout le corps ;
- **cheveux et cils** : bords de mèches adoucis par l'anticrénelage (alpha-to-coverage) ;
- **profondeur de champ** en gros plan (cri de Philippe, YOUHOU, scène de Klaus et Mike, profs) : le
  personnage reste net, le fond se floute doucement, comme avec une vraie caméra ; aucun flou en plan large,
  et le flou se coupe tout seul si l'ordinateur peine ;
- pas d'étiquettes de prénoms qui flottent au fond des gros plans ;
- **fluidité** : les personnages proches de la caméra sont animés à chaque image ; le chrono, l'horloge et
  les bulles ne réécrivent la page que lorsqu'ils changent (bulles déplacées par la carte graphique).

- Si la salle réaliste ne se charge pas, le jeu affiche automatiquement l'ancienne salle simplifiée.
- Pour forcer la salle simplifiée sur un ordinateur faible : ajoutez `&room=0` à l'adresse
  (exemple : `index.html?room=0`).
- Les téléphones reçoivent une version allégée (`room_m.glb`, textures réduites) et une lightmap 2048 px
  qui contient aussi le soleil direct et ses ombres : une seule passe de rendu par image, sans carte d'ombres
  ni post-traitement (l'étalonnage est fait dans les matériaux), et seule la résolution s'adapte si le
  téléphone peine (jamais de recompilation, donc pas d'à-coup).

Pour régénérer la salle (environ 45 minutes de calcul sur 2 cœurs) :
```bash
python3.11 -m venv venv && venv/bin/pip install bpy pillow numpy      # Blender 5 en module Python
python3 tools/room/textures.py tex                                     # textures
python3 tools/room/sky.py <faces_Park2> sky 90                         # panorama extérieur
venv/bin/python tools/room/build_room.py --tex tex --sky sky --out out --lm 4096 --samples 64
venv/bin/python tools/room/build_room.py --tex tex --sky sky --out out_p --lm 2048 --pack-lm 4096 \
    --samples 64 --sun-scale 0.5128 --check out/lm_raw.exr --bake-only      # lightmap téléphones (soleil inclus, ≈ 1 h)
python3 tools/room/package.py out sky assets --mobile out_p             # compression pour le web
```
`--sun-scale` vaut 1 / `gain` (voir `assets/room.json`) : le soleil précalculé a la même intensité que le
soleil temps réel du projecteur. `--check` vérifie que les UV sont identiques à celles du premier calcul.

**Crédits** : vue extérieure « Park2 » d'Emil Persson ([Humus](https://www.humus.name), licence CC BY 3.0).
Voix générées avec Microsoft Azure Speech (voix neuronales fr-CA, fr-FR et multilingues).

## 8. Après la présentation

Dans la console Firebase, supprimez le nœud `rooms` ou remettez les règles à `".read": false, ".write": false`. Les règles fournies laissent n'importe qui écrire dans `rooms` : c'est pratique pour un événement de classe, pas pour un usage permanent.

## Synchronisation projecteur ↔ téléphones

Le projecteur est la seule source de vérité : c'est lui qui fait bouger les personnages.
Cinq fois par seconde, tant que quelque chose bouge, il publie un instantané compact de la salle
(position, orientation, assis/debout, marche, réaction, parole de chaque personnage) dans
`rooms/<code>/snap`, et l'état du décor (coins, ligne, drapeau, tableau) dans `rooms/<code>/world`.
Les téléphones n'inventent rien : ils affichent ces instantanés avec 0,3 s de retard, en interpolant
entre deux instantanés. Résultat mesuré par les tests : même position au centimètre près, mouvement
fluide, décalage de 0,15 à 0,5 s. Si le projecteur est rechargé, les téléphones se recalent tout seuls.

## Tests automatiques

À lancer après chaque modification :

```bash
npm install          # une seule fois
npm test             # règles du jeu, points, configuration, voix, prénoms → avatars (2 secondes)
npm run e2e          # vraie partie : projecteur + 2 téléphones (avatars homme/femme, Babillage…) dans Chrome/Edge
npm run e2e:jeu      # partie complète jouée depuis 2 téléphones : chaque type d'activité, points, résultat final
npm run e2e:rendu    # rendu 3D : pas d'écran noir, perte du contexte WebGL, flou des gros plans, tenues sans recompilation, téléphone léger
npm run e2e:mouvement # démarche : glissement des pieds, contact avec le sol, virages, démarrages et arrêts, chaise à chaise (seuils)
npm run check        # tout ce qui précède
npm run voix:check   # en ligne : chaque réplique a sa voix, dans Firebase ou dans voix/ (lecture seule)
```

Le test de rendu reproduit notamment le « flash noir » : un seul pixel invalide (NaN ou infini, venant
d'une normale dégénérée ou d'un reflet trop intense) était étalé par le halo lumineux sur tout l'écran.
Ces valeurs sont maintenant neutralisées avant le halo ; le test vérifie que l'image reste intacte.
Il vérifie aussi qu'un redimensionnement n'efface jamais le canevas entre deux images, que l'image revient
après une perte du contexte WebGL (pilote réinitialisé) et que le téléphone reste dans son budget de dessin.

Le test de bout en bout vérifie notamment qu'après un rechargement du projecteur ou une nouvelle partie
dans la même salle, les téléphones peuvent encore répondre (aucune réponse « fantôme » d'une partie précédente).
Si Chrome n'est pas trouvé : `CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe" npm run e2e`.
