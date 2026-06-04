#!/usr/bin/env bash
# ============================================================
# deploy.local.sh — NotifyHub 本地开发环境初始化与启动
# ============================================================
#
# 使用方式:
#   ./deploy.local.sh              # 完整初始化 + 启动开发服务器
#   ./deploy.local.sh --init-only  # 仅初始化，不启动服务
#   ./deploy.local.sh --reset-db   # 重置本地数据库（危险操作）
#   ./deploy.local.sh --dev        # 跳过初始化，直接启动
#
# 本地开发使用 Miniflare 模拟 D1/KV/Queue，无需真实 Cloudflare 资源。
# 配置使用统一前缀 PROJECT_PREFIX（默认 notifyhub）。
# 资源 ID 会持久化到 .deploy.local.state，避免重复初始化。
#
# ============================================================

set -euo pipefail

# ============================================================
# 颜色与工具函数
# ============================================================
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

info()    { echo -e "${BLUE}[INFO]${NC}  $*"; }
success() { echo -e "${GREEN}[OK]${NC}    $*"; }
warn()    { echo -e "${YELLOW}[WARN]${NC}  $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*"; exit 1; }
step()    { echo -e "\n${CYAN}▶ $*${NC}"; }

# ============================================================
# 路径定义
# ============================================================
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
WORKER_DIR="${SCRIPT_DIR}/apps/worker"
WEB_DIR="${SCRIPT_DIR}/apps/web"
DB_MIGRATIONS_DIR="${SCRIPT_DIR}/packages/db/migrations"

WORKER_TEMPLATE="${WORKER_DIR}/wrangler.toml.template"
WORKER_CONFIG="${WORKER_DIR}/wrangler.local.toml"
WEB_ENV_TEMPLATE="${WEB_DIR}/.env.web.template"
WEB_ENV_FILE="${WEB_DIR}/.env.local"
LOCAL_STATE_FILE="${SCRIPT_DIR}/.deploy.local.state"

# ============================================================
# 默认值 — 通过 PROJECT_PREFIX 统一前缀
# 本地开发使用 dummy ID，Miniflare 自动管理资源
# ============================================================
PROJECT_PREFIX="${PROJECT_PREFIX:-notifyhub}"

WORKER_NAME="${WORKER_NAME:-${PROJECT_PREFIX}-api}"
D1_DATABASE_NAME="${D1_DATABASE_NAME:-${PROJECT_PREFIX}-db}"
D1_DATABASE_ID="${D1_DATABASE_ID:-01e6e8f5-4070-475e-af59-11efa5dd1847}"
KV_NAMESPACE_ID="${KV_NAMESPACE_ID:-local-dev-${PROJECT_PREFIX}-kv}"
QUEUE_NAME="${QUEUE_NAME:-${PROJECT_PREFIX}-queue}"

# 环境变量 — 本地开发默认值
CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-local}"
JWT_SECRET="${JWT_SECRET:-}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-1234.com}"
RESEND_API_KEY="${RESEND_API_KEY:-}"
RESEND_FROM_EMAIL="${RESEND_FROM_EMAIL:-notify@localhost.dev}"
RESEND_FROM_NAME="${RESEND_FROM_NAME:-NotifyHub (Dev)}"
APP_URL="${APP_URL:-http://localhost:3000}"
NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-http://localhost:8787}"

# ============================================================
# 参数解析
# ============================================================
INIT_ONLY=false
RESET_DB=false
DEV_ONLY=false

for arg in "$@"; do
  case "$arg" in
    --init-only) INIT_ONLY=true ;;
    --reset-db)  RESET_DB=true ;;
    --dev)       DEV_ONLY=true ;;
    --help|-h)
      echo "Usage: $0 [OPTIONS]"
      echo ""
      echo "Options:"
      echo "  --init-only    Initialize only, do not start dev servers"
      echo "  --reset-db     Reset local D1 database (destructive)"
      echo "  --dev          Skip initialization, start dev servers directly"
      echo "  --help         Show this help message"
      echo ""
      echo "All resources use unified prefix (PROJECT_PREFIX=${PROJECT_PREFIX}):"
      echo "  Worker  → \${PREFIX}-api     D1 → \${PREFIX}-db"
      echo "  Queue   → \${PREFIX}-queue"
      echo ""
      echo "Environment variables (all optional, sensible local defaults):"
      echo "  PROJECT_PREFIX      Project prefix (default: notifyhub)"
      echo "  ADMIN_EMAIL         Admin email (default: admin@example.com)"
      echo "  APP_URL             Frontend URL (default: http://localhost:3000)"
      echo "  NEXT_PUBLIC_API_URL API URL (default: http://localhost:8787)"
      echo "  JWT_SECRET          Auto-generated if not set"
      echo "  ADMIN_PASSWORD      Auto-generated if not set"
      echo "  RESEND_API_KEY      Optional, for email testing"
      exit 0
      ;;
  esac
done

# ============================================================
# 通用工具函数
# ============================================================
generate_hex_key() {
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
}

save_local_state() {
  cat > "${LOCAL_STATE_FILE}" <<EOF
# NotifyHub local deploy state — auto-generated
# Generated at $(date -u '+%Y-%m-%dT%H:%M:%SZ')

PROJECT_PREFIX="${PROJECT_PREFIX}"
WORKER_NAME="${WORKER_NAME}"
D1_DATABASE_NAME="${D1_DATABASE_NAME}"
D1_DATABASE_ID="${D1_DATABASE_ID}"
KV_NAMESPACE_ID="${KV_NAMESPACE_ID}"
QUEUE_NAME="${QUEUE_NAME}"
ADMIN_EMAIL="${ADMIN_EMAIL}"
APP_URL="${APP_URL}"
NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL}"
INITIALIZED=true
EOF
  success "Local state saved"
}

# ============================================================
# 前置检查
# ============================================================
info "NotifyHub Local Development Setup"
echo -e "  Prefix: ${CYAN}${PROJECT_PREFIX}${NC}"
echo ""

command -v node >/dev/null 2>&1 || error "Node.js ≥ 18 required"
command -v pnpm >/dev/null 2>&1 || error "pnpm required: npm i -g pnpm"
# 密钥生成使用 Node.js crypto，无需 openssl
[[ -f "${WORKER_TEMPLATE}" ]] || error "Template not found: ${WORKER_TEMPLATE}"
[[ -f "${WEB_ENV_TEMPLATE}" ]] || error "Template not found: ${WEB_ENV_TEMPLATE}"

cd "${SCRIPT_DIR}"

# 加载已有 state
if [[ -f "${LOCAL_STATE_FILE}" ]]; then
  source "${LOCAL_STATE_FILE}"
  if [[ "${INITIALIZED:-false}" == "true" && "${DEV_ONLY}" == "true" ]]; then
    info "Previous initialization detected, skipping setup"
    echo ""
    success "Starting dev servers..."
    echo -e "  API:   ${NEXT_PUBLIC_API_URL}"
    echo -e "  Web:   ${APP_URL}"
    echo -e "  Admin: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}"
    echo ""
    exec pnpm dev
  fi
fi

# ============================================================
# 自动生成必要密钥
# ============================================================
if [[ -z "${JWT_SECRET}" ]]; then
  JWT_SECRET="$(generate_hex_key)"
  success "JWT_SECRET auto-generated for local dev"
fi

# ADMIN_PASSWORD 固定默认值 1234.com，与迁移脚本中预置的管理员一致
if [[ "${ADMIN_PASSWORD}" == "1234.com" ]]; then
  warn "管理员密码为默认值 (1234.com)，首次登录后建议修改！"
fi

# ============================================================
# Step 1: 安装依赖
# ============================================================
step "1/5 Installing dependencies"
pnpm install --frozen-lockfile 2>/dev/null || pnpm install
success "Dependencies installed"

# ============================================================
# Step 2: 生成配置文件
# ============================================================
step "2/5 Generating local configuration"

sed \
  -e "s|{{CLOUDFLARE_ACCOUNT_ID}}|${CLOUDFLARE_ACCOUNT_ID}|g" \
  -e "s|{{WORKER_NAME}}|${WORKER_NAME}|g" \
  -e "s|{{ADMIN_EMAIL}}|${ADMIN_EMAIL}|g" \
  -e "s|{{RESEND_FROM_EMAIL}}|${RESEND_FROM_EMAIL}|g" \
  -e "s|{{RESEND_FROM_NAME}}|${RESEND_FROM_NAME}|g" \
  -e "s|{{APP_URL}}|${APP_URL}|g" \
  -e "s|{{D1_DATABASE_NAME}}|${D1_DATABASE_NAME}|g" \
  -e "s|{{D1_DATABASE_ID}}|${D1_DATABASE_ID}|g" \
  -e "s|{{KV_NAMESPACE_ID}}|${KV_NAMESPACE_ID}|g" \
  -e "s|{{QUEUE_NAME}}|${QUEUE_NAME}|g" \
  "${WORKER_TEMPLATE}" > "${WORKER_CONFIG}"

# 本地开发：将敏感值追加到 [vars]（Miniflare 不支持 wrangler secret）
sed -i '' "/^\[vars\]/a\\
JWT_SECRET = \"${JWT_SECRET}\"\\
ADMIN_PASSWORD = \"${ADMIN_PASSWORD}\"
" "${WORKER_CONFIG}"

if [[ -n "${RESEND_API_KEY}" ]]; then
  sed -i '' "/JWT_SECRET/a\\
RESEND_API_KEY = \"${RESEND_API_KEY}\"
" "${WORKER_CONFIG}"
fi

success "Generated: $(basename "${WORKER_CONFIG}")"

sed \
  -e "s|{{NEXT_PUBLIC_API_URL}}|${NEXT_PUBLIC_API_URL}|g" \
  "${WEB_ENV_TEMPLATE}" > "${WEB_ENV_FILE}"
success "Generated: $(basename "${WEB_ENV_FILE}")"

# 验证无残留占位符（跳过注释行）
if grep -v '^\s*#' "${WORKER_CONFIG}" | grep -q '{{'; then
  error "Unresolved template placeholders in $(basename "${WORKER_CONFIG}")!"
fi
success "Config ready: $(basename "${WORKER_CONFIG}")"

# 确保 .assets 目录存在（本地开发由 next dev 提供前端，Worker 不需要实际资源）
mkdir -p "${WORKER_DIR}/.assets"

# ============================================================
# Step 3: 数据库迁移
# ============================================================
step "3/5 Setting up local database"
cd "${WORKER_DIR}"

if [[ "${RESET_DB}" == "true" ]]; then
  warn "Resetting local D1 database..."
  D1_STATE="${WORKER_DIR}/.wrangler/state/v3/d1"
  if [[ -d "${D1_STATE}" ]]; then
    rm -rf "${D1_STATE}"
    success "Local D1 state cleared"
  else
    info "No local D1 state found"
  fi
fi

# 检查是否已迁移（有表则跳过）
EXISTING_TABLES="$(npx wrangler d1 execute "${D1_DATABASE_NAME}" --local \
  --config="${WORKER_CONFIG}" \
  --command="SELECT count(*) as cnt FROM sqlite_master WHERE type='table'" \
  2>/dev/null | grep -oE '[0-9]+' | head -1 || echo "0")"

if [[ "${EXISTING_TABLES}" -gt 0 ]]; then
  info "Database already initialized (${EXISTING_TABLES} tables exist)"
  if [[ "${RESET_DB}" == "true" ]]; then
    info "Re-running migration after reset..."
    npx wrangler d1 execute "${D1_DATABASE_NAME}" --local \
      --config="${WORKER_CONFIG}" \
      --file="${DB_MIGRATIONS_DIR}/0001_initial.sql"
    success "Database re-migrated"
  else
    success "Skipping migration (use --reset-db to start fresh)"
  fi
else
  info "Running initial migration..."
  npx wrangler d1 execute "${D1_DATABASE_NAME}" --local \
    --config="${WORKER_CONFIG}" \
    --file="${DB_MIGRATIONS_DIR}/0001_initial.sql"
  success "Migration applied"

  # 验证
  npx wrangler d1 execute "${D1_DATABASE_NAME}" --local \
    --config="${WORKER_CONFIG}" \
    --command="SELECT name FROM sqlite_master WHERE type='table'" 2>/dev/null || true
fi

# ============================================================
# Step 4: 保存状态
# ============================================================
step "4/5 Saving local state"
save_local_state

# ============================================================
# Step 5: 启动或完成
# ============================================================
if [[ "${INIT_ONLY}" == "true" ]]; then
  echo ""
  success "════════════════════════════════════════"
  success "  Local environment ready!"
  success "════════════════════════════════════════"
  echo ""
  info "  Prefix:     ${PROJECT_PREFIX}"
  info "  Worker:     ${WORKER_NAME}"
  info "  D1:         ${D1_DATABASE_NAME}"
  info "  Queue:      ${QUEUE_NAME}"
  info "  API:        ${NEXT_PUBLIC_API_URL}"
  info "  Web:        ${APP_URL}"
  echo ""
  info "  Admin:      ${ADMIN_EMAIL}"
  info "  Password:   ${ADMIN_PASSWORD}"
  if [[ "${ADMIN_PASSWORD}" == "1234.com" ]]; then
    warn "  密码为默认值 (1234.com)，首次登录后建议修改！"
  fi
  echo ""
  info "Start:"
  echo "  ./deploy.local.sh --dev    # Quick start (skip init)"
  echo "  pnpm dev                   # Or start directly"
  echo "  pnpm dev:worker            # Worker only"
  echo ""
  exit 0
fi

echo ""
success "════════════════════════════════════════"
success "  Starting NotifyHub (local dev)"
success "════════════════════════════════════════"
echo ""
echo -e "  Prefix:  ${CYAN}${PROJECT_PREFIX}${NC}"
echo -e "  API:     ${NEXT_PUBLIC_API_URL}"
echo -e "  Web:     ${APP_URL}"
echo -e "  Admin:   ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}"
echo ""
info "Press Ctrl+C to stop"
echo ""

exec pnpm dev
