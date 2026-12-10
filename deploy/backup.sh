#!/bin/sh
# Backup do banco e dos anexos: um ao ligar e depois a cada 24 horas.
# Guarda os últimos 14 dias na pasta backups/ do servidor.
set -u
while true; do
  dia=$(date +%Y-%m-%d_%H%M)
  if pg_dump -h db -U ab -d ab_gestao -Fc -f "/backups/banco_$dia.dump" \
    && tar -czf "/backups/anexos_$dia.tar.gz" -C /anexos .; then
    echo "backup ok: $dia"
  else
    echo "backup FALHOU: $dia"
  fi
  find /backups -type f -mtime +14 -delete
  sleep 86400
done
