# Local development image: stock postgres:18 plus pgTAP and pg_prove for the
# database test suite. Cloud SQL does not get this image; it exists so role,
# grant, and schema tests can run inside a disposable container.
#
# The official image already configures the PGDG apt repository, so the
# packages below track the server major version (18) automatically.
FROM postgres:18

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    postgresql-18-pgtap \
    libtap-parser-sourcehandler-pgtap-perl \
  && rm -rf /var/lib/apt/lists/*
