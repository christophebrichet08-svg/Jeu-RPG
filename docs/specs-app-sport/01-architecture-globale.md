# Application Sport & Préparation de Course — Architecture Globale (MVP)

> Spécifications techniques rédigées pour le MVP. Focus : **sport et planification de course**,
> avec une architecture modulaire « fenêtre ouverte » permettant d'ajouter une brique
> Nutrition/Calories sans refonte.

## 1. Vision d'ensemble

Le système se compose de trois couches :

```mermaid
flowchart LR
    subgraph Client["📱 App Mobile (React Native / Expo)"]
        UI[Écrans Dashboard / Calendrier / Conseils]
        Cache[(Cache local SQLite)]
        UI <--> Cache
    end

    subgraph API["⚙️ Backend API REST (Python / FastAPI)"]
        AdviceMod[Module Advice<br/>CMS sportif]
        PlanMod[Module Planning<br/>rétro-planning]
        WorkoutMod[Module Workouts<br/>logs + RPE]
        EnergyMod[Module Energy<br/>calories MET]
        NutriMod[/"Module Nutrition<br/>(futur — fenêtre ouverte)"/]
    end

    subgraph Data["🗄️ PostgreSQL 16"]
        KB[(Référentiel de<br/>connaissances)]
        Templates[(Templates de<br/>plans de course)]
        UserData[(Données utilisateur<br/>+ exécution réelle)]
    end

    Client -- HTTPS / JSON --> API
    API --> Data
    EnergyMod -. contrat stable<br/>daily_burned_calories .-> NutriMod
```

## 2. Choix de stack (et justifications)

| Couche | Technologie | Justification |
|---|---|---|
| Base de données | **PostgreSQL 16** | Relationnel normalisé, `ENUM` natifs, recherche plein-texte (`tsvector`) pour la bibliothèque de conseils, vues pour exposer les agrégats calories. |
| Backend | **Python 3.12 + FastAPI + SQLAlchemy 2 + Alembic** | Typage fort via Pydantic, OpenAPI généré automatiquement (contrat consommé par le mobile), Alembic pour migrer le schéma quand la brique Nutrition arrivera. |
| Frontend | **React Native (Expo) + TypeScript** | Cross-platform iOS/Android, écosystème mature pour le cache local (`expo-sqlite`) et la gestion d'état serveur (TanStack Query). |
| Auth | **JWT (access + refresh)** | Standard, sans état côté serveur, compatible mobile. |

## 3. Principe de modularité « fenêtre ouverte »

La future brique Nutrition est anticipée par trois décisions structurantes :

1. **Découpage backend par modules métier** (`advice`, `plans`, `workouts`, `energy`) :
   chaque module possède ses routers, services et repositories. La nutrition sera un
   cinquième module, sans toucher aux autres.
2. **Le calcul énergétique est isolé dans le module `energy`** et exposé par un contrat
   stable : `GET /api/users/me/calories/daily`. La brique Nutrition consommera ce même
   endpoint (ou le service interne `EnergyService`) pour calculer le bilan
   *calories ingérées − calories brûlées*, sans dépendre du module `workouts`.
3. **Côté base de données**, l'agrégat `daily_burned_calories` est une **vue SQL** :
   la nutrition pourra la joindre à ses futures tables (`meals`, `food_items`,
   `daily_intake`) sans duplication de logique. Les tables nutrition vivront dans un
   schéma dédié `nutrition` pour garder la frontière explicite.

## 4. Les trois blocs de données

| Bloc | Rôle | Tables |
|---|---|---|
| **A. Référentiel de connaissances** (CMS sportif) | Conseils éditoriaux : récupération, blessures, équipement, technique. | `advice_categories`, `sports_advice`, `advice_sport_mapping`, `advice_tags`, `advice_tag_mapping` |
| **B. Moteur de planification** (templates) | Bibliothèque de plans types, structurés en semaines et séances. | `sports`, `race_templates`, `template_weeks`, `template_workouts` |
| **C. Utilisateur & exécution réelle** | Profil, plan actif instancié par rétro-planning, historique des séances. | `users`, `user_active_plans`, `user_scheduled_workouts`, `user_workout_logs` |

> **Note d'architecte** — j'ai ajouté une table `user_scheduled_workouts` par rapport au
> brief : le rétro-planning *instancie* les séances du template en dates concrètes.
> Sans cette table, il faudrait recalculer les dates à chaque affichage du calendrier et
> il serait impossible de marquer une séance « manquée » individuellement. C'est la
> matérialisation du calendrier personnalisé demandé par l'algorithme de rétro-planning.

## 5. Flux principaux

### 5.1 Instanciation d'un plan (rétro-planning)
1. L'utilisateur choisit un template (`race_templates`) et une date de course.
2. `POST /api/plans/generate` calcule la date de début **en partant de la fin**
   (voir `03-backend-api.md`, §3).
3. Le backend crée `user_active_plans` + toutes les lignes `user_scheduled_workouts`
   en une transaction.

### 5.2 Validation d'une séance
1. `POST /api/workouts/log` avec durée réelle, RPE (1–10), statut.
2. Le module `energy` calcule les calories (MET × poids × durée) et les stocke dans le log.
3. La vue `daily_burned_calories` reflète immédiatement le nouveau total du jour.

### 5.3 Consultation des conseils
1. `GET /api/advice?sport=trail&category=recuperation&q=courbatures`.
2. Recherche plein-texte PostgreSQL (`tsvector` en français) + filtres relationnels.
3. Le mobile met en cache les conseils consultés (lecture hors-ligne).

## 6. Arborescence cible du dépôt

```
/
├── apps/
│   └── mobile/            # React Native (Expo) — voir 04-frontend-mobile.md
├── services/
│   └── api/               # FastAPI — voir 03-backend-api.md
│       ├── alembic/       # migrations
│       └── app/
│           ├── core/      # config, sécurité, DB session
│           ├── modules/
│           │   ├── advice/
│           │   ├── plans/
│           │   ├── workouts/
│           │   ├── energy/
│           │   └── users/
│           └── main.py
├── db/
│   └── schema.sql         # DDL de référence — voir 02-schema-base-de-donnees.sql
└── docs/specs-app-sport/  # ce dossier
```

## 7. Hors périmètre MVP (mais anticipé)

- Brique Nutrition (schéma `nutrition`, bilan énergétique quotidien).
- Historique de poids (`user_body_metrics`) — le MVP stocke le poids courant sur `users`,
  la table d'historique s'ajoutera sans migration destructive.
- Import GPS/montres connectées (Strava, Garmin) — un champ `external_ref` est déjà prévu
  sur `user_workout_logs`.
- Back-office d'édition des conseils (le MVP alimente le CMS par seeds/SQL).
