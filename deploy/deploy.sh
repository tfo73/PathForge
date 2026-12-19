#!/usr/bin/env bash
set -euo pipefail

echo "==> PathForge VM Deployment Script"

if ! command -v docker >/dev/null 2>&1; then
  echo "==> Docker bulunamadı, kuruluyor..."
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "==> Docker Compose plugin kuruluyor..."
  apt-get update -y && apt-get install -y docker-compose-plugin
fi

if [ ! -f ".env" ]; then
  echo "HATA: Kök dizinde .env dosyası yok!"
  echo "Lütfen önce: cp .env.example .env && nano .env"
  exit 1
fi

echo "==> Container'lar derleniyor ve başlatılıyor..."
docker compose up -d --build

echo "==> Sağlık kontrolü bekleniyor..."
sleep 6
curl -fsS http://127.0.0.1/api/health && echo ""
echo "==> Deploy tamamlandı! Canlı URL: http://group10.gdgoncampusyu.com"
