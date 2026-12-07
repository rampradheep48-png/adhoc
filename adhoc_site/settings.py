import os
import importlib.util
from urllib.parse import urlparse, parse_qs
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# Load .env file if present (local development)
env_file = BASE_DIR / '.env'
if not env_file.exists() and (BASE_DIR.parent / '.env').exists():
    env_file = BASE_DIR.parent / '.env'
if env_file.exists():
    with open(env_file, 'r', encoding='utf-8') as ef:
        for line in ef:
            line = line.strip()
            if line and not line.startswith('#') and '=' in line:
                k, v = line.split('=', 1)
                os.environ.setdefault(k.strip(), v.strip())

IS_VERCEL = bool(os.environ.get('VERCEL') or os.environ.get('VERCEL_ENV'))
IS_RENDER = bool(os.environ.get('RENDER'))
IS_HOSTED = IS_VERCEL or IS_RENDER

SECRET_KEY = os.environ.get('SECRET_KEY', 'django-insecure-adhoc-software-dev-key')

DEBUG = os.environ.get('DEBUG', 'False' if IS_HOSTED else 'True').lower() in ('1', 'true', 'yes')

ALLOWED_HOSTS = ['*', '.vercel.app', '.onrender.com', '127.0.0.1', 'localhost']
if os.environ.get('RENDER_EXTERNAL_HOSTNAME'):
    ALLOWED_HOSTS.append(os.environ['RENDER_EXTERNAL_HOSTNAME'].strip())
if os.environ.get('ALLOWED_HOSTS'):
    ALLOWED_HOSTS.extend([h.strip() for h in os.environ['ALLOWED_HOSTS'].split(',') if h.strip()])

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'corsheaders',
    'adhoc',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

if importlib.util.find_spec('whitenoise') is not None:
    MIDDLEWARE.insert(2, 'whitenoise.middleware.WhiteNoiseMiddleware')

# CORS Settings for Frontend API Integration
CORS_ALLOW_ALL_ORIGINS = True
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_HEADERS = [
    'accept',
    'accept-encoding',
    'authorization',
    'content-type',
    'dnt',
    'origin',
    'user-agent',
    'x-csrftoken',
    'x-requested-with',
]

CSRF_TRUSTED_ORIGINS = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:8000',
    'http://127.0.0.1:8000',
    'http://localhost:5000',
    'http://127.0.0.1:5000',
    'https://*.vercel.app',
    'https://*.onrender.com',
    'https://adhoc-rampradheep48-7637.vercel.app',
    'https://adhoc-backend-teg2.onrender.com',
]
if os.environ.get('VERCEL_URL'):
    CSRF_TRUSTED_ORIGINS.append(f"https://{os.environ['VERCEL_URL']}")
if os.environ.get('RENDER_EXTERNAL_HOSTNAME'):
    CSRF_TRUSTED_ORIGINS.append(f"https://{os.environ['RENDER_EXTERNAL_HOSTNAME']}")
if os.environ.get('CSRF_TRUSTED_ORIGINS'):
    CSRF_TRUSTED_ORIGINS.extend([u.strip() for u in os.environ['CSRF_TRUSTED_ORIGINS'].split(',') if u.strip()])

if IS_HOSTED:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True

ROOT_URLCONF = 'adhoc_site.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'adhoc_site.wsgi.application'

# -----------------------------------------------------------------------------
# DATABASE CONFIGURATION (Supports MySQL, PostgreSQL, SQLite)
# -----------------------------------------------------------------------------
try:
    import pymysql
    pymysql.install_as_MySQLdb()
except ImportError:
    pass

# Load Neon or pooled DB URL first on serverless (Vercel), otherwise DATABASE_URL / POSTGRES_URL
CLOUD_DATABASE_URL = (
    os.environ.get('NEON_DATABASE_URL')
    or os.environ.get('NEON_POSTGRES_URL')
    or (os.environ.get('DATABASE_URL_POOLED') if IS_VERCEL else '')
    or os.environ.get('DATABASE_URL')
    or os.environ.get('DATABASE_URL_POOLED')
    or os.environ.get('POSTGRES_URL')
    or os.environ.get('POSTGRES_PRISMA_URL')
    or ''
).strip()

if IS_RENDER and not CLOUD_DATABASE_URL:
    raise RuntimeError('DATABASE_URL must be configured for Render deployments.')


def parse_database_url(url: str) -> dict:
    parsed = urlparse(url)
    qs = parse_qs(parsed.query)
    cfg = {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': (parsed.path or '/postgres').lstrip('/'),
        'USER': parsed.username or '',
        'PASSWORD': parsed.password or '',
        'HOST': parsed.hostname or 'localhost',
        'PORT': str(parsed.port or 5432),
        'CONN_MAX_AGE': 0 if IS_VERCEL else 60,
        'DISABLE_SERVER_SIDE_CURSORS': IS_VERCEL or ('pooled' in (parsed.hostname or '')) or ('pooler' in (parsed.hostname or '')),
        'OPTIONS': {},
    }
    if 'sslmode' in qs:
        cfg['OPTIONS']['sslmode'] = qs['sslmode'][0]
    elif cfg['HOST'] not in ('localhost', '127.0.0.1'):
        cfg['OPTIONS']['sslmode'] = 'require'
    return cfg


def check_mysql(host, port, dbname, user, password, timeout=1.5):
    """Check if MySQL server is reachable and ensure target database exists."""
    try:
        import pymysql
        conn = pymysql.connect(
            host=host,
            port=int(port),
            user=user,
            password=password,
            connect_timeout=int(timeout),
        )
        with conn.cursor() as cur:
            cur.execute(f"CREATE DATABASE IF NOT EXISTS `{dbname}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;")
        conn.close()
        return True
    except Exception:
        return False


def check_postgres(host, port, dbname, user, password, timeout=1.0):
    """Check if PostgreSQL server AND target database are accessible."""
    try:
        import psycopg2
        conn = psycopg2.connect(
            dbname=dbname,
            user=user,
            password=password,
            host=host,
            port=port,
            connect_timeout=int(timeout),
        )
        conn.close()
        return True
    except Exception:
        try:
            import psycopg2
            from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
            conn = psycopg2.connect(
                dbname='postgres',
                user=user,
                password=password,
                host=host,
                port=port,
                connect_timeout=int(timeout),
            )
            conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
            cur = conn.cursor()
            cur.execute(f"SELECT 1 FROM pg_catalog.pg_database WHERE datname = '{dbname}'")
            exists = cur.fetchone()
            if not exists:
                cur.execute(f'CREATE DATABASE "{dbname}"')
                print(f"[Database] Successfully created PostgreSQL database: '{dbname}'")
            cur.close()
            conn.close()
            return True
        except Exception:
            return False


# Database credentials (can be overridden via Environment Variables or .env)
DB_ENGINE = os.environ.get('DB_ENGINE', 'mysql').lower()
DB_NAME = os.environ.get('DB_NAME', 'adhoc_db')
DB_USER = os.environ.get('DB_USER', 'root')
DB_PASSWORD = os.environ.get('DB_PASSWORD', '')
DB_HOST = os.environ.get('DB_HOST', 'localhost')
DB_PORT = os.environ.get('DB_PORT', '3306' if DB_ENGINE in ('mysql', 'mariadb') else '5432')

if CLOUD_DATABASE_URL:
    DATABASES = {'default': parse_database_url(CLOUD_DATABASE_URL)}
else:
    mysql_is_live = False
    if not IS_HOSTED and DB_ENGINE in ('mysql', 'mariadb') and DB_PASSWORD:
        mysql_is_live = check_mysql(DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD)

    postgres_is_live = False
    if not IS_HOSTED and not mysql_is_live:
        pg_host = DB_HOST if DB_ENGINE in ('postgres', 'postgresql') else 'localhost'
        pg_port = DB_PORT if DB_ENGINE in ('postgres', 'postgresql') else '5432'
        pg_name = DB_NAME if DB_ENGINE in ('postgres', 'postgresql') else 'adhoc_db'
        pg_user = DB_USER if DB_ENGINE in ('postgres', 'postgresql') else 'postgres'
        pg_pass = DB_PASSWORD if (DB_ENGINE in ('postgres', 'postgresql') and DB_PASSWORD) else 'postgres'
        postgres_is_live = check_postgres(pg_host, pg_port, pg_name, pg_user, pg_pass)

    if mysql_is_live:
        print(f"[Database] Connected to MySQL: {DB_USER}@{DB_HOST}:{DB_PORT}/{DB_NAME}")
        DATABASES = {
            'default': {
                'ENGINE': 'django.db.backends.mysql',
                'NAME': DB_NAME,
                'USER': DB_USER,
                'PASSWORD': DB_PASSWORD,
                'HOST': DB_HOST,
                'PORT': DB_PORT,
                'OPTIONS': {
                    'charset': 'utf8mb4',
                    'init_command': "SET sql_mode='STRICT_TRANS_TABLES'",
                },
            }
        }
    elif postgres_is_live:
        print(f"[Database] Connected to PostgreSQL: {pg_user}@{pg_host}:{pg_port}/{pg_name}")
        DATABASES = {
            'default': {
                'ENGINE': 'django.db.backends.postgresql',
                'NAME': pg_name,
                'USER': pg_user,
                'PASSWORD': pg_pass,
                'HOST': pg_host,
                'PORT': pg_port,
                'CONN_MAX_AGE': 60,
            }
        }
    else:
        sqlite_path = Path('/tmp/db.sqlite3') if IS_HOSTED else (BASE_DIR / 'db.sqlite3')
        if not IS_HOSTED:
            print(f"[Database Notice] Falling back to SQLite ({sqlite_path}) so the application stays operational.")
        DATABASES = {
            'default': {
                'ENGINE': 'django.db.backends.sqlite3',
                'NAME': sqlite_path,
            }
        }

AUTH_PASSWORD_VALIDATORS = []

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
MEDIA_URL = '/media/'
MEDIA_ROOT = Path('/tmp/media') if IS_HOSTED else (BASE_DIR / 'media')
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

LOGIN_URL = '/login/'
LOGIN_REDIRECT_URL = '/employees/'
LOGOUT_REDIRECT_URL = '/login/'
