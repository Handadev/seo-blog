#!/usr/bin/env bash
# ============================================================================
# WowInfo PostgreSQL 논리 백업 (infra §7.1)
# pg_dump custom format(-Fc: 압축 + pg_restore 선택 복원), 빈 덤프 가드, 보존 14일.
# 컨테이너 내장 pg_dump 사용 → 서버 버전 자동 일치. 호스트 cron 으로 실행.
# 배치: /opt/wowinfo/backup/pg_backup.sh  (chmod +x)
#
# 공유 pg 모델: 한 컨테이너 안의 여러 database 를 DB_NAMES 로 나열해 한 번에 백업.
#   단일 사이트:    DB_NAMES 미지정 → DB_NAME(기본 wowinfo) 하나만.
#   공유 pg 다중:   DB_NAMES="wowinfo brand2" 처럼 공백 구분으로 지정.
# ADMIN_USER(슈퍼유저)로 접속하면 소유자가 다른 database 도 모두 덤프 가능.
# ============================================================================
set -euo pipefail

PG_CONTAINER="${PG_CONTAINER:-wowinfo-pg}"
DB_USER="${DB_USER:-wowinfo}"                       # 슈퍼유저(최초 POSTGRES_USER) — 모든 db 덤프 가능
DB_NAMES="${DB_NAMES:-${DB_NAME:-wowinfo}}"         # 공백 구분 목록. 하위호환: DB_NAME 단일도 허용.
BACKUP_DIR="${BACKUP_DIR:-/data/backups/postgres}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date +%F_%H%M)"

mkdir -p "$BACKUP_DIR"

fail=0
for DB in $DB_NAMES; do
  OUT="${BACKUP_DIR}/${DB}_${STAMP}.dump"

  # --- 덤프 ---
  # NOTE: -t(pseudo-TTY) 금지 — 바이너리 -Fc 덤프에 CR(\r)이 주입돼 복원 불가 파일이 된다.
  if ! docker exec "$PG_CONTAINER" pg_dump -U "$DB_USER" -Fc "$DB" > "$OUT"; then
    echo "[backup] FAILED: pg_dump error for db=$DB" >&2
    rm -f "$OUT"
    fail=1
    continue
  fi

  # --- 무결성 가드: 빈 덤프면 실패 처리 ---
  if [ ! -s "$OUT" ]; then
    echo "[backup] FAILED: empty dump $OUT" >&2
    rm -f "$OUT"
    fail=1
    continue
  fi

  echo "[backup] OK: $OUT ($(du -h "$OUT" | cut -f1))"
done

# --- 보존주기: N일 지난 덤프 삭제(모든 database 공통) ---
find "$BACKUP_DIR" -name '*.dump' -mtime +"$RETENTION_DAYS" -delete

exit "$fail"
