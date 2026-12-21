-- migrate:up

SET LOCAL lock_timeout = 50;
SET LOCAL statement_timeout = 500;

-- allow case insensitive comparisons for emails
CREATE EXTENSION citext;

CREATE FUNCTION normalize_email()
RETURNS TRIGGER AS $$
BEGIN
  NEW.email = trim(lower(NEW.email));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION normalize_email IS 'Trim whitespace and lower case NEW.email';

CREATE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION set_updated_at IS 'Set NEW.updated_at to NOW()';

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuidv7(),
  auth_id TEXT NULL UNIQUE,
  email CITEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON COLUMN users.id IS 'UUID v7';
COMMENT ON COLUMN users.auth_id IS 'The user id from the authentication system. NULL = invited but not signed up/in.';
COMMENT ON COLUMN users.email IS 'Stored lower cased and trimmed; compared case-insensitively';

CREATE TRIGGER _a_email_to_lower
BEFORE INSERT OR UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION normalize_email();

CREATE TRIGGER _zz_set_timestamp
BEFORE UPDATE ON users
FOR EACH ROW
WHEN (OLD.* IS DISTINCT FROM NEW.*)
EXECUTE FUNCTION set_updated_at();

-- migrate:down

