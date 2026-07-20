# Backend — API REST & Logique Métier (MVP)

Stack retenue : **Python 3.12 · FastAPI · SQLAlchemy 2 (async) · Pydantic v2 · Alembic · PostgreSQL 16**.
Alternative équivalente : Node.js/TypeScript (NestJS + Prisma) — les contrats ci-dessous restent identiques.

## 1. Organisation du code

```
services/api/app/
├── core/
│   ├── config.py          # settings (pydantic-settings), DATABASE_URL, JWT_SECRET
│   ├── database.py        # engine async + session factory
│   └── security.py        # hash bcrypt, création/validation JWT
├── modules/
│   ├── users/             # inscription, login, profil (poids, niveau, fuseau)
│   ├── advice/            # CMS sportif : listing, recherche, détail
│   ├── plans/             # templates + RÉTRO-PLANNING
│   ├── workouts/          # logs de séances, calendrier
│   └── energy/            # calcul MET, agrégats caloriques (contrat Nutrition)
│       └── (chaque module contient : router.py, service.py, repository.py, schemas.py)
└── main.py                # montage des routers sous /api
```

Règle de dépendance : `workouts` **appelle** `energy` (calcul des calories au moment du log),
mais `energy` ne dépend d'aucun autre module. C'est ce qui permet à la future brique
`nutrition` de consommer `energy` sans entraîner le reste.

## 2. Endpoints du MVP

| Méthode | Route | Rôle | Auth |
|---|---|---|---|
| POST | `/api/auth/register` | Création de compte (email, mot de passe, poids, niveau) | — |
| POST | `/api/auth/login` | JWT access + refresh | — |
| GET | `/api/users/me` | Profil courant | ✅ |
| PATCH | `/api/users/me` | Mise à jour poids / niveau / fuseau | ✅ |
| GET | `/api/sports` | Référentiel des sports | ✅ |
| **GET** | **`/api/advice`** | Liste paginée avec filtres `?sport=`, `?category=`, `?level=`, `?q=` (plein-texte) | ✅ |
| GET | `/api/advice/{slug}` | Détail d'un conseil (Markdown) | ✅ |
| GET | `/api/plans/templates` | Catalogue des templates publiés (filtres sport/niveau/distance) | ✅ |
| **POST** | **`/api/plans/generate`** | **Rétro-planning** : instancie un plan personnalisé | ✅ |
| GET | `/api/plans/active` | Plan actif + calendrier complet (`user_scheduled_workouts`) | ✅ |
| GET | `/api/plans/active/week` | Semaine courante uniquement (payload léger pour le Dashboard) | ✅ |
| DELETE | `/api/plans/active` | Abandon du plan (statut `abandonne`) | ✅ |
| **POST** | **`/api/workouts/log`** | Validation d'une séance (durée réelle, RPE 1–10, statut) | ✅ |
| GET | `/api/workouts/logs?from=&to=` | Historique | ✅ |
| GET | `/api/users/me/calories/daily?date=` | **Contrat énergétique stable** (vue `daily_burned_calories`) | ✅ |

## 3. Algorithme de rétro-planning — `POST /api/plans/generate`

### Contrat

```jsonc
// Requête
{
  "race_template_id": "8f14e45f-…",
  "race_date": "2026-10-11"
}

// Réponse 201
{
  "plan_id": "…",
  "start_date": "2026-07-20",
  "race_date": "2026-10-11",
  "weeks_generated": 12,
  "workouts_generated": 36,
  "truncated_weeks": 0,            // > 0 si le plan a dû être compressé
  "warnings": []
}
```

### Logique (on part de la fin : la date de course est l'ancre)

```python
def generate_plan(user: User, template: RaceTemplate, race_date: date) -> Plan:
    today = date.today()

    # 1. Garde-fous
    if race_date <= today:
        raise DomainError("RACE_DATE_IN_PAST")
    if user.level < template.required_level:
        warnings.append("LEVEL_BELOW_TEMPLATE")        # avertit, ne bloque pas
    if repo.has_active_plan(user.id):
        raise DomainError("ACTIVE_PLAN_EXISTS")        # 409 — un seul plan actif

    # 2. Ancrage : la DERNIÈRE semaine du template se termine le jour de la course.
    #    On aligne les semaines sur des lundis (ISO) pour une lecture calendaire propre.
    race_week_monday = race_date - timedelta(days=race_date.isoweekday() - 1)
    start_date = race_week_monday - timedelta(weeks=template.duration_weeks - 1)

    # 3. Compression si l'utilisateur s'y prend trop tard :
    #    on TRONQUE les premières semaines (le foncier), jamais l'affûtage.
    truncated = 0
    while start_date < today and truncated < template.duration_weeks - MIN_WEEKS:
        start_date += timedelta(weeks=1)
        truncated += 1
    if start_date < today:
        raise DomainError("NOT_ENOUGH_TIME")           # < MIN_WEEKS (= 4) restantes

    # 4. Projection des séances : date réelle = start + (semaine-1)*7 + (jour-1),
    #    en ne gardant que les semaines [truncated+1 .. duration_weeks].
    scheduled = []
    for week in template.weeks[truncated:]:
        week_monday = start_date + timedelta(weeks=week.week_number - 1 - truncated)
        for w in week.workouts:
            d = week_monday + timedelta(days=w.day_of_week - 1)
            if d > race_date:
                continue                               # rien après la course
            scheduled.append(snapshot(w, week, d))     # copie titre/descr/RPE/phase

    # 5. La course elle-même est ajoutée comme séance 'course_objectif' le jour J.
    scheduled.append(race_workout(template, race_date))

    # 6. Écriture atomique : user_active_plans + bulk insert user_scheduled_workouts.
    with repo.transaction():
        plan = repo.create_plan(user.id, template.id, race_date, start_date)
        repo.bulk_insert_scheduled(plan.id, scheduled)
    return plan
```

Points clés :
- **Snapshot** : les champs descriptifs sont copiés dans `user_scheduled_workouts` —
  l'édition future d'un template ne modifie jamais un plan déjà instancié.
- **Compression contrôlée** : on sacrifie le foncier, jamais l'affûtage (c'est la
  pratique d'entraînement standard) ; en dessous de `MIN_WEEKS = 4` semaines restantes,
  on refuse avec un message explicite.
- **Atomicité** : tout est créé dans une transaction ; l'index partiel
  `uq_one_active_plan_per_user` fait office de verrou contre les doubles créations.

## 4. Calculateur énergétique — module `energy`

### Formule

```
kcal = MET × poids_kg × (durée_min / 60)
```

Résolution du MET, dans l'ordre :
1. `template_workouts.met_override` de la séance planifiée (si le log est rattaché) ;
2. sinon `sports.base_met` ;
3. modulation optionnelle par l'intensité ressentie : `MET_effectif = MET × (0.85 + RPE × 0.03)`
   (RPE 5 → ×1.0 ; RPE 10 → ×1.15 ; RPE 1 → ×0.88). Simple, borné, explicable.

```python
def compute_calories(*, met: float, weight_kg: float,
                     duration_min: int, rpe: int | None = None) -> float:
    factor = 0.85 + 0.03 * rpe if rpe else 1.0
    return round(met * factor * weight_kg * duration_min / 60, 1)
```

### Contrat stable pour la Nutrition

`GET /api/users/me/calories/daily?date=2026-07-20` lit la vue SQL `daily_burned_calories` :

```jsonc
{
  "date": "2026-07-20",
  "total_calories": 612.5,
  "total_duration_min": 55,
  "completed_workouts": 1
}
```

Ce endpoint (et le service `EnergyService.daily_burned(user_id, day)`) est le **point
d'ancrage de la brique Nutrition** : le futur bilan `apports − dépenses` le consommera
tel quel. Il ne doit jamais changer de forme sans versionnement (`/api/v2/…`).

## 5. Validation d'une séance — `POST /api/workouts/log`

```jsonc
// Requête
{
  "scheduled_workout_id": "…",     // null pour une séance libre hors plan
  "sport_id": 1,                   // requis si séance libre
  "performed_at": "2026-07-20T18:30:00+02:00",
  "actual_duration_min": 52,
  "distance_km": 10.4,
  "rpe": 7,
  "status": "complete",            // complete | partiel | manque
  "comment": "Bonnes sensations malgré la chaleur"
}
```

Traitement (transactionnel) :
1. Si `status != "manque"` : `rpe` et `actual_duration_min` obligatoires (la contrainte
   SQL `chk_log_coherence` double la validation Pydantic).
2. Calcul `calories_burned` via `EnergyService` (poids courant de l'utilisateur).
3. Insertion dans `user_workout_logs` (contrainte `UNIQUE(scheduled_workout_id)` :
   une séance planifiée ne se logue qu'une fois — mise à jour via `PATCH`).
4. Propagation du statut sur `user_scheduled_workouts.status`.
5. Réponse : le log créé + le nouveau total `daily_burned_calories` du jour
   (évite un aller-retour au mobile pour rafraîchir la jauge).

Un job quotidien (cron/APScheduler) marque `manque` les séances planifiées dont la date
est dépassée de 48 h sans log — le calendrier reste honnête sans action utilisateur.

## 6. Recherche de conseils — `GET /api/advice`

```
GET /api/advice?sport=trail&category=recuperation&level=intermediaire&q=courbatures&page=1&size=20
```

- `q` → `search_vector @@ websearch_to_tsquery('french', :q)`, tri par `ts_rank`.
- `sport` → jointure `advice_sport_mapping` **ou** conseil transverse (aucun mapping).
- `level` → `target_level IS NULL OR target_level = :level`.
- Seuls les conseils `status = 'publie'` sortent de l'API publique.
- Réponse paginée : `{items: [{slug, title, summary, category, reading_time_min, tags}], total, page}` —
  le corps Markdown n'est renvoyé que par `GET /api/advice/{slug}`.

## 7. Transverse

- **Erreurs** : enveloppe uniforme `{ "error": { "code": "ACTIVE_PLAN_EXISTS", "message": "…" } }` ;
  codes HTTP standards (400 validation, 401/403 auth, 404, 409 conflit métier).
- **Migrations** : Alembic ; le DDL `02-schema-base-de-donnees.sql` est la référence de la migration initiale.
- **Tests** : pytest + testcontainers-postgres ; cas critiques = rétro-planning
  (ancrage lundi, compression, refus < 4 semaines) et cohérence des logs.
- **Docs** : OpenAPI auto-générée (`/docs`), consommée pour générer le client TypeScript du mobile.
