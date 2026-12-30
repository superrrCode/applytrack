-- Users sign in with email + password (stored as a bcrypt hash, never plain text).
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Each résumé version a user sends out, so they can see which one gets replies.
CREATE TABLE resumes (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label      TEXT NOT NULL,
  url        TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, label)
);

-- The pipeline stages, in order. Stored as text with a CHECK so the list is easy to read.
CREATE TABLE applications (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company      TEXT NOT NULL,
  -- lowercased, trimmed company name, used to stop repeat applications to one company
  company_key  TEXT NOT NULL,
  role         TEXT NOT NULL,
  stage        TEXT NOT NULL DEFAULT 'applied'
               CHECK (stage IN ('wishlist','applied','assessment','interview','offer','rejected')),
  source       TEXT,
  link         TEXT,
  notes        TEXT NOT NULL DEFAULT '',
  resume_id    INTEGER REFERENCES resumes(id) ON DELETE SET NULL,
  applied_on   DATE,
  -- next deadline: an assessment, interview or form that must be done by this time
  deadline_at  TIMESTAMPTZ,
  position     INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX applications_user_stage ON applications (user_id, stage, position);
CREATE INDEX applications_user_company ON applications (user_id, company_key);
CREATE INDEX applications_user_deadline ON applications (user_id, deadline_at) WHERE deadline_at IS NOT NULL;

-- Every stage change is logged, which powers the funnel numbers on the dashboard.
CREATE TABLE stage_events (
  id             SERIAL PRIMARY KEY,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  from_stage     TEXT,
  to_stage       TEXT NOT NULL,
  changed_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
