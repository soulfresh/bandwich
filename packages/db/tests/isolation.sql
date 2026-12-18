-- Harness contract: proves that the pgTAP xUnit runner isolates tests from
-- each other, so every other file can rely on it.
--
-- Every test starts as `readonly` (setup_role in _prelude.sql), switches
-- roles explicitly when it needs more, and never has to clean up: runtests()
-- runs each setup/test/teardown trio in a subtransaction and rolls it back,
-- which reverts SET ROLE and any objects the test created.
--
-- The two tests below are deliberately ordered (runtests sorts by name).
-- The first leaks on purpose; the second proves the leak did not survive.
-- Dropping setup_role from the prelude turns the second test red.

CREATE FUNCTION test_isolation_01_leaks_role_and_state_on_purpose() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN NEXT is(current_user::text, 'readonly',
    'a test starts as readonly, not as the login role');
  RETURN NEXT isnt(session_user::text, 'readonly',
    'the login role is something else, so SET ROLE did the work');

  SET ROLE owner;
  CREATE TEMP TABLE leak_marker (id int);

  RETURN NEXT is(current_user::text, 'owner',
    'a test may switch role and leave it switched');
  RETURN NEXT isnt(to_regclass('pg_temp.leak_marker'), NULL,
    'a test may create objects and leave them behind');
END
$$ LANGUAGE plpgsql;

CREATE FUNCTION test_isolation_02_starts_clean_after_a_leaky_test() RETURNS SETOF TEXT AS $$
BEGIN
  RETURN NEXT is(current_user::text, 'readonly',
    'the role switch from the previous test was rolled back');
  RETURN NEXT is(to_regclass('pg_temp.leak_marker'), NULL,
    'the object from the previous test was rolled back');
END
$$ LANGUAGE plpgsql;
