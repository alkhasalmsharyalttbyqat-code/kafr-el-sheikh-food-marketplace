-- P1 · extensions. All are bundled with the Supabase Postgres image (zero cost).
create extension if not exists pg_trgm with schema extensions;
create extension if not exists postgis with schema extensions;
