-- Every relation a migration creates in public must be owned by owner
-- (ADR 0002): ALTER TABLE needs ownership, default privileges fire only
-- for owner's objects, and owner is the single RLS-bypass identity.
--
-- The test database is fresh, so until migrations are loaded into the
-- harness the only relations in public belong to pgTAP's own bookkeeping,
-- which the queries exclude. Those are owned by the harness login, not
-- owner, which is correct: they are not application objects.

CREATE FUNCTION ownership_not_owned_by_owner(kinds char[]) RETURNS text AS $$
  SELECT format($sql$
    SELECT c.relname, pg_get_userbyid(c.relowner) AS owned_by
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relkind = ANY (%L::char[])
       AND pg_get_userbyid(c.relowner) <> 'owner'
       AND c.relname NOT LIKE '\_\_t%%'
     ORDER BY c.relname
  $sql$, kinds);
$$ LANGUAGE sql;

CREATE FUNCTION test_ownership_tables_owned_by_owner() RETURNS SETOF TEXT AS $$
BEGIN
  -- Positive control: the sweep must see a table created the right way.
  SET ROLE owner;
  CREATE TABLE ownership_probe (id int);
  SET ROLE readonly;

  RETURN NEXT is_empty(
    ownership_not_owned_by_owner(ARRAY['r', 'p']),
    'every table and partitioned table in public is owned by owner'
  );
END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_ownership_sequences_owned_by_owner() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE owner;
  CREATE SEQUENCE ownership_probe_seq;
  SET ROLE readonly;

  RETURN NEXT is_empty(
    ownership_not_owned_by_owner(ARRAY['S']),
    'every sequence in public is owned by owner'
  );
END
$$ LANGUAGE plpgsql;
