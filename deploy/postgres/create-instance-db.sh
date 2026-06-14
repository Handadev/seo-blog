#!/usr/bin/env bash
# ============================================================================
# 공유 PostgreSQL 컨테이너 안에 "추가 브랜드 사이트"용 database + role 생성 (M9.3 공유 pg 모델)
#
# 공유 pg 모델에서는 Postgres 컨테이너 1개 안에 사이트마다 database 하나씩만 둔다.
# 메인 사이트 database 는 compose 의 POSTGRES_DB 가 자동 생성하지만,
# 추가 브랜드는 pg 가 이미 초기화된 뒤에 붙으므로 이 스크립트로 직접 만든다.
#
# 사용법:
#   PG_CONTAINER=wowinfo-pg ADMIN_USER=wowinfo \
#     deploy/postgres/create-instance-db.sh <db_name> <db_user> <db_password>
#
#   예) deploy/postgres/create-instance-db.sh brand2 brand2 'xxxxx-strong-random'
#
# - ADMIN_USER 는 최초 POSTGRES_USER(슈퍼유저). role/database 생성 권한이 있다.
# - 멱등: role·database 가 이미 있으면 건너뛴다(중복 실행 안전).
# - 생성 후 backend .env 의 POSTGRES_USER/POSTGRES_PASSWORD/POSTGRES_DB 를 이 값으로 맞추면,
#   해당 사이트 backend 가 부팅 시 Flyway 로 자기 database 에 스키마(V1)+시드(V2)를 깐다.
# ============================================================================
set -euo pipefail

PG_CONTAINER="${PG_CONTAINER:-wowinfo-pg}"   # 공유 pg 컨테이너명(메인 사이트의 INSTANCE-pg)
ADMIN_USER="${ADMIN_USER:-wowinfo}"          # 접속에 쓸 슈퍼유저(최초 POSTGRES_USER)

DB_NAME="${1:?usage: create-instance-db.sh <db_name> <db_user> <db_password>}"
DB_USER="${2:?usage: create-instance-db.sh <db_name> <db_user> <db_password>}"
DB_PASS="${3:?usage: create-instance-db.sh <db_name> <db_user> <db_password>}"

# --- 1) role 생성(없을 때만) ---
docker exec -i "$PG_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$ADMIN_USER" -d postgres <<SQL
DO \$do\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${DB_USER}') THEN
    CREATE ROLE "${DB_USER}" LOGIN PASSWORD '${DB_PASS}';
  ELSE
    ALTER ROLE "${DB_USER}" LOGIN PASSWORD '${DB_PASS}';
  END IF;
END
\$do\$;
SQL

# --- 2) database 생성(없을 때만) — CREATE DATABASE 는 트랜잭션/DO 밖에서만 가능하므로 \gexec 사용 ---
docker exec -i "$PG_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$ADMIN_USER" -d postgres <<SQL
SELECT format('CREATE DATABASE %I OWNER %I', '${DB_NAME}', '${DB_USER}')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '${DB_NAME}')\gexec
SQL

echo "[create-instance-db] OK: database=${DB_NAME} owner=${DB_USER} (container=${PG_CONTAINER})"
