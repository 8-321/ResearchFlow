PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS search_plans (
    plan_id              TEXT PRIMARY KEY,
    schema_version       TEXT NOT NULL DEFAULT '1.0',
    user_request_original TEXT NOT NULL,
    research_question    TEXT NOT NULL DEFAULT '',
    topic                TEXT NOT NULL DEFAULT '',
    object               TEXT NOT NULL DEFAULT '',
    dimensions_json      TEXT NOT NULL DEFAULT '[]',
    scope_json           TEXT NOT NULL,
    inclusion_json       TEXT NOT NULL DEFAULT '[]',
    exclusion_json       TEXT NOT NULL DEFAULT '[]',
    sort_json            TEXT NOT NULL DEFAULT '[]',
    notes                TEXT NOT NULL DEFAULT '',
    status               TEXT NOT NULL,
    plan_revision        INTEGER NOT NULL DEFAULT 1,
    confirmed_at         TEXT,
    confirmed_revision   INTEGER,
    parse_engine         TEXT,
    parse_rule_version   TEXT,
    created_at           TEXT NOT NULL,
    updated_at           TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS search_plan_terms (
    term_id        TEXT PRIMARY KEY,
    plan_id        TEXT NOT NULL REFERENCES search_plans(plan_id) ON DELETE CASCADE,
    concept_group  TEXT NOT NULL,
    term           TEXT NOT NULL,
    language       TEXT NOT NULL,
    origin         TEXT NOT NULL,
    evidence       TEXT NOT NULL DEFAULT '',
    enabled        INTEGER NOT NULL DEFAULT 1,
    sort_order     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_terms_plan ON search_plan_terms(plan_id);

CREATE TABLE IF NOT EXISTS search_plan_filters (
    filter_id        TEXT PRIMARY KEY,
    plan_id          TEXT NOT NULL REFERENCES search_plans(plan_id) ON DELETE CASCADE,
    field            TEXT NOT NULL,
    operator         TEXT NOT NULL,
    value_json       TEXT NOT NULL DEFAULT 'null',
    origin           TEXT NOT NULL,
    restrictive      INTEGER NOT NULL DEFAULT 1,
    enabled          INTEGER NOT NULL DEFAULT 0,
    confirmed_by_user INTEGER NOT NULL DEFAULT 0,
    label            TEXT NOT NULL DEFAULT '',
    rationale        TEXT NOT NULL DEFAULT '',
    sort_order       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_filters_plan ON search_plan_filters(plan_id);

CREATE TABLE IF NOT EXISTS search_plan_assumptions (
    assumption_id  TEXT PRIMARY KEY,
    plan_id        TEXT NOT NULL REFERENCES search_plans(plan_id) ON DELETE CASCADE,
    field          TEXT NOT NULL,
    default_label  TEXT NOT NULL,
    default_value  TEXT NOT NULL,
    rationale      TEXT NOT NULL,
    restrictive    INTEGER NOT NULL DEFAULT 0,
    user_choice    TEXT,
    sort_order     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_assumptions_plan ON search_plan_assumptions(plan_id);

CREATE TABLE IF NOT EXISTS search_plan_providers (
    provider_row_id TEXT PRIMARY KEY,
    plan_id         TEXT NOT NULL REFERENCES search_plans(plan_id) ON DELETE CASCADE,
    provider_name   TEXT NOT NULL,
    enabled         INTEGER NOT NULL DEFAULT 0,
    capability_note TEXT NOT NULL DEFAULT '',
    limitation_note TEXT NOT NULL DEFAULT '',
    execution_mode  TEXT NOT NULL DEFAULT 'disabled_in_phase1',
    sort_order      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_providers_plan ON search_plan_providers(plan_id);

CREATE TABLE IF NOT EXISTS audit_log (
    action_id   TEXT PRIMARY KEY,
    actor       TEXT NOT NULL DEFAULT 'local_user',
    action      TEXT NOT NULL,
    target      TEXT NOT NULL,
    before_json TEXT NOT NULL DEFAULT '{}',
    after_json  TEXT NOT NULL DEFAULT '{}',
    timestamp   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_log(target);

CREATE TABLE IF NOT EXISTS search_runs (
    run_id         TEXT PRIMARY KEY,
    plan_id        TEXT NOT NULL REFERENCES search_plans(plan_id),
    plan_revision  INTEGER NOT NULL,
    confirmed_at   TEXT NOT NULL,
    status         TEXT NOT NULL,
    execution_mode TEXT NOT NULL DEFAULT 'disabled_in_phase1',
    connector_calls INTEGER NOT NULL DEFAULT 0,
    note           TEXT NOT NULL DEFAULT '',
    created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
    job_id     TEXT PRIMARY KEY,
    run_id     TEXT,
    type       TEXT NOT NULL,
    input_json TEXT NOT NULL DEFAULT '{}',
    status     TEXT NOT NULL,
    error      TEXT,
    started_at TEXT,
    ended_at   TEXT
);
