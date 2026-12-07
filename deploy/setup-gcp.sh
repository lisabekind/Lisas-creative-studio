#!/usr/bin/env bash
# Little Creative Studio – one-time Google Cloud setup + deploy.
# Run in Google Cloud Shell (browser, works on iPad/Mac) from the repository root:
#   bash deploy/setup-gcp.sh
# Re-running is safe: it updates the service and keeps existing secrets.
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"
REGION="${REGION:-europe-west3}"            # Frankfurt
SERVICE="${SERVICE:-little-creative-studio}"
BUCKET="${BUCKET:-${PROJECT_ID}-studio-media}"
SA_NAME="studio-runner"
SA="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

[ -n "$PROJECT_ID" ] || { echo "Bitte zuerst: gcloud config set project <PROJEKT-ID>"; exit 1; }
echo "→ Projekt: $PROJECT_ID · Region: $REGION · Service: $SERVICE · Bucket: $BUCKET"

gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  cloudscheduler.googleapis.com secretmanager.googleapis.com storage.googleapis.com --project "$PROJECT_ID"

# --- private media bucket ---
if ! gcloud storage buckets describe "gs://$BUCKET" --project "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://$BUCKET" --project "$PROJECT_ID" --location "$REGION" \
    --uniform-bucket-level-access --public-access-prevention
fi

# --- service account (least privilege) ---
gcloud iam service-accounts describe "$SA" --project "$PROJECT_ID" >/dev/null 2>&1 || \
  gcloud iam service-accounts create "$SA_NAME" --project "$PROJECT_ID" --display-name "Little Creative Studio"
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$SA" --role roles/storage.objectAdmin >/dev/null

# --- secrets (created once; never printed) ---
secret() { # name, value
  if ! gcloud secrets describe "$1" --project "$PROJECT_ID" >/dev/null 2>&1; then
    printf '%s' "$2" | gcloud secrets create "$1" --project "$PROJECT_ID" --replication-policy automatic --data-file=- >/dev/null
    echo "  Secret $1 angelegt"
  fi
  gcloud secrets add-iam-policy-binding "$1" --project "$PROJECT_ID" --member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor >/dev/null
}
rand() { openssl rand -hex "$1"; }

if ! gcloud secrets describe studio-app-password --project "$PROJECT_ID" >/dev/null 2>&1; then
  read -r -s -p "Passwort für die Studio-App wählen: " APP_PW; echo
  secret studio-app-password "$APP_PW"
else secret studio-app-password ""; fi
if ! gcloud secrets describe studio-anthropic-key --project "$PROJECT_ID" >/dev/null 2>&1; then
  read -r -s -p "Anthropic API Key (console.anthropic.com → API Keys): " AK; echo
  secret studio-anthropic-key "$AK"
else secret studio-anthropic-key ""; fi
secret studio-session-secret "$(rand 32)"
secret studio-upload-token "$(rand 24)"
secret studio-cron-secret "$(rand 24)"
secret studio-secrets-key "$(rand 32)"
if ! gcloud secrets describe studio-vapid-private --project "$PROJECT_ID" >/dev/null 2>&1; then
  KEYS=$(npx --yes web-push@3 generate-vapid-keys --json)
  secret studio-vapid-private "$(echo "$KEYS" | node -pe 'JSON.parse(require("fs").readFileSync(0)).privateKey')"
  secret studio-vapid-public "$(echo "$KEYS" | node -pe 'JSON.parse(require("fs").readFileSync(0)).publicKey')"
else secret studio-vapid-private ""; secret studio-vapid-public ""; fi

SECRETS="APP_PASSWORD=studio-app-password:latest,ANTHROPIC_API_KEY=studio-anthropic-key:latest,SESSION_SECRET=studio-session-secret:latest,UPLOAD_TOKEN=studio-upload-token:latest,CRON_SECRET=studio-cron-secret:latest,SECRETS_KEY=studio-secrets-key:latest,VAPID_PRIVATE_KEY=studio-vapid-private:latest,VAPID_PUBLIC_KEY=studio-vapid-public:latest"

# --- deploy (Cloud Build builds the Dockerfile) ---
# max-instances=1: the studio is single-tenant and keeps its state in one process.
# min-instances=0: no cost while idle.
gcloud run deploy "$SERVICE" --project "$PROJECT_ID" --region "$REGION" --source . \
  --service-account "$SA" --allow-unauthenticated \
  --max-instances 1 --min-instances 0 --concurrency 30 --cpu 2 --memory 2Gi --timeout 3600 \
  --set-secrets "$SECRETS" \
  --set-env-vars "STORAGE=gcs,GCS_BUCKET=$BUCKET,TZ_STUDIO=Europe/Berlin,MONTHLY_BUDGET_EUR=${MONTHLY_BUDGET_EUR:-20},VAPID_SUBJECT=${VAPID_SUBJECT:-mailto:studio@example.invalid}"

URL=$(gcloud run services describe "$SERVICE" --project "$PROJECT_ID" --region "$REGION" --format 'value(status.url)')
gcloud run services update "$SERVICE" --project "$PROJECT_ID" --region "$REGION" --update-env-vars "PUBLIC_URL=$URL" >/dev/null

# --- the autonomous loop: every 15 minutes, 7–23 Uhr ---
CRON=$(gcloud secrets versions access latest --secret studio-cron-secret --project "$PROJECT_ID")
JOB="studio-tick"
ARGS=(--project "$PROJECT_ID" --location "$REGION" --schedule "*/15 7-23 * * *" --time-zone "Europe/Berlin"
  --uri "$URL/api/cron/tick" --http-method POST --headers "X-Cron-Secret=$CRON" --attempt-deadline 30m)
if gcloud scheduler jobs describe "$JOB" --project "$PROJECT_ID" --location "$REGION" >/dev/null 2>&1; then
  gcloud scheduler jobs update http "$JOB" "${ARGS[@]}" >/dev/null
else
  gcloud scheduler jobs create http "$JOB" "${ARGS[@]}" >/dev/null
fi

echo
echo "✓ Fertig. Öffne auf dem iPhone in Safari: $URL"
echo "  Dann: Teilen → Zum Home-Bildschirm. Upload-Token für den Kurzbefehl findest du in der App unter Mehr → Einstellungen."
