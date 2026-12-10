#!/usr/bin/env bash
set -euo pipefail
cd /opt/nexxus/9router
install -o root -g root -m 0700 backup-9router.sh /opt/nexxus/scripts/backup-9router.sh
install -o root -g root -m 0644 nexxus-9router-backup.service /etc/systemd/system/nexxus-9router-backup.service
install -o root -g root -m 0644 nexxus-9router-backup.timer /etc/systemd/system/nexxus-9router-backup.timer
systemctl daemon-reload
systemctl enable --now nexxus-9router-backup.timer
systemctl start nexxus-9router-backup.service
systemctl is-active nexxus-9router-backup.timer
journalctl -u nexxus-9router-backup.service -n 10 --no-pager
