-- No role except the bootstrap superuser carries a cluster-wide power.
-- SUPERUSER and BYPASSRLS would skip every grant and policy in the suite;
-- CREATEROLE and CREATEDB belong to provisioning, not to anything that
-- connects as part of the application. The bootstrap superuser is always
-- oid 10; predefined pg_* roles are PostgreSQL's own.
--
-- Catalog comparisons use is() over an aggregated array: pgTAP's set_eq
-- builds temp tables, which readonly may not create, and results_eq trips
-- over collation when comparing name columns with text literals.

CREATE FUNCTION test_role_attributes_none_dangerous() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN NEXT is_empty(
    $sql$
      SELECT rolname,
             rolsuper AS superuser, rolcreaterole AS createrole,
             rolcreatedb AS createdb, rolbypassrls AS bypassrls
        FROM pg_roles
       WHERE oid <> 10
         AND rolname NOT LIKE 'pg\_%'
         AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls)
       ORDER BY rolname
    $sql$,
    'no role but the bootstrap superuser has SUPERUSER, CREATEROLE, CREATEDB or BYPASSRLS'
  );
END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_role_attributes_only_two_login_roles() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN NEXT is(
    (SELECT array_agg(rolname ORDER BY rolname) FROM pg_roles WHERE rolcanlogin AND oid <> 10),
    ARRAY['application', 'migrator']::name[],
    'application and migrator are the only login roles besides the bootstrap superuser'
  );
END
$$ LANGUAGE plpgsql;
