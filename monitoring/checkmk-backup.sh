#!/bin/bash
# Weekly backup of the Checkmk site "cmk" (Docker container "checkmk" on vik0)
# to the TrueNAS NFS share. Install:
#   sudo install -m 0755 monitoring/checkmk-backup.sh /usr/local/bin/checkmk-backup.sh
#   echo '30 3 * * 0 root /usr/local/bin/checkmk-backup.sh' | sudo tee /etc/cron.d/checkmk-backup
# Restore (into a fresh container with the same image version):
#   docker exec -i checkmk omd stop cmk
#   docker exec -i checkmk omd restore --kill cmk - < /backup/checkmk/<file>.tar.gz
#   docker exec -i checkmk omd start cmk
set -euo pipefail

DEST=/backup/checkmk
KEEP=4
NTFY=http://ntfy.lab/checkmk
STAMP=$(date +%Y-%m-%d_%H%M)
FILE="$DEST/checkmk-cmk-$STAMP.tar.gz"

fail() {
  curl -s -m 10 -H "Title: Checkmk backup FAILED on $(hostname)" -H "Priority: 4" \
       -H "Tags: floppy_disk,warning" -d "$1" "$NTFY" >/dev/null || true
  logger -t checkmk-backup "FAILED: $1"
  exit 1
}

mountpoint -q /backup || fail "/backup (TrueNAS NFS) is not mounted"
mkdir -p "$DEST" && chmod 700 "$DEST"

docker exec checkmk omd backup cmk - > "$FILE.part" 2> "$FILE.err" \
  || fail "omd backup exited non-zero: $(tail -c 300 "$FILE.err")"
gzip -t "$FILE.part" 2>/dev/null || fail "archive $FILE.part is not valid gzip"
mv "$FILE.part" "$FILE"; rm -f "$FILE.err"
chmod 600 "$FILE"

# keep the newest $KEEP backups
ls -1t "$DEST"/checkmk-cmk-*.tar.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f

logger -t checkmk-backup "OK: $FILE ($(du -h "$FILE" | cut -f1))"
echo "OK: $FILE ($(du -h "$FILE" | cut -f1))"
