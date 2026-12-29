-- Fixtures shared by the tests below. Not tests themselves (no test_ prefix).
-- Both leave the current role as owner; callers switch to the role under
-- test afterwards. Everything is rolled back with the test that called it.

CREATE FUNCTION roles_owner_table() RETURNS void AS $$
BEGIN
  SET ROLE owner;
  CREATE TABLE owner_created_table (id int, name text);
END
$$ LANGUAGE plpgsql;

CREATE FUNCTION roles_owner_sequence() RETURNS void AS $$
BEGIN
  SET ROLE owner;
  CREATE SEQUENCE owner_created_seq;
  -- currval() is only defined once nextval() has run in this session.
  PERFORM nextval('owner_created_seq');
END
$$ LANGUAGE plpgsql;


-- Shared body for the "cannot create tables" matrix below. Each role gets a
-- thin test_* wrapper so it is reported, and selectable with --match, on
-- its own.
CREATE FUNCTION roles_cannot_create_tables(r text) RETURNS SETOF TEXT AS $$
BEGIN

  -- SET ROLE takes no parameters, so build it; %I quotes an identifier.
  EXECUTE format('SET ROLE %I', r);

  RETURN NEXT is(current_user::text, r, format('running as %s', r));

  RETURN NEXT throws_ok(
    'CREATE TABLE should_not_exist (id int)',
    'permission denied for schema public',
    format('%s cannot create tables', r)
  );

  RETURN NEXT hasnt_table(
    'should_not_exist',
    format('%s role should not have been able to create a table', r)
  );

END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_roles_app_cannot_create_tables() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM roles_cannot_create_tables('application');
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_roles_migrator_cannot_create_tables() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM roles_cannot_create_tables('migrator');
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_roles_readonly_cannot_create_tables() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM roles_cannot_create_tables('readonly');
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_roles_write_cannot_create_tables() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM roles_cannot_create_tables('write');
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_roles_owner_can_create_tables() RETURNS SETOF TEXT AS $$
BEGIN

  SET ROLE owner;

  RETURN NEXT is(current_user::text, 'owner', 'running as owner');

  CREATE TABLE should_exist (id int);

  RETURN NEXT has_table(
    'should_exist',
    'owner should be able to create tables'
  );

  RETURN NEXT table_owner_is(
    'should_exist',
    'owner',
    'the should_exist should be owned by the owner role'
  );

END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_roles_readonly_cannot_write_to_tables() RETURNS SETOF TEXT AS $$
BEGIN

  PERFORM roles_owner_table();
  INSERT INTO owner_created_table VALUES (1, 'a');

  RETURN NEXT has_table('owner_created_table', 'the table under test should exist');

  SET ROLE readonly;

  RETURN NEXT is(current_user::text, 'readonly', 'running as readonly');

  RETURN NEXT is(
    (SELECT count(*) FROM owner_created_table),
    1::bigint,
    'readonly should be able to read the 1 record in owner_created_table'
  );

  RETURN NEXT throws_ok(
    'INSERT INTO owner_created_table (id, name) VALUES (2, ''b'')',
    'permission denied for table owner_created_table',
    'readonly should not be able to insert rows'
  );

  RETURN NEXT throws_ok(
    'DELETE FROM owner_created_table WHERE id = 1',
    'permission denied for table owner_created_table',
    'readonly should not be able to delete rows'
  );

  RETURN NEXT throws_ok(
    'UPDATE owner_created_table SET name = ''foo'' WHERE id = 3',
    'permission denied for table owner_created_table',
    'readonly should not be able to update rows'
  );

END
$$ LANGUAGE plpgsql;


-- Shared body for the "can read and write" matrix. These roles hold their
-- privileges through the default privileges declared for owner in init.sql:
-- write directly, application by membership in write. owner is deliberately
-- not a row here: it can write because it owns the table, which would pass
-- even if the default privileges were broken.
CREATE FUNCTION roles_can_write_tables(r text) RETURNS SETOF TEXT AS $$
BEGIN

  PERFORM roles_owner_table();

  RETURN NEXT has_table('owner_created_table', 'the table under test should exist');

  EXECUTE format('SET ROLE %I', r);

  RETURN NEXT is(current_user::text, r, format('running as %s', r));

  RETURN NEXT lives_ok(
    'INSERT INTO owner_created_table (id, name) VALUES (1, ''a''), (2, ''b''), (3, ''c'')',
    format('%s should be able to insert records', r)
  );

  RETURN NEXT is(
    (SELECT count(*) FROM owner_created_table),
    3::bigint,
    'There should be 3 records in the owner_created_table'
  );

  RETURN NEXT lives_ok(
    'DELETE FROM owner_created_table WHERE id = 2',
    format('%s should be able to delete records', r)
  );

  RETURN NEXT is(
    (SELECT count(*) FROM owner_created_table),
    2::bigint,
    'There should only be 2 records left after deleting one'
  );

  RETURN NEXT lives_ok(
    'UPDATE owner_created_table SET name = ''foo'' WHERE id = 3',
    format('%s should be able to update records', r)
  );

  RETURN NEXT is(
    (SELECT name FROM owner_created_table WHERE id = 3),
    'foo',
    'Entry 3 should now be "foo"'
  );

END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_roles_app_can_read_and_write_to_tables() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM roles_can_write_tables('application');
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_roles_write_can_read_and_write_to_tables() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM roles_can_write_tables('write');
END
$$ LANGUAGE plpgsql;


-- Shared body for the sequence privilege matrix. Every role may read the
-- current value; only roles with write privileges may advance or set it.
-- Expectations from docs/TODO.md: readonly can currval, cannot nextval;
-- write can nextval and setval.
CREATE FUNCTION roles_sequence_privileges(r text, can_write boolean) RETURNS SETOF TEXT AS $$
BEGIN

  PERFORM roles_owner_sequence();

  EXECUTE format('SET ROLE %I', r);

  RETURN NEXT is(current_user::text, r, format('running as %s', r));

  RETURN NEXT lives_ok(
    $sql$ SELECT currval('owner_created_seq') $sql$,
    format('%s should be able to read the current value', r)
  );

  IF can_write THEN

    RETURN NEXT lives_ok(
      $sql$ SELECT nextval('owner_created_seq') $sql$,
      format('%s should be able to advance the sequence', r)
    );

    RETURN NEXT lives_ok(
      $sql$ SELECT setval('owner_created_seq', 42) $sql$,
      format('%s should be able to set the sequence', r)
    );

    RETURN NEXT is(
      currval('owner_created_seq'),
      42::bigint,
      format('the value %s set is the current value', r)
    );

  ELSE

    RETURN NEXT throws_ok(
      $sql$ SELECT nextval('owner_created_seq') $sql$,
      'permission denied for sequence owner_created_seq',
      format('%s should not be able to advance the sequence', r)
    );

    RETURN NEXT throws_ok(
      $sql$ SELECT setval('owner_created_seq', 42) $sql$,
      'permission denied for sequence owner_created_seq',
      format('%s should not be able to set the sequence', r)
    );

  END IF;

END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_roles_readonly_sequence_privileges() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM roles_sequence_privileges('readonly', false);
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_roles_write_sequence_privileges() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM roles_sequence_privileges('write', true);
END
$$ LANGUAGE plpgsql;


CREATE FUNCTION test_roles_app_sequence_privileges() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM roles_sequence_privileges('application', true);
END
$$ LANGUAGE plpgsql;


-- What a login may SET ROLE to is decided by the session user, not the current
-- role. The harness logs in as the superuser, who may switch to anything, so
-- the tests below change the session user itself. Rolled back like SET ROLE.

CREATE FUNCTION test_roles_app_cannot_set_role_owner() RETURNS SETOF TEXT AS $$
BEGIN

  SET SESSION AUTHORIZATION application;

  RETURN NEXT is(session_user::text, 'application', 'the session belongs to application');

  RETURN NEXT throws_ok(
    'SET ROLE owner',
    'permission denied to set role "owner"',
    'application cannot switch to owner'
  );

  RETURN NEXT is(current_user::text, 'application', 'still running as application');

  -- Control: application can switch to a role it belongs to, so the refusal
  -- above is about owner and not about SET ROLE in general.
  RETURN NEXT lives_ok('SET ROLE write', 'application can switch to write');

END
$$ LANGUAGE plpgsql;


-- Migrations rely on the session being switched to owner. If it is not, a
-- migration must fail rather than leave a table owned by migrator, which the
-- default privileges would not cover.
CREATE FUNCTION test_roles_migrator_creates_tables_only_as_owner() RETURNS SETOF TEXT AS $$
BEGIN

  SET SESSION AUTHORIZATION migrator;
  SET ROLE owner;

  RETURN NEXT is(session_user::text, 'migrator', 'the session belongs to migrator');

  CREATE TABLE created_as_owner (id int);

  RETURN NEXT table_owner_is(
    'created_as_owner',
    'owner',
    'a table migrator creates after SET ROLE owner is owned by owner'
  );

  RESET ROLE;

  RETURN NEXT is(current_user::text, 'migrator', 'running as migrator after RESET ROLE');

  RETURN NEXT throws_ok(
    'CREATE TABLE created_as_migrator (id int)',
    'permission denied for schema public',
    'migrator cannot create a table after RESET ROLE'
  );

  RETURN NEXT hasnt_table(
    'created_as_migrator',
    'no table was left behind by migrator'
  );

END
$$ LANGUAGE plpgsql;
