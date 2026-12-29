-- Loaded by scripts/test-pgtap.sh before any test file, never run as a test
-- (files starting with "_" are skipped). Anything every test should share
-- goes here.

-- Runs before every test (pgTAP runtests() calls every setup_* function).
-- Every test therefore starts as readonly, whatever the harness connected
-- as, and switches roles explicitly when it needs more. The per-test
-- rollback undoes the switch afterward; tests/isolation.sql proves it.
CREATE FUNCTION setup_role() RETURNS SETOF TEXT AS $$
BEGIN
  SET ROLE readonly;
  RETURN;
END
$$ LANGUAGE plpgsql;
