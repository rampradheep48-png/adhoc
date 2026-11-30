-- PostgreSQL Database Setup Script for Adhoc Employee Master
-- Run this in psql or pgAdmin:

CREATE DATABASE adhoc_db;

-- Optional: Create dedicated user
-- CREATE USER postgres WITH PASSWORD 'postgres';
-- GRANT ALL PRIVILEGES ON DATABASE adhoc_db TO postgres;

-- To connect Django to this PostgreSQL database:
-- Set environment variables:
--   $env:DB_ENGINE="postgresql"
--   $env:DB_NAME="adhoc_db"
--   $env:DB_USER="postgres"
--   $env:DB_PASSWORD="your_password"
--   $env:DB_HOST="localhost"
--   $env:DB_PORT="5432"
-- Then run:
--   python manage.py migrate
