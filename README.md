# ⚔️ Les Légendes des Ardennes

Un petit jeu de rôle d'action en 2D, vue de dessus (style *Zelda*), inspiré du
folklore et des légendes des **Ardennes** : le cheval **Bayard**, les **Nutons**,
la **Fée de la Semois** et le terrible **Sanglier Maudit**.

Le jeu tourne entièrement dans le navigateur, **sans aucune dépendance ni
ressource externe** : tous les graphismes sont dessinés en pixel-art
procédural sur un `<canvas>` HTML5.

## ▶️ Jouer

Ouvre simplement le fichier `index.html` dans un navigateur web moderne.

```bash
# au choix, pour servir localement :
python3 -m http.server 8000
# puis ouvre http://localhost:8000
```

(Un double-clic sur `index.html` fonctionne aussi, le jeu n'utilise pas de
modules ES qui nécessiteraient un serveur.)

## 🎮 Commandes

| Action            | Touches                                   |
| ----------------- | ----------------------------------------- |
| Se déplacer       | Flèches directionnelles ou `Z` `Q` `S` `D` |
| Coup d'épée       | `Espace` ou `X`                            |
| Parler / Action   | `E`                                        |
| Avancer le texte  | `Espace` / `E` / `Entrée`                  |

## 🗺️ But du jeu

La forêt des Ardennes est maudite. Pour libérer le cheval légendaire **Bayard**,
tu dois :

1. Retrouver les **trois Pierres de Fée** disséminées dans le monde :
   - la **Pierre de Lune** dans la *Forêt du Nord* ;
   - la **Pierre de Rivière** au-delà du pont de la *Semois* ;
   - la **Pierre des Profondeurs** dans la *Grotte des Nutons*.
2. Une fois les trois Pierres réunies, les rochers scellés au sud du village
   s'ouvrent sur la **Clairière du Sanglier**.
3. Vaincre le **Sanglier Maudit** pour briser le sortilège.

Parle aux habitants (l'Ancien, la Fée, le Bûcheron, les Nutons), coupe les
buissons, ramasse les cœurs ❤ pour te soigner et les rubis 💎.

## 🧱 Structure du projet

```
index.html        Page + écrans titre/dialogue/fin
style.css         Mise en page et habillage
js/data.js        Constantes, cartes du monde, PNJ, dialogues, quête
js/world.js       Rendu des tuiles et collisions
js/entities.js    Héros, ennemis, objets, PNJ
js/game.js        Boucle de jeu, état, transitions, combat, HUD
```

## ✨ Fonctionnalités

- Monde divisé en plusieurs écrans connectés avec transitions automatiques.
- Déplacement 4 directions, collisions tuile par tuile, glissement le long des murs.
- Combat à l'épée (coup directionnel), buissons coupables.
- Ennemis : sangliers chargeurs, feux follets flottants, et un **boss** final.
- Système de cœurs (points de vie + invulnérabilité temporaire).
- PNJ avec dialogues, panneaux, objets à ramasser, quête en 3 étapes.
- HUD (cœurs, pierres, rubis), messages contextuels, écrans titre et de fin.
