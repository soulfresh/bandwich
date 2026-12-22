-- Behaviour of the users table that its DDL alone does not make obvious:
-- what the triggers do to a row, what "unique" means on a citext column,
-- how NULL auth_id interacts with UNIQUE, and that ids come out time-ordered.
-- Column shapes (NOT NULL, defaults) are not re-asserted here; the committed
-- schema.sql and its drift check cover them.
--
-- Data tests run as write, the privilege level the API has, so the default
-- privileges on a real migrated table are exercised at the same time. The
-- two function tests create a scratch table and therefore start as owner.
--
-- now() is frozen for the whole transaction, and runtests() runs each test
-- in one, so an insert followed by an update inside a test sees the same
-- now() twice. Tests that need to see updated_at move seed the row with an
-- explicit old timestamp first (users_seed_old_row).

-- The migration installs citext itself (ADR 0002 amendment), so its
-- presence proves the migration's CREATE EXTENSION ran as owner.
CREATE FUNCTION test_users_citext_extension_is_installed() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN NEXT ok(
    EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'citext'),
    'citext is installed by the migrations'
  );
END
$$ LANGUAGE plpgsql;


-- Fixture: a users row whose timestamps are an hour in the past, so a
-- trigger setting updated_at = now() produces a visible change.
CREATE FUNCTION users_seed_old_row(email_in text) RETURNS uuid AS $$
  INSERT INTO users (first_name, email, created_at, updated_at)
  VALUES ('foo', email_in, now() - interval '1 hour', now() - interval '1 hour')
  RETURNING id;
$$ LANGUAGE sql;


-- Trigger functions in isolation -------------------------------------------
-- A RETURNS trigger function cannot be called directly, so each is attached
-- to a scratch table. This also proves the functions work on any table with
-- the column they expect, not just users.

CREATE FUNCTION test_users_normalize_email_should_trim_and_lower() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE owner;
  CREATE TABLE scratch_emails (email citext);
  CREATE TRIGGER normalize BEFORE INSERT OR UPDATE ON scratch_emails
    FOR EACH ROW EXECUTE FUNCTION normalize_email();

  SET ROLE write;
  INSERT INTO scratch_emails (email) VALUES ('  Someone@Example.COM ');

  RETURN NEXT is(
    (SELECT email::text FROM scratch_emails),
    'someone@example.com',
    'normalize_email() trims and lowercases NEW.email on any table'
  );
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_users_set_updated_at_should_be_set_to_now() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE owner;
  CREATE TABLE scratch_stamped (id int, updated_at timestamptz);
  CREATE TRIGGER stamp BEFORE UPDATE ON scratch_stamped
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

  SET ROLE write;
  INSERT INTO scratch_stamped VALUES (1, now() - interval '1 hour');
  UPDATE scratch_stamped SET id = 2;

  RETURN NEXT is(
    (SELECT updated_at FROM scratch_stamped),
    now(),
    'set_updated_at() sets NEW.updated_at to now() on any table'
  );
END
$$ LANGUAGE plpgsql;


-- Ids ----------------------------------------------------------------------

CREATE FUNCTION test_users_id_is_time_ordered() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE write;

  -- uuidv7() carries a millisecond timestamp plus sub-millisecond ordering
  -- bits, so three inserts in one transaction still sort in insertion order.
  INSERT INTO users (first_name, email) VALUES ('first', 'first@example.com');
  INSERT INTO users (first_name, email) VALUES ('second', 'second@example.com');
  INSERT INTO users (first_name, email) VALUES ('third', 'third@example.com');

  RETURN NEXT results_eq(
    $sql$ SELECT email::text FROM users ORDER BY id $sql$,
    $sql$ VALUES ('first@example.com'), ('second@example.com'), ('third@example.com') $sql$,
    'ordering by id matches insertion order'
  );
END
$$ LANGUAGE plpgsql;


-- auth_id ------------------------------------------------------------------

CREATE FUNCTION test_users_auth_id_is_unique() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE write;

  INSERT INTO users (first_name, email, auth_id) VALUES ('one', 'one@example.com', 'firebase-uid-1');

  RETURN NEXT throws_ok(
    $sql$ INSERT INTO users (first_name, email, auth_id) VALUES ('two', 'two@example.com', 'firebase-uid-1') $sql$,
    '23505',
    NULL,
    'a second row with the same auth_id violates the unique constraint'
  );
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_users_can_contain_many_invited_users() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE write;

  -- NULL auth_id means invited but not yet signed in. UNIQUE must treat
  -- NULLs as distinct (the default) or the second invite fails.
  RETURN NEXT lives_ok(
    $sql$
      INSERT INTO users (first_name, email, auth_id)
      VALUES ('one', 'one@example.com', NULL), ('two', 'two@example.com', NULL), ('three', 'three@example.com', NULL)
    $sql$,
    'several users with a NULL auth_id can exist at once'
  );

  RETURN NEXT is(
    (SELECT count(*) FROM users WHERE auth_id IS NULL),
    3::bigint,
    'all three invited rows were stored'
  );
END
$$ LANGUAGE plpgsql;


-- Email normalisation ------------------------------------------------------

CREATE FUNCTION test_users_email_should_be_normalized_on_insert() RETURNS SETOF TEXT AS $$
DECLARE
  uid uuid;
BEGIN
  SET ROLE write;

  INSERT INTO users (first_name, email) VALUES ('Marc', '  Marc@Example.COM ') RETURNING id INTO uid;

  RETURN NEXT is(
    (SELECT email::text FROM users WHERE id = uid),
    'marc@example.com',
    'email is stored trimmed and lowercased on insert'
  );
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_users_email_should_be_normalized_on_update() RETURNS SETOF TEXT AS $$
DECLARE
  uid uuid;
BEGIN
  SET ROLE write;

  INSERT INTO users (first_name, email) VALUES ('marc', 'marc@example.com') RETURNING id INTO uid;
  UPDATE users SET email = ' New.Address@Example.COM ' WHERE id = uid;

  RETURN NEXT is(
    (SELECT email::text FROM users WHERE id = uid),
    'new.address@example.com',
    'email is stored trimmed and lowercased on update'
  );
END
$$ LANGUAGE plpgsql;


-- Email uniqueness ---------------------------------------------------------

CREATE FUNCTION test_users_email_uniqueness_is_case_insensitive() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE write;

  INSERT INTO users (first_name, email) VALUES ('marc', 'marc@example.com');

  RETURN NEXT throws_ok(
    $sql$ INSERT INTO users (first_name, email) VALUES ('Marc', 'Marc@Example.com') $sql$,
    '23505',
    NULL,
    'an email differing only by case violates the unique constraint'
  );
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_users_email_uniqueness_survives_normalization() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE write;

  INSERT INTO users (first_name, email) VALUES ('marc', 'marc@example.com');

  -- Proves the normalising trigger runs before the constraint is checked:
  -- citext alone would treat the trailing space as a different value.
  RETURN NEXT throws_ok(
    $sql$ INSERT INTO users (first_name, email) VALUES ('marc', 'marc@example.com ') $sql$,
    '23505',
    NULL,
    'an email differing only by surrounding whitespace violates the unique constraint'
  );
END
$$ LANGUAGE plpgsql;


-- Timestamps ---------------------------------------------------------------

CREATE FUNCTION test_users_created_at_equals_updated_at_on_creation() RETURNS SETOF TEXT AS $$
DECLARE
  uid uuid;
BEGIN
  SET ROLE write;

  INSERT INTO users (first_name, email) VALUES ('marc', 'marc@example.com') RETURNING id INTO uid;

  RETURN NEXT is(
    (SELECT created_at FROM users WHERE id = uid),
    (SELECT updated_at FROM users WHERE id = uid),
    'a fresh row has created_at equal to updated_at'
  );
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_users_updated_at_should_be_updated_on_any_change() RETURNS SETOF TEXT AS $$
DECLARE
  uid uuid;
BEGIN
  SET ROLE write;

  uid := users_seed_old_row('marc@example.com');
  UPDATE users SET first_name = 'Marc' WHERE id = uid;

  RETURN NEXT is(
    (SELECT updated_at FROM users WHERE id = uid),
    now(),
    'changing a value sets updated_at to now()'
  );

  RETURN NEXT is(
    (SELECT created_at FROM users WHERE id = uid),
    now() - interval '1 hour',
    'created_at is left alone'
  );
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_users_updated_at_should_not_change_if_no_values_changed() RETURNS SETOF TEXT AS $$
DECLARE
  uid uuid;
BEGIN
  SET ROLE write;

  uid := users_seed_old_row('marc@example.com');
  UPDATE users SET first_name = first_name, email = email WHERE id = uid;

  RETURN NEXT is(
    (SELECT updated_at FROM users WHERE id = uid),
    now() - interval '1 hour',
    'an update that changes nothing leaves updated_at alone'
  );
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_users_updated_at_unchanged_if_email_change_is_whitespace() RETURNS SETOF TEXT AS $$
DECLARE
  uid uuid;
BEGIN
  SET ROLE write;

  uid := users_seed_old_row('marc@example.com');

  -- Proves trigger order: _a_ normalises before _zz_ compares OLD to NEW.
  -- If the timestamp trigger ran first it would see a different email,
  -- bump updated_at, and the row would then be normalised back to what it
  -- already was.
  UPDATE users SET email = '  marc@example.com  ' WHERE id = uid;

  RETURN NEXT is(
    (SELECT updated_at FROM users WHERE id = uid),
    now() - interval '1 hour',
    'an email update that normalises to the stored value leaves updated_at alone'
  );
END
$$ LANGUAGE plpgsql;
