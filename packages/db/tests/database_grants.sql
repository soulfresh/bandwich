-- Database- and schema-level grants from init.sql, and the leftovers ADR 0002
-- accepts on purpose. Catalog reads run as readonly; behaviour checks switch
-- to the role under test. Every test is rolled back by the runner.
--
-- Catalog comparisons use is() over an aggregated array: pgTAP's set_eq
-- builds temp tables, which readonly may not create. An ACL grantee of 0
-- is PUBLIC.

-- TEMPORARY is granted to write, not readonly.

CREATE FUNCTION test_database_grants_readonly_cannot_create_temp_tables() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN NEXT is(current_user::text, 'readonly', 'running as readonly');

  -- throws_like: the message is "permission denied to create temporary
  -- tables in database ..." in a fresh session but "permission denied for
  -- schema pg_temp_N" once the session's temp schema exists, as it does
  -- here after pgTAP's own bookkeeping. The prefix is the stable part.
  RETURN NEXT throws_like(
    'CREATE TEMP TABLE scratch (id int)',
    'permission denied%',
    'readonly cannot create temporary tables'
  );
END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_database_grants_write_can_create_temp_tables() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE write;
  RETURN NEXT is(current_user::text, 'write', 'running as write');

  RETURN NEXT lives_ok(
    'CREATE TEMP TABLE scratch (id int)',
    'write can create temporary tables'
  );
END
$$ LANGUAGE plpgsql;

-- migrator is a member of owner WITH INHERIT FALSE: it holds nothing of its
-- own until it runs SET ROLE owner. Reading a table owner created must fail.

CREATE FUNCTION test_database_grants_migrator_has_no_privileges_before_set_role() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE owner;
  CREATE TABLE owner_created_table (id int);

  SET ROLE migrator;
  RETURN NEXT is(current_user::text, 'migrator', 'running as migrator');

  RETURN NEXT throws_ok(
    'SELECT * FROM owner_created_table',
    'permission denied for table owner_created_table',
    'migrator cannot read a table owner created until it switches role'
  );

  SET ROLE owner;
  RETURN NEXT lives_ok(
    'SELECT * FROM owner_created_table',
    'after SET ROLE owner the same read succeeds'
  );
END
$$ LANGUAGE plpgsql;

-- PUBLIC has no privileges on the application database: init.sql revokes
-- them all and grants CONNECT to readonly and migrator by name.

CREATE FUNCTION test_database_grants_public_has_nothing_on_the_database() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN NEXT is_empty(
    $sql$
      SELECT a.privilege_type
        FROM pg_database d, aclexplode(d.datacl) a
       WHERE d.datname = current_database() AND a.grantee = 0
    $sql$,
    'PUBLIC holds no privilege on the application database'
  );

  RETURN NEXT is(
    (SELECT array_agg(pg_get_userbyid(a.grantee) ORDER BY pg_get_userbyid(a.grantee))
       FROM pg_database d, aclexplode(d.datacl) a
      WHERE d.datname = current_database() AND a.privilege_type = 'CONNECT'),
    (SELECT array_agg(r ORDER BY r)
       FROM unnest(ARRAY['readonly', 'migrator', pg_get_userbyid(10)]::name[]) r),
    'CONNECT is held by readonly, migrator and the bootstrap superuser only'
  );
END
$$ LANGUAGE plpgsql;

-- Accepted leftover (ADR 0002): PUBLIC keeps CONNECT on postgres and
-- template1. Tooling connects to postgres and Cloud SQL will not allow the
-- revoke. A NULL ACL means the built-in default, which includes CONNECT.

CREATE FUNCTION test_database_grants_public_keeps_connect_on_system_databases() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN NEXT is_empty(
    $sql$
      SELECT datname
        FROM pg_database d
       WHERE datname IN ('postgres', 'template1')
         AND NOT (
           d.datacl IS NULL
           OR EXISTS (SELECT 1 FROM aclexplode(d.datacl) a
                       WHERE a.grantee = 0 AND a.privilege_type = 'CONNECT')
         )
    $sql$,
    'PUBLIC still has CONNECT on postgres and template1, by decision'
  );
END
$$ LANGUAGE plpgsql;

-- Accepted leftover (ADR 0002): PUBLIC keeps USAGE on schema public. Only
-- owner, and the schema owner pg_database_owner, may CREATE in it.

CREATE FUNCTION test_database_grants_schema_public_acl() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN NEXT is(
    (SELECT array_agg(a.privilege_type ORDER BY a.privilege_type)
       FROM pg_namespace n, aclexplode(n.nspacl) a
      WHERE n.nspname = 'public' AND a.grantee = 0),
    ARRAY['USAGE']::text[],
    'PUBLIC has USAGE and nothing else on schema public, by decision'
  );

  RETURN NEXT is(
    (SELECT array_agg(pg_get_userbyid(a.grantee) ORDER BY pg_get_userbyid(a.grantee))
       FROM pg_namespace n, aclexplode(n.nspacl) a
      WHERE n.nspname = 'public' AND a.privilege_type = 'CREATE'),
    ARRAY['owner', 'pg_database_owner']::name[],
    'only owner and the schema owner can CREATE in schema public'
  );
END
$$ LANGUAGE plpgsql;

-- CREATE on the database is held by owner (ADR 0002 amendment): it permits
-- installing trusted extensions and creating schemas, nothing else. The
-- bootstrap superuser's own entry appears once the ACL is made explicit.

CREATE FUNCTION test_database_grants_create_on_database_is_owner_only() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN NEXT is(
    (SELECT array_agg(pg_get_userbyid(a.grantee) ORDER BY pg_get_userbyid(a.grantee))
       FROM pg_database d, aclexplode(d.datacl) a
      WHERE d.datname = current_database() AND a.privilege_type = 'CREATE'),
    (SELECT array_agg(r ORDER BY r)
       FROM unnest(ARRAY['owner', pg_get_userbyid(10)]::name[]) r),
    'CREATE on the database is held by owner and the bootstrap superuser only'
  );
END
$$ LANGUAGE plpgsql;

-- Shared body for the "cannot install extensions" matrix. hstore is a
-- trusted extension the migrations do not install, so the only thing
-- standing in the way is CREATE on the database. Each role gets a thin
-- test_* wrapper so it is reported, and selectable with --match, on its own.

CREATE FUNCTION database_grants_cannot_create_extension(r text) RETURNS SETOF TEXT AS $$
BEGIN
  EXECUTE format('SET ROLE %I', r);
  RETURN NEXT is(current_user::text, r, format('running as %s', r));

  RETURN NEXT throws_ok(
    'CREATE EXTENSION hstore',
    '42501',
    'permission denied to create extension "hstore"',
    format('%s cannot install a trusted extension', r)
  );
END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_database_grants_app_cannot_create_extension() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM database_grants_cannot_create_extension('application');
END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_database_grants_migrator_cannot_create_extension() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM database_grants_cannot_create_extension('migrator');
END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_database_grants_readonly_cannot_create_extension() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM database_grants_cannot_create_extension('readonly');
END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_database_grants_write_cannot_create_extension() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN QUERY SELECT * FROM database_grants_cannot_create_extension('write');
END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_database_grants_owner_can_create_trusted_extension() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE owner;
  RETURN NEXT is(current_user::text, 'owner', 'running as owner');

  RETURN NEXT lives_ok(
    'CREATE EXTENSION hstore',
    'owner can install a trusted extension'
  );

  RETURN NEXT ok(
    EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'hstore'),
    'the extension is installed'
  );
END
$$ LANGUAGE plpgsql;
