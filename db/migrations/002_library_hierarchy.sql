-- Central academic library hierarchy: level -> term -> subject.
CREATE TABLE IF NOT EXISTS study_levels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_study_levels_name_lower
  ON study_levels (LOWER(name));

CREATE TABLE IF NOT EXISTS academic_terms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  level_id UUID NOT NULL REFERENCES study_levels(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT academic_terms_level_name_unique UNIQUE (level_id, name)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_academic_terms_level_name_lower
  ON academic_terms (level_id, LOWER(name));

ALTER TABLE subjects
  ADD COLUMN IF NOT EXISTS term_id UUID REFERENCES academic_terms(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_subjects_term ON subjects (term_id);
CREATE INDEX IF NOT EXISTS idx_academic_terms_level ON academic_terms (level_id, sort_order, name);
