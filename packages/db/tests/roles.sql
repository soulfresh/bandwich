BEGIN;

CREATE FUNCTION setup_role() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE readonly;
  RETURN;
END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_app_cannot_create_tables() RETURNS SETOF TEXT AS $$
BEGIN

  SET ROLE application;

  RETURN NEXT is(current_user::text, 'application', 'running as application');

  RETURN NEXT throws_ok(
    'CREATE TABLE should_not_exist (id int)',
    'permission denied for schema public',
    'application cannot create tables'
  );

  RETURN NEXT hasnt_table('should_not_exist', 'application role should not have been able to create a table');

END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_migrator_cannot_create_tables() RETURNS SETOF TEXT AS $$
BEGIN

  SET ROLE migrator;

  RETURN NEXT is(current_user::text, 'migrator', 'running as migrator');

  RETURN NEXT throws_ok(
    'CREATE TABLE should_not_exist (id int)',
    'permission denied for schema public',
    'migrator cannot create tables'
  );

END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_owner_can_create_tables() RETURNS SETOF TEXT AS $$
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

SELECT * FROM runtests();

ROLLBACK;
