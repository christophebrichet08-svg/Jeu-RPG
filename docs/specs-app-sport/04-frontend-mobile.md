# Frontend — Application Mobile (MVP)

Stack retenue : **React Native (Expo SDK 52+) · TypeScript · Expo Router · TanStack Query ·
Zustand · expo-sqlite**. Approche **mobile-first**, iOS + Android depuis une base unique.
(Alternative Flutter : mêmes écrans, cache via Hive/Drift, état via Riverpod — non détaillée ici.)

## 1. Arborescence

```
apps/mobile/
├── app/                          # Expo Router (file-based routing)
│   ├── (auth)/
│   │   ├── login.tsx
│   │   └── register.tsx
│   └── (tabs)/
│       ├── index.tsx             # 🏠 Dashboard
│       ├── plan.tsx              # 📅 Calendrier / Plan de course
│       ├── advice/
│       │   ├── index.tsx         # 📚 Bibliothèque de conseils
│       │   └── [slug].tsx        # Détail d'un conseil (Markdown)
│       ├── workout/
│       │   └── [id].tsx          # Détail séance + modal de validation (RPE)
│       └── profile.tsx
├── src/
│   ├── api/                      # client HTTP généré depuis l'OpenAPI + intercepteurs JWT
│   ├── features/                 # hooks métier par domaine (miroir des modules backend)
│   │   ├── dashboard/  plan/  advice/  workout-log/
│   ├── offline/                  # cache SQLite : schéma, repositories, outbox de sync
│   ├── stores/                   # Zustand : session, préférences UI
│   └── ui/                       # design system : Card, Gauge, WeekTimeline, RpeSlider…
```

## 2. Gestion de l'état — deux natures, deux outils

| Nature | Outil | Exemples |
|---|---|---|
| **État serveur** (données de l'API, à cacher/invalider) | TanStack Query | plan actif, semaine courante, conseils, calories du jour |
| **État client** (local, synchrone) | Zustand | session JWT, filtres de recherche, brouillon du formulaire RPE |

Clés de requête normalisées : `['plan','active']`, `['plan','week',isoWeek]`,
`['advice',filters]`, `['calories','daily',date]`, `['logs',range]`.
Après `POST /api/workouts/log` → invalidation de `['plan','week']` et `['calories','daily']` ;
la jauge du Dashboard se met à jour sans logique manuelle (la réponse du POST contient
déjà le nouveau total du jour, utilisé en mise à jour optimiste).

## 3. Écrans

### 3.1 🏠 Dashboard (`(tabs)/index.tsx`)

Réponse à la question « qu'est-ce que je fais aujourd'hui ? » en un écran :

```
┌──────────────────────────────────────┐
│  Semaine 7/12 · Phase Spécifique     │  ← ProgressHeader (plan actif)
│  ████████████░░░░░░░  J-38 course    │
├──────────────────────────────────────┤
│  🔥 Calories brûlées aujourd'hui     │  ← CalorieGauge (jauge circulaire)
│        612 kcal                      │     source: GET /calories/daily
├──────────────────────────────────────┤
│  🎯 Séance du jour                   │  ← TodayWorkoutCard
│  VMA — 10 × 400 m   ~55 min · RPE 8  │     CTA « Démarrer / Valider »
├──────────────────────────────────────┤
│  Cette semaine  ✅ ✅ ⬜ 🎯 ⬜ ⬜ 💤   │  ← WeekStrip (7 pastilles de statut)
└──────────────────────────────────────┘
```

- Source unique : `GET /api/plans/active/week` (payload léger) + `GET /calories/daily`.
- Sans plan actif : état vide → CTA vers le catalogue de templates.
- La `CalorieGauge` est volontairement un composant autonome branché sur
  `['calories','daily']` : la brique Nutrition la remplacera par une jauge
  bilan (apports/dépenses) **sans toucher au reste de l'écran**.

### 3.2 📅 Calendrier / Plan de course (`(tabs)/plan.tsx`)

- **Timeline verticale de semaines** (une carte par semaine, badge de phase :
  Foncier / Spécifique / Affûtage), scroll initial ancré sur la semaine courante.
- Chaque semaine déplie ses séances : jour, type, durée, et **statut visuel**
  (✅ validée · 🟠 partielle · ❌ manquée · ⬜ à venir · 🎯 course).
- Semaines passées repliées par défaut avec un résumé (« 2/3 séances validées »).
- Tap sur une séance → `workout/[id]` : consigne complète (Markdown), RPE cible,
  bouton « Valider la séance ».
- Données : `GET /api/plans/active` (calendrier complet), cache 24 h.

### 3.3 📚 Bibliothèque de conseils (`(tabs)/advice/`)

- Barre de recherche (debounce 300 ms → paramètre `q` du backend, recherche plein-texte).
- Rangée de filtres horizontaux : **catégorie** (chips), **sport**, **niveau**.
- Liste virtualisée (`FlashList`) de cartes : titre, chapô, catégorie, temps de lecture.
- Détail `[slug]` : rendu Markdown natif (`react-native-markdown-display`),
  tags cliquables (relancent une recherche), lien « Conseils similaires »
  (même catégorie + même sport).
- Chaque conseil **ouvert** est persisté dans le cache SQLite → relisible hors-ligne.

### 3.4 Validation de séance (modal depuis Dashboard ou Plan)

- Statut (Complète / Partielle / Manquée) → si manquée, le reste se masque.
- Durée réelle (pré-remplie avec la durée prévue), distance optionnelle.
- **RpeSlider 1–10** avec libellés ancrés (« 3 · facile, je peux chanter » … « 9 · presque maximal »).
- Commentaire libre. Soumission → `POST /api/workouts/log` (ou outbox si hors-ligne),
  retour immédiat sur le Dashboard avec jauge et pastilles mises à jour.

## 4. Cache local & mode hors-ligne (`src/offline/`)

Base **expo-sqlite**, trois tables miroirs + une file d'attente :

```sql
CREATE TABLE cached_week_workouts (   -- la semaine courante du plan (+ la suivante)
    id TEXT PRIMARY KEY,              -- uuid serveur
    payload TEXT NOT NULL,            -- JSON de la séance (snapshot)
    scheduled_date TEXT NOT NULL,
    fetched_at TEXT NOT NULL
);
CREATE TABLE cached_advice (          -- conseils déjà consultés
    slug TEXT PRIMARY KEY,
    payload TEXT NOT NULL,            -- JSON complet (dont content_md)
    fetched_at TEXT NOT NULL
);
CREATE TABLE outbox_workout_logs (    -- logs créés hors-ligne, en attente de sync
    local_id TEXT PRIMARY KEY,
    payload TEXT NOT NULL,            -- corps du POST /api/workouts/log
    created_at TEXT NOT NULL,
    sync_attempts INTEGER NOT NULL DEFAULT 0
);
```

Stratégie :
1. **Lecture** : TanStack Query interroge d'abord le réseau ; en échec (`NetInfo`
   hors-ligne), le repository local sert la dernière version SQLite. L'UI affiche un
   bandeau discret « Mode hors-ligne — données du {date} ».
2. **Écriture** : la validation d'une séance hors-ligne écrit dans `outbox_workout_logs`
   et met à jour l'UI de façon optimiste (pastille ✅, jauge estimée localement avec la
   même formule MET — le serveur reste la source de vérité et corrige à la sync).
3. **Synchronisation** : au retour du réseau (listener `NetInfo`) et à chaque démarrage,
   l'outbox est rejouée en FIFO. `local_id` est envoyé comme clé d'idempotence
   (`Idempotency-Key`) pour éviter les doublons ; en cas de conflit 409 (séance déjà
   loguée), l'entrée locale est écartée et les données serveur font foi.
4. **Éviction** : conseils en cache > 30 jours purgés au démarrage ; le plan est
   re-mis en cache à chaque affichage réussi du Dashboard.

## 5. Transverse

- **Auth** : tokens en `expo-secure-store` ; intercepteur de refresh silencieux ;
  déconnexion → purge du cache SQLite.
- **Design system** : tokens (couleurs par phase du plan, échelle d'espacement),
  composants `ui/` purs et testables ; thème sombre dès le MVP.
- **Accessibilité** : cibles ≥ 44 pt, labels sur la jauge et les pastilles de statut,
  le RpeSlider est pilotable au lecteur d'écran.
- **Tests** : Jest + React Native Testing Library sur les hooks (`features/`) et la
  logique offline (outbox/rejeu) ; Maestro pour 2 parcours E2E :
  « générer un plan » et « valider la séance du jour ».
