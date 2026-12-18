-- Role groups
CREATE ROLE readonly WITH NOLOGIN;
CREATE ROLE write WITH NOLOGIN; -- read & write
CREATE ROLE owner WITH NOLOGIN; -- structure changes

-- Role inheritance
GRANT readonly TO write;
GRANT write TO owner;

-- Users
-- TODO Figure out how to inject these passwords?
CREATE USER application WITH PASSWORD :'application_password'; -- API connecting to DB
CREATE USER migrator WITH PASSWORD :'migrator_password'; -- Migrations runner (dbmate)

-- Assign users to groups
GRANT write TO application;
GRANT owner TO migrator WITH INHERIT FALSE, SET TRUE;

-- TODO use the public schema or our own?
-- TODO Where do user roles belong?
-- CREATE USER marcwren WITH PASSWORD 'changeme';
-- GRANT owner TO marcwren;

-- Remove default privs 
REVOKE ALL ON DATABASE :"postgres_db" FROM PUBLIC;

-- Grant our specific privs.
GRANT CONNECT ON DATABASE :"postgres_db" TO readonly;
-- Witers should be able to create temporary tables.
GRANT TEMPORARY ON DATABASE :"postgres_db" TO write;
-- Ensure migrator always has connect because it needs to connect directly and
-- we've removed inheritance from the owner role.
GRANT CONNECT ON DATABASE :"postgres_db" TO migrator;

-- Grants for all roles
GRANT USAGE ON SCHEMA public TO readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO readonly;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO readonly;

-- owner only grants
GRANT CREATE ON SCHEMA public TO owner;
GRANT ALL ON ALL TABLES IN SCHEMA public TO owner;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO owner;

-- Grants to future objects for all roles
ALTER DEFAULT PRIVILEGES FOR ROLE owner IN SCHEMA public
  GRANT SELECT ON TABLES TO readonly;
ALTER DEFAULT PRIVILEGES FOR ROLE owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO readonly;

-- Grants to future objects for writers
ALTER DEFAULT PRIVILEGES FOR ROLE owner IN SCHEMA public
  GRANT UPDATE ON SEQUENCES TO write;
ALTER DEFAULT PRIVILEGES FOR ROLE owner IN SCHEMA public
  GRANT INSERT, UPDATE, DELETE ON TABLES TO write;
