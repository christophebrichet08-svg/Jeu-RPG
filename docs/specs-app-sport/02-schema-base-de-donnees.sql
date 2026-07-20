-- ============================================================================
-- APPLICATION SPORT & PRÉPARATION DE COURSE — SCHÉMA POSTGRESQL (MVP)
-- PostgreSQL >= 15. Exécutable tel quel : psql -f 02-schema-base-de-donnees.sql
--
-- Blocs :
--   A. Référentiel de connaissances (CMS sportif)
--   B. Moteur de planification temporelle (templates de course)
--   C. Gestion utilisateur & exécution réelle
--   D. Vue énergétique (contrat pour la future brique Nutrition)
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS citext;      -- emails insensibles à la casse
CREATE EXTENSION IF NOT EXISTS pgcrypto;    -- gen_random_uuid()

-- ----------------------------------------------------------------------------
-- 0. TYPES ÉNUMÉRÉS (vocabulaire contrôlé du domaine)
-- ----------------------------------------------------------------------------

CREATE TYPE sport_level AS ENUM ('debutant', 'intermediaire', 'avance', 'expert');

CREATE TYPE plan_phase AS ENUM ('foncier', 'specifique', 'affutage', 'recuperation');

CREATE TYPE workout_type AS ENUM (
    'endurance_fondamentale',
    'vma',
    'seuil',
    'fractionne',
    'cotes',
    'sortie_longue',
    'recuperation_active',
    'renforcement',
    'course_objectif',    -- la course elle-même (dernier jour du plan)
    'repos'
);

-- Statut d'une séance planifiée dans le calendrier de l'utilisateur.
CREATE TYPE scheduled_status AS ENUM ('planifie', 'complete', 'partiel', 'manque');

-- Statut d'un log : une séance loguée est forcément réalisée (au moins en partie)
-- ou explicitement marquée manquée.
CREATE TYPE log_status AS ENUM ('complete', 'partiel', 'manque');

CREATE TYPE plan_status AS ENUM ('actif', 'termine', 'abandonne');

CREATE TYPE advice_status AS ENUM ('brouillon', 'publie', 'archive');

-- ----------------------------------------------------------------------------
-- Fonction utilitaire : maintien automatique de updated_at
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- BLOC B (créé en premier : référencé par les blocs A et C)
-- MOTEUR DE PLANIFICATION TEMPORELLE
-- ============================================================================

-- ----------------------------------------------------------------------------
-- sports : référentiel des sports supportés.
-- base_met : indice MET (Metabolic Equivalent of Task) par défaut du sport,
-- utilisé par le calculateur énergétique (kcal = MET × poids_kg × durée_h).
-- ----------------------------------------------------------------------------
CREATE TABLE sports (
    id          SMALLINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        TEXT          NOT NULL UNIQUE,          -- ex: 'running', 'trail'
    name        TEXT          NOT NULL,                 -- ex: 'Course à pied'
    description TEXT,
    base_met    NUMERIC(4,1)  NOT NULL CHECK (base_met > 0 AND base_met <= 30),
    is_active   BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- race_templates : modèles de plans d'entraînement.
-- Ex : « Préparer un Semi-Marathon en 12 semaines — Niveau Intermédiaire ».
-- ----------------------------------------------------------------------------
CREATE TABLE race_templates (
    id                 UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    sport_id           SMALLINT      NOT NULL REFERENCES sports(id) ON DELETE RESTRICT,
    name               TEXT          NOT NULL,
    description        TEXT,
    target_distance_km NUMERIC(6,2)  NOT NULL CHECK (target_distance_km > 0),
    duration_weeks     SMALLINT      NOT NULL CHECK (duration_weeks BETWEEN 1 AND 52),
    required_level     sport_level   NOT NULL DEFAULT 'debutant',
    is_published       BOOLEAN       NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ   NOT NULL DEFAULT now(),

    UNIQUE (sport_id, name)
);

CREATE TRIGGER trg_race_templates_updated
    BEFORE UPDATE ON race_templates
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_race_templates_sport   ON race_templates (sport_id);
CREATE INDEX idx_race_templates_browse  ON race_templates (is_published, required_level);

-- ----------------------------------------------------------------------------
-- template_weeks : structure hebdomadaire d'un plan (phase du cycle).
-- ----------------------------------------------------------------------------
CREATE TABLE template_weeks (
    id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    race_template_id      UUID        NOT NULL REFERENCES race_templates(id) ON DELETE CASCADE,
    week_number           SMALLINT    NOT NULL CHECK (week_number >= 1),
    phase                 plan_phase  NOT NULL,
    focus                 TEXT,                       -- objectif pédagogique de la semaine
    target_volume_minutes SMALLINT    CHECK (target_volume_minutes > 0),

    UNIQUE (race_template_id, week_number)
);

CREATE INDEX idx_template_weeks_template ON template_weeks (race_template_id);

-- ----------------------------------------------------------------------------
-- template_workouts : séances types rattachées à une semaine.
-- day_of_week : 1 = lundi … 7 = dimanche (ISO 8601).
-- target_rpe  : intensité cible sur l'échelle de Borg simplifiée (1–10).
-- met_override : permet d'affiner le MET pour cette séance précise
--                (ex: une séance VMA « coûte » plus qu'une endurance fondamentale) ;
--                NULL = utiliser sports.base_met.
-- ----------------------------------------------------------------------------
CREATE TABLE template_workouts (
    id               UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    template_week_id UUID          NOT NULL REFERENCES template_weeks(id) ON DELETE CASCADE,
    day_of_week      SMALLINT      NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    workout_type     workout_type  NOT NULL,
    title            TEXT          NOT NULL,
    description      TEXT          NOT NULL,          -- consigne détaillée de la séance
    planned_duration_min SMALLINT  CHECK (planned_duration_min > 0),
    target_rpe       SMALLINT      CHECK (target_rpe BETWEEN 1 AND 10),
    met_override     NUMERIC(4,1)  CHECK (met_override > 0 AND met_override <= 30),
    sort_order       SMALLINT      NOT NULL DEFAULT 1,  -- 2 séances possibles le même jour

    UNIQUE (template_week_id, day_of_week, sort_order)
);

CREATE INDEX idx_template_workouts_week ON template_workouts (template_week_id);

-- ============================================================================
-- BLOC A — RÉFÉRENTIEL DE CONNAISSANCES ET CONSEILS (CMS SPORTIF)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- advice_categories : Récupération, Prévention des blessures, Équipement,
-- Technique de course, Gestion de l'effort, Mental…
-- ----------------------------------------------------------------------------
CREATE TABLE advice_categories (
    id          SMALLINT    GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        TEXT        NOT NULL UNIQUE,            -- ex: 'recuperation'
    name        TEXT        NOT NULL,
    description TEXT,
    sort_order  SMALLINT    NOT NULL DEFAULT 100
);

-- ----------------------------------------------------------------------------
-- sports_advice : fiches/articles de conseils (contenu Markdown).
-- target_level NULL = conseil valable pour tous les niveaux.
-- search_vector : colonne générée pour la recherche plein-texte en français
-- (titre pondéré A, résumé B, corps C).
-- ----------------------------------------------------------------------------
CREATE TABLE sports_advice (
    id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id   SMALLINT      NOT NULL REFERENCES advice_categories(id) ON DELETE RESTRICT,
    slug          TEXT          NOT NULL UNIQUE,        -- ex: 'gerer-son-allure-semi'
    title         TEXT          NOT NULL,
    summary       TEXT,                                 -- chapô affiché dans les listes
    content_md    TEXT          NOT NULL,               -- corps de l'article en Markdown
    target_level  sport_level,                          -- NULL = tous niveaux
    status        advice_status NOT NULL DEFAULT 'brouillon',
    reading_time_min SMALLINT   CHECK (reading_time_min > 0),
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    published_at  TIMESTAMPTZ,

    search_vector tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('french', coalesce(title, '')),   'A') ||
        setweight(to_tsvector('french', coalesce(summary, '')), 'B') ||
        setweight(to_tsvector('french', coalesce(content_md, '')), 'C')
    ) STORED,

    CONSTRAINT chk_published_has_date
        CHECK (status <> 'publie' OR published_at IS NOT NULL)
);

CREATE TRIGGER trg_sports_advice_updated
    BEFORE UPDATE ON sports_advice
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_sports_advice_category ON sports_advice (category_id);
CREATE INDEX idx_sports_advice_browse   ON sports_advice (status, published_at DESC);
CREATE INDEX idx_sports_advice_fts      ON sports_advice USING GIN (search_vector);

-- ----------------------------------------------------------------------------
-- advice_sport_mapping : liaison N-N conseil ↔ sports.
-- Un conseil sans ligne ici est considéré « transverse » (tous sports).
-- ----------------------------------------------------------------------------
CREATE TABLE advice_sport_mapping (
    advice_id UUID     NOT NULL REFERENCES sports_advice(id) ON DELETE CASCADE,
    sport_id  SMALLINT NOT NULL REFERENCES sports(id)        ON DELETE CASCADE,
    PRIMARY KEY (advice_id, sport_id)
);

CREATE INDEX idx_advice_sport_by_sport ON advice_sport_mapping (sport_id);

-- ----------------------------------------------------------------------------
-- Mots-clés normalisés (plutôt qu'un champ texte libre) : permet l'autocomplétion,
-- les filtres exacts et les statistiques d'usage.
-- ----------------------------------------------------------------------------
CREATE TABLE advice_tags (
    id    INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    label TEXT    NOT NULL UNIQUE                    -- ex: 'courbatures', 'hydratation'
);

CREATE TABLE advice_tag_mapping (
    advice_id UUID    NOT NULL REFERENCES sports_advice(id) ON DELETE CASCADE,
    tag_id    INTEGER NOT NULL REFERENCES advice_tags(id)   ON DELETE CASCADE,
    PRIMARY KEY (advice_id, tag_id)
);

CREATE INDEX idx_advice_tag_by_tag ON advice_tag_mapping (tag_id);

-- ============================================================================
-- BLOC C — GESTION UTILISATEUR & EXÉCUTION RÉELLE
-- ============================================================================

-- ----------------------------------------------------------------------------
-- users : profil. Le poids courant sert au calcul calorique ; un historique
-- (user_body_metrics) pourra être ajouté plus tard sans casser ce schéma.
-- ----------------------------------------------------------------------------
CREATE TABLE users (
    id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    email         CITEXT       NOT NULL UNIQUE,
    password_hash TEXT         NOT NULL,
    display_name  TEXT,
    birth_date    DATE         CHECK (birth_date > DATE '1900-01-01'
                                      AND birth_date < now()::date),
    weight_kg     NUMERIC(5,2) CHECK (weight_kg BETWEEN 20 AND 300),
    level         sport_level  NOT NULL DEFAULT 'debutant',
    timezone      TEXT         NOT NULL DEFAULT 'Europe/Paris',
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_users_updated
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- user_active_plans : instanciation d'un template pour un utilisateur.
-- start_date est CALCULÉE par le rétro-planning à partir de race_date.
-- Un seul plan « actif » à la fois (index partiel unique).
-- ----------------------------------------------------------------------------
CREATE TABLE user_active_plans (
    id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID        NOT NULL REFERENCES users(id)          ON DELETE CASCADE,
    race_template_id UUID        NOT NULL REFERENCES race_templates(id) ON DELETE RESTRICT,
    race_date        DATE        NOT NULL,
    start_date       DATE        NOT NULL,
    status           plan_status NOT NULL DEFAULT 'actif',
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT chk_plan_dates CHECK (start_date <= race_date)
);

CREATE UNIQUE INDEX uq_one_active_plan_per_user
    ON user_active_plans (user_id) WHERE status = 'actif';

CREATE INDEX idx_user_plans_user ON user_active_plans (user_id, status);

-- ----------------------------------------------------------------------------
-- user_scheduled_workouts : le CALENDRIER PERSONNALISÉ, matérialisation du
-- rétro-planning (une ligne = une séance du template projetée sur une date réelle).
-- template_workout_id est conservé pour retrouver la consigne d'origine ;
-- les champs descriptifs sont copiés (snapshot) pour que le calendrier de
-- l'utilisateur survive à une édition ultérieure du template.
-- ----------------------------------------------------------------------------
CREATE TABLE user_scheduled_workouts (
    id                  UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
    user_plan_id        UUID             NOT NULL REFERENCES user_active_plans(id) ON DELETE CASCADE,
    template_workout_id UUID             REFERENCES template_workouts(id) ON DELETE SET NULL,
    scheduled_date      DATE             NOT NULL,
    week_number         SMALLINT         NOT NULL CHECK (week_number >= 1),
    phase               plan_phase       NOT NULL,
    workout_type        workout_type     NOT NULL,
    title               TEXT             NOT NULL,
    description         TEXT             NOT NULL,
    planned_duration_min SMALLINT        CHECK (planned_duration_min > 0),
    target_rpe          SMALLINT         CHECK (target_rpe BETWEEN 1 AND 10),
    status              scheduled_status NOT NULL DEFAULT 'planifie',

    UNIQUE (user_plan_id, scheduled_date, title)
);

CREATE INDEX idx_scheduled_by_plan_date ON user_scheduled_workouts (user_plan_id, scheduled_date);
CREATE INDEX idx_scheduled_by_status    ON user_scheduled_workouts (user_plan_id, status);

-- ----------------------------------------------------------------------------
-- user_workout_logs : HISTORIQUE des séances réalisées.
-- scheduled_workout_id nullable : une séance « libre » hors plan est loguable
-- (indispensable pour le futur bilan énergétique nutritionnel).
-- calories_burned : calculée par le backend (MET × poids × durée), stockée pour
-- figer la valeur même si le poids de l'utilisateur change ensuite.
-- ----------------------------------------------------------------------------
CREATE TABLE user_workout_logs (
    id                   UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID         NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
    sport_id             SMALLINT     NOT NULL REFERENCES sports(id) ON DELETE RESTRICT,
    scheduled_workout_id UUID         UNIQUE REFERENCES user_scheduled_workouts(id)
                                      ON DELETE SET NULL,
    performed_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
    actual_duration_min  SMALLINT     CHECK (actual_duration_min > 0),
    distance_km          NUMERIC(6,2) CHECK (distance_km >= 0),
    rpe                  SMALLINT     CHECK (rpe BETWEEN 1 AND 10),
    calories_burned      NUMERIC(7,1) CHECK (calories_burned >= 0),
    status               log_status   NOT NULL,
    comment              TEXT,
    external_ref         TEXT,        -- futur : id d'activité Strava/Garmin
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),

    -- Une séance manquée n'a ni durée, ni RPE, ni calories ;
    -- une séance réalisée (complète/partielle) exige durée + RPE.
    CONSTRAINT chk_log_coherence CHECK (
        (status = 'manque'
            AND actual_duration_min IS NULL
            AND rpe IS NULL
            AND calories_burned IS NULL)
        OR
        (status IN ('complete', 'partiel')
            AND actual_duration_min IS NOT NULL
            AND rpe IS NOT NULL)
    )
);

CREATE INDEX idx_logs_user_date ON user_workout_logs (user_id, performed_at DESC);
CREATE INDEX idx_logs_sport     ON user_workout_logs (sport_id);

-- ============================================================================
-- BLOC D — CONTRAT ÉNERGÉTIQUE (fenêtre ouverte vers la Nutrition)
-- ============================================================================

-- Agrégat quotidien des calories brûlées. La future brique Nutrition joindra
-- cette vue à ses tables d'apports (schéma `nutrition`) pour produire le bilan.
-- La conversion en « jour local » utilise le fuseau déclaré par l'utilisateur.
CREATE VIEW daily_burned_calories AS
SELECT
    l.user_id,
    (l.performed_at AT TIME ZONE u.timezone)::date AS day,
    SUM(l.calories_burned)                         AS total_calories,
    SUM(l.actual_duration_min)                     AS total_duration_min,
    COUNT(*) FILTER (WHERE l.status = 'complete')  AS completed_workouts
FROM user_workout_logs l
JOIN users u ON u.id = l.user_id
WHERE l.status IN ('complete', 'partiel')
GROUP BY l.user_id, (l.performed_at AT TIME ZONE u.timezone)::date;

-- Schéma réservé pour la brique Nutrition (aucune table au MVP).
CREATE SCHEMA IF NOT EXISTS nutrition;

COMMIT;

-- ============================================================================
-- DONNÉES DE RÉFÉRENCE (SEEDS D'AMORÇAGE)
-- ============================================================================

BEGIN;

INSERT INTO sports (code, name, description, base_met) VALUES
    ('running',  'Course à pied', 'Course sur route et piste', 9.8),
    ('trail',    'Trail',         'Course nature avec dénivelé', 10.5),
    ('cycling',  'Cyclisme',      'Vélo route', 7.5);

INSERT INTO advice_categories (code, name, sort_order) VALUES
    ('recuperation',        'Récupération',              10),
    ('prevention_blessures','Prévention des blessures',  20),
    ('equipement',          'Équipement',                30),
    ('technique_course',    'Technique de course',       40),
    ('gestion_effort',      'Gestion de l''effort',      50);

-- Exemple de template : Semi-Marathon 12 semaines, niveau intermédiaire.
WITH tpl AS (
    INSERT INTO race_templates
        (sport_id, name, description, target_distance_km, duration_weeks,
         required_level, is_published)
    SELECT id,
           'Préparer un Semi-Marathon en 12 semaines — Niveau Intermédiaire',
           '3 séances/semaine : VMA, endurance fondamentale, sortie longue. '
           'Cycle Foncier (S1-S5), Spécifique (S6-S10), Affûtage (S11-S12).',
           21.1, 12, 'intermediaire', TRUE
    FROM sports WHERE code = 'running'
    RETURNING id
),
weeks AS (
    INSERT INTO template_weeks (race_template_id, week_number, phase, focus)
    SELECT tpl.id,
           n,
           CASE
               WHEN n <= 5  THEN 'foncier'::plan_phase
               WHEN n <= 10 THEN 'specifique'::plan_phase
               ELSE              'affutage'::plan_phase
           END,
           CASE
               WHEN n <= 5  THEN 'Développer la base aérobie'
               WHEN n <= 10 THEN 'Travailler l''allure spécifique semi'
               ELSE              'Réduire le volume, garder l''intensité'
           END
    FROM tpl, generate_series(1, 12) AS n
    RETURNING id, week_number
)
INSERT INTO template_workouts
    (template_week_id, day_of_week, workout_type, title, description,
     planned_duration_min, target_rpe, met_override)
SELECT w.id, s.day_of_week, s.wtype, s.title, s.descr, s.dur, s.rpe, s.met
FROM weeks w
CROSS JOIN LATERAL (VALUES
    (2, 'vma'::workout_type, 'Séance VMA',
     '20 min échauffement, puis 10 × 400 m à 100 % VMA, récup 1 min trot. Retour au calme 10 min.',
     55, 8, 12.0),
    (4, 'endurance_fondamentale'::workout_type, 'Endurance fondamentale',
     'Footing en aisance respiratoire complète (70-75 % FCM). Rester capable de parler.',
     45, 4, 8.0),
    (7, 'sortie_longue'::workout_type, 'Sortie longue',
     'Sortie longue progressive ; augmenter la durée de 5 min chaque semaine du cycle foncier.',
     80, 5, 9.5)
) AS s(day_of_week, wtype, title, descr, dur, rpe, met);

COMMIT;
