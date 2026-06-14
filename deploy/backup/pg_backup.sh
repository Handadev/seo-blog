#!/usr/bin/env bash
# ============================================================================
# WowInfo PostgreSQL 논리 백업 (infra §7.1)
# pg_dump custom format(-Fc: 압축 + pg_restore 선택 복원), 빈 덤프 가드, 보존 14일.
# 컨테이너 내장 pg_dump 사용 → 서버 버전 자동 일치. 호스트 cron 으로 실행.
# 배치: /opt/wowinfo/backup/pg_backup.sh  (chmod +x)
# ============================================================================
set -euo pipefail

PG_CONTAINER="${PG_CONTAINER:-wowinfo-pg}"
DB_USER="${DB_USER:-wowinfo}"
DB_NAME="${DB_NAME:-wowinfo}"
BACKUP_DIR="${BACKUP_DIR:-/data/backups/postgres}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date +%F_%H%M)"
OUT="${BACKUP_DIR}/wowinfo_${STAMP}.dump"

mkdir -p "$BACKUP_DIR"

# --- 덤프 ---
docker exec -t "$PG_CONTAINER" \
  pg_dump -U "$DB_USER" -Fc "$DB_NAME" > "$OUT"

# --- 무결성 가드: 빈 덤프면 실패 처리 ---
if [ ! -s "$OUT" ]; then
  echo "[backup] FAILED: empty dump $OUT" >&2
  rm -f "$OUT"
  exit 1
fi

# --- 보존주기: N일 지난 덤프 삭제 ---
find "$BACKUP_DIR" -name 'wowinfo_*.dump' -mtime +"$RETENTION_DAYS" -delete

echo "[backup] OK: $OUT ($(du -h "$OUT" | cut -f1))"
