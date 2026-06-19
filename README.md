# 🎮 Légendes des Ardennes — Version Pokémon

Un jeu de rôle en pixel-art inspiré des **vieux jeux Pokémon (Game Boy Advance)**,
sur le thème du folklore des **Ardennes** : le cheval-fée **Bayard**, les **Nutons**,
la **Fée de la Semois**, le **Loup d’Ardenne** et le terrible **Sanglier Maudit**.

Tout tourne dans le navigateur, **sans aucune dépendance ni image externe** :
les graphismes sont dessinés en pixel-art procédural, rendus dans un backbuffer
240×176 mis à l'échelle ×3 pour un rendu net et rétro.

## ▶️ Jouer

Ouvre `index.html` dans un navigateur moderne (un double-clic suffit).

```bash
python3 -m http.server 8000   # puis http://localhost:8000
```

## 🎮 Commandes

| Action                | Touches                                |
| --------------------- | -------------------------------------- |
| Marcher (case à case) | Flèches ou `Z` `Q` `S` `D`              |
| Parler / Valider      | `Espace` · `E` · `Entrée`              |
| Annuler / Retour      | `X` · `Échap`                          |

## 🗺️ Déroulé

1. Tu démarres au **village d’Olloy** avec ton **Follet** (créature de départ).
   Va voir **l’Ancien** dans la maison au toit rouge pour la quête.
2. Traverse les **hautes herbes** : des créatures sauvages t’y attaquent.
   Combats-les pour **monter de niveau**, ou **capture-les** (Pierres de Capture
   données par la Fée de la Semois, à l’ouest, après le pont).
3. Récupère les **trois Pierres de Fée** :
   - dans la **forêt du nord**,
   - de l’autre côté de la **Semois** (à l’ouest),
   - dans la **Grotte des Nutons** (à l’est, dans la montagne).
4. Les trois pierres réunies, la **barrière magique** du sud disparaît :
   descends affronter le **Sanglier Maudit** pour briser la malédiction et
   libérer Bayard.

Tes créatures K.O. ? Rentre chez toi : **Maman** te soigne (et un repos
complet aussi). Si toute ton équipe tombe, tu te réveilles à la maison.

## ⚔️ Système de combat (tour par tour)

- **Attaque** (chaque créature a 2-3 attaques typées), **Capture**, **Équipe**
  (changer de créature) et **Fuite**.
- **Types** : Bête, Esprit, Fée, Terre — avec un tableau d’efficacités
  (« super efficace », « pas très efficace »).
- **Niveaux & XP** : les stats augmentent, les PV remontent à chaque niveau.
- Barres de PV animées, texte qui s’affiche lettre par lettre, etc.

## 🧱 Structure

```
index.html        Page + canvas mis à l'échelle
style.css         Habillage type console portable
js/tiles.js       Atlas de tuiles 16×16 (pixel-art pré-rendu)
js/sprites.js     Sprites des dresseurs et des créatures
js/data.js        Espèces, attaques, types, progression (XP/niveaux)
js/maps.js        Monde généré + intérieurs, bâtiments, PNJ, objets, warps
js/battle.js      Combat au tour par tour (rendu + machine à états)
js/game.js        Boucle, déplacement à la grille, caméra, dialogues, rencontres
```

## ✨ Points clés façon Pokémon

- Déplacement **case par case** avec animation de marche et **caméra qui défile**.
- Grande carte du **monde** qui scrolle + **intérieurs** reliés par des portes.
- **Rencontres aléatoires** dans les hautes herbes → **écran de combat** dédié.
- **Boîtes de dialogue** et menus classiques, **HUD** (Pierres, captures, équipe).
- Boss final scénarisé : le **Sanglier Maudit**.
