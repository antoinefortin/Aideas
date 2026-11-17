# Bille

Un platformer 3D où l'on fait rouler une bille jusqu'au portail de sortie. Tout est procédural : chaque niveau est construit à partir d'une graine (plateformes, pièges, gemmes, points de contrôle), tout comme le ciel, les îles flottantes, la mer de nuages, les matériaux et les sons. Les niveaux sont infinis et deviennent plus durs.

## Jouer

**En ligne (GitHub Pages) :** https://antoinefortin.github.io/Aideas/threejs-environment-experiments/bille/

**En local, en une commande** (git + Python 3) :

```bash
git clone --depth 1 --filter=blob:none --sparse https://github.com/antoinefortin/Aideas.git && cd Aideas && git sparse-checkout set threejs-environment-experiments/bille && sh threejs-environment-experiments/bille/run.sh
```

Paramètres d'URL : `?level=7` pour commencer au niveau 7, `?seed=12345` pour une graine précise.

## Contrôles

- **WASD / ZQSD / flèches** — rouler (relatif à la caméra) · **Espace** — sauter (maintenir = plus haut)
- **Glisser la souris** — tourner la caméra · **molette** — zoom
- **R** — revenir au dernier point de contrôle · **N** — graine aléatoire · **Échap / P** — pause, choix du niveau, son
- Manette (stick gauche + A, stick droit pour la caméra) et écran tactile (joystick + bouton Saut)

## Ce que le générateur pose

Dalles, trous à sauter, poutres étroites (parfois en zigzag), virages, rampes, escaliers, pierres de gué, plateformes navettes, ascenseurs, plaques tournantes, pales qui balaient la plateforme, plots rebondissants, tuiles qui s'effondrent puis réapparaissent, trampolines — de plus en plus fréquents, étroits et rapides avec le niveau. Un point de contrôle tous les quatre segments, des gemmes au-dessus des sauts.

## Comment ça marche

- **`src/level.js`** — un « curseur » avance dans le ciel et pose des segments tirés au sort (RNG à graine) dans une réserve qui s'agrandit avec le niveau ; le chemin ne revient jamais en arrière.
- **`src/physics.js`** — physique maison : une sphère contre des boîtes orientées, dont certaines sont cinématiques (elles poussent et transportent la bille via la vitesse de leur surface).
- **`src/main.js`** — contrôle façon platformer : élan, coyote time, saut bufferisé, saut variable, transport par les plateformes mobiles ; caméra qui suit et s'aligne doucement sur la direction de la bille ; HUD, menus, records sauvegardés.
- **`src/world.js`** — 6 thèmes de couleurs, shader des plateformes (grille, rayures de danger, fissures, néon), bille marbrée, ciel analytique (soleil, nuages, étoiles) qui sert aussi d'éclairage (PMREM), îles low-poly et mer de nuages.
- **`src/audio.js`** — sons synthétisés (roulement, saut, atterrissage, gemmes, trampoline, fanfare).
