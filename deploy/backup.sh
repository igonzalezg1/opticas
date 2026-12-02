#!/bin/sh
# Respaldo diario de la base dentro del contenedor `backup`. Guarda los
# últimos BACKUP_KEEP_DAYS días en el volumen /backups.
set -eu

while true; do
  file="/backups/nitido-$(date +%Y%m%d-%H%M%S).sql.gz"
  if pg_dump --no-owner | gzip > "$file.tmp"; then
    mv "$file.tmp" "$file"
    echo "Respaldo creado: $file"
  else
    rm -f "$file.tmp"
    echo "El respaldo falló" >&2
  fi
  find /backups -name 'nitido-*.sql.gz' -mtime +"${BACKUP_KEEP_DAYS:-7}" -delete
  sleep 86400
done
