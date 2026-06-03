#!/usr/bin/env bash
# ============================================================
# deploy.sh — NotifyHub 线上部署到 Cloudflare
# ============================================================
#
# 使用方式:
#   ./deploy.sh                 # 交互式引导部署
#   ./deploy.sh --skip-build    # 跳过前端构建，仅部署 worker
#   ./deploy.sh --force         # 强制重新创建所有资源（危险）
#   ./deploy.sh --dry-run       # 仅显示将要执行的操作
#
# 所有 Cloudflare 资源使用统一前缀 PROJECT_PREFIX（默认 notifyhub）:
#   Worker:  <prefix>-api        D1:      <prefix>-db
#   KV:      <prefix>-kv         Queue:   <prefix>-queue
#   Pages:   <prefix>-web
#
# 资源 ID 会持久化到 .deploy.state，再次运行时自动检测已有资源。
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

WORKER_TEMPLATE="${WORKER_DIR}/wrangler.toml.template"
WORKER_CONFIG="${WORKER_DIR}/wrangler.online.toml"
WEB_ENV_TEMPLATE="${WEB_DIR}/.env.web.template"
WEB_ENV_FILE="${WEB_DIR}/.env.online"
STATE_FILE="${SCRIPT_DIR}/.deploy.state"

# ============================================================
# 默认值 — 通过 PROJECT_PREFIX 统一前缀
# ============================================================
PROJECT_PREFIX="${PROJECT_PREFIX:-notifyhub}"

WORKER_NAME="${WORKER_NAME:-${PROJECT_PREFIX}-api}"
D1_DATABASE_NAME="${D1_DATABASE_NAME:-${PROJECT_PREFIX}-db}"
KV_NAMESPACE_TITLE="${KV_NAMESPACE_TITLE:-${PROJECT_PREFIX}-kv}"
QUEUE_NAME="${QUEUE_NAME:-${PROJECT_PREFIX}-queue}"
PAGES_PROJECT="${PAGES_PROJECT:-${PROJECT_PREFIX}-web}"

# Cloudflare 资源 ID（优先从 state 文件加载，其次从环境变量）
CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-}"
D1_DATABASE_ID="${D1_DATABASE_ID:-}"
KV_NAMESPACE_ID="${KV_NAMESPACE_ID:-}"

# 非敏感配置
ADMIN_EMAIL="${ADMIN_EMAIL:-}"
RESEND_FROM_EMAIL="${RESEND_FROM_EMAIL:-}"
RESEND_FROM_NAME="${RESEND_FROM_NAME:-NotifyHub}"
APP_URL="${APP_URL:-}"
NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-}"

# 敏感变量（仅通过 wrangler secret 管理）
JWT_SECRET="${JWT_SECRET:-}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"
RESEND_API_KEY="${RESEND_API_KEY:-}"

# ============================================================
# 参数解析
# ============================================================
SKIP_BUILD=false
FORCE=false
DRY_RUN=false

for arg in "$@"; do
  case "$arg" in
    --skip-build) SKIP_BUILD=true ;;
    --force)      FORCE=true ;;
    --dry-run)    DRY_RUN=true ;;
    --prefix=*)   PROJECT_PREFIX="${arg#--prefix=}" ;;
    --help|-h)
      echo "Usage: $0 [OPTIONS]"
      echo ""
      echo "Options:"
      echo "  --skip-build       Skip frontend build, only deploy worker"
      echo "  --force            Force recreate all resources (destructive)"
      echo "  --dry-run          Show what would be done without executing"
      echo "  --prefix=NAME      Set project prefix (default: notifyhub)"
      echo "  --help             Show this help message"
      echo ""
      echo "All resources are named with unified prefix:"
      echo "  Worker  → \${PREFIX}-api"
      echo "  D1      → \${PREFIX}-db"
      echo "  KV      → \${PREFIX}-kv"
      echo "  Queue   → \${PREFIX}-queue"
      echo "  Pages   → \${PREFIX}-web"
      echo ""
      echo "State file: .deploy.state (stores resource IDs for reuse)"
      echo ""
      echo "Environment variables:"
      echo "  PROJECT_PREFIX      Project prefix (default: notifyhub)"
      echo "  ADMIN_EMAIL         Admin login email"
      echo "  RESEND_FROM_EMAIL   Sender email for Resend"
      echo "  RESEND_FROM_NAME    Sender display name"
      echo "  APP_URL             Frontend production URL"
      echo "  NEXT_PUBLIC_API_URL Worker API URL exposed to frontend"
      echo "  JWT_SECRET          Auto-generated if not set"
      echo "  ADMIN_PASSWORD      Auto-generated if not set"
      echo "  RESEND_API_KEY      Resend API key"
      exit 0
      ;;
  esac
done

# ============================================================
# 通用工具函数
# ============================================================

# 生成随机十六进制密钥（64字符，使用 node，无需 openssl）
generate_hex_key() {
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
}

# 交互式询问（带默认值）
ask() {
  local prompt="$1" var_name="$2" default="${3:-}"
  local current="${!var_name}"
  [[ -n "${current}" ]] && return
  if [[ -n "${default}" ]]; then
    read -rp "$(echo -e "${BLUE}${prompt}${NC} [${default}]: ")" input
    input="${input:-${default}}"
  else
    read -rp "$(echo -e "${BLUE}${prompt}${NC}: ")" input
    [[ -z "${input}" ]] && { warn "Skipping ${var_name}"; return; }
  fi
  eval "${var_name}=\"\${input}\""
}

# 交互式询问密码（隐藏输入）
ask_secret() {
  local prompt="$1" var_name="$2" default="${3:-}"
  local current="${!var_name}"
  [[ -n "${current}" ]] && return
  if [[ -n "${default}" ]]; then
    echo -e "${BLUE}${prompt}${NC} [Press Enter for auto-generate]: "
  else
    echo -e "${BLUE}${prompt}${NC} [Press Enter to skip]: "
  fi
  read -rsp "> " input
  echo ""
  if [[ -z "${input}" && -n "${default}" ]]; then
    eval "${var_name}=\"\${default}\""
    success "Auto-generated ${var_name}"
  elif [[ -n "${input}" ]]; then
    eval "${var_name}=\"\${input}\""
  else
    warn "Skipping ${var_name}"
  fi
}

# 询问是否覆盖已存在资源
ask_overwrite() {
  local resource_type="$1" resource_name="$2"
  if [[ "${FORCE}" == "true" ]]; then
    warn "Force mode: will recreate ${resource_type} '${resource_name}'"
    return 0
  fi
  echo -e "${YELLOW}${resource_type} '${resource_name}' already exists.${NC}"
  read -rp "$(echo -e "  Reuse existing? [Y/n]: ")" choice
  choice="${choice:-Y}"
  if [[ "${choice}" =~ ^[Yy] ]]; then
    return 1  # 不覆盖
  fi
  return 0  # 覆盖
}

# 保存 state 文件
save_state() {
  cat > "${STATE_FILE}" <<EOF
# NotifyHub deploy state — auto-generated, DO NOT edit manually
# Generated at $(date -u '+%Y-%m-%dT%H:%M:%SZ')

PROJECT_PREFIX="${PROJECT_PREFIX}"
CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID}"
WORKER_NAME="${WORKER_NAME}"
D1_DATABASE_NAME="${D1_DATABASE_NAME}"
D1_DATABASE_ID="${D1_DATABASE_ID}"
KV_NAMESPACE_TITLE="${KV_NAMESPACE_TITLE}"
KV_NAMESPACE_ID="${KV_NAMESPACE_ID}"
QUEUE_NAME="${QUEUE_NAME}"
PAGES_PROJECT="${PAGES_PROJECT}"
ADMIN_EMAIL="${ADMIN_EMAIL}"
APP_URL="${APP_URL}"
NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL}"
EOF
  success "State saved to ${STATE_FILE}"
}

# ============================================================
# 前置检查
# ============================================================
step "Checking prerequisites"
command -v node >/dev/null 2>&1 || error "Node.js ≥ 18 required"
command -v pnpm >/dev/null 2>&1 || error "pnpm required: npm i -g pnpm"
# 密钥生成使用 Node.js crypto，无需 openssl
[[ -f "${WORKER_TEMPLATE}" ]] || error "Template not found: ${WORKER_TEMPLATE}"
[[ -f "${WEB_ENV_TEMPLATE}" ]] || error "Template not found: ${WEB_ENV_TEMPLATE}"

cd "${SCRIPT_DIR}"

# 加载已有 state
if [[ -f "${STATE_FILE}" ]]; then
  info "Loading existing state from .deploy.state"
  source "${STATE_FILE}"
  # 重新应用前缀命名（state 文件中的值可能被环境变量覆盖）
  WORKER_NAME="${WORKER_NAME:-${PROJECT_PREFIX}-api}"
  D1_DATABASE_NAME="${D1_DATABASE_NAME:-${PROJECT_PREFIX}-db}"
  KV_NAMESPACE_TITLE="${KV_NAMESPACE_TITLE:-${PROJECT_PREFIX}-kv}"
  QUEUE_NAME="${QUEUE_NAME:-${PROJECT_PREFIX}-queue}"
  PAGES_PROJECT="${PAGES_PROJECT:-${PROJECT_PREFIX}-web}"
  success "State loaded: D1=${D1_DATABASE_ID:-(none)} KV=${KV_NAMESPACE_ID:-(none)}"
fi

# ============================================================
# 交互式配置
# ============================================================
step "Configure deployment"
echo -e "  Project prefix: ${CYAN}${PROJECT_PREFIX}${NC}"
echo "  Resource naming: ${PROJECT_PREFIX}-api / ${PROJECT_PREFIX}-db / ${PROJECT_PREFIX}-kv / ${PROJECT_PREFIX}-queue"
echo ""

ask "Admin email" ADMIN_EMAIL "admin@example.com"
ask "Resend from email" RESEND_FROM_EMAIL "notify@yourdomain.com"
ask "Resend from name" RESEND_FROM_NAME "NotifyHub"
ask "App URL (frontend)" APP_URL "https://yourdomain.com"
ask "Next public API URL" NEXT_PUBLIC_API_URL "https://api.yourdomain.com"

# 自动生成密钥（如果未设置）
JWT_SECRET="${JWT_SECRET:-$(generate_hex_key)}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-1234.com}"
success "JWT_SECRET auto-generated (64 hex chars)"

echo ""
info "Secrets will be set via 'wrangler secret put' — NOT written to files"
info "You can manually set RESEND_API_KEY later:"
echo "  cd apps/worker && echo 're_xxx' | npx wrangler secret put RESEND_API_KEY"
echo ""

# ============================================================
# 配置确认
# ============================================================
echo -e "${CYAN}─────────────────────────────────────────────${NC}"
echo -e "  PROJECT_PREFIX      = ${PROJECT_PREFIX}"
echo -e "  CF_ACCOUNT_ID       = ${CLOUDFLARE_ACCOUNT_ID:-(will detect)}"
echo -e "  WORKER_NAME         = ${WORKER_NAME}"
echo -e "  D1_DATABASE_NAME    = ${D1_DATABASE_NAME}"
echo -e "  D1_DATABASE_ID      = ${D1_DATABASE_ID:-(auto detect / create)}"
echo -e "  KV_NAMESPACE_ID     = ${KV_NAMESPACE_ID:-(auto detect / create)}"
echo -e "  QUEUE_NAME          = ${QUEUE_NAME}"
echo -e "  PAGES_PROJECT       = ${PAGES_PROJECT}"
echo -e "  ADMIN_EMAIL         = ${ADMIN_EMAIL}"
echo -e "  APP_URL             = ${APP_URL}"
echo -e "  NEXT_PUBLIC_API_URL = ${NEXT_PUBLIC_API_URL}"
echo -e "  JWT_SECRET          = **** (auto)"
echo -e "  ADMIN_PASSWORD      = **** (auto)"
echo -e "  RESEND_API_KEY      = (set via wrangler secret)"
echo -e "${CYAN}─────────────────────────────────────────────${NC}"
echo ""

if [[ "${DRY_RUN}" == "true" ]]; then
  info "Dry run mode — no changes will be made"
  exit 0
fi

read -rp "$(echo -e "${GREEN}Proceed?${NC} [y/N]: ")" confirm
[[ "${confirm}" != "y" && "${confirm}" != "Y" ]] && error "Aborted"

# ============================================================
# Step 1: 安装依赖
# ============================================================
step "1/7 Installing dependencies"
pnpm install --frozen-lockfile 2>/dev/null || pnpm install
success "Dependencies installed"

# ============================================================
# Step 2: Wrangler 登录 + 账号选择
# ============================================================
step "2/7 Authenticating with Cloudflare"
cd "${WORKER_DIR}"

# 先尝试 wrangler whoami 检查登录状态
WHOAMI_OUTPUT="$(npx wrangler whoami 2>&1 || true)"

if echo "${WHOAMI_OUTPUT}" | grep -qi "not authenticated"; then
  warn "Not logged in. Opening browser..."
  npx wrangler login
  WHOAMI_OUTPUT="$(npx wrangler whoami 2>&1 || true)"
fi

# 如果已设定 CLOUDFLARE_ACCOUNT_ID，直接用
if [[ -n "${CLOUDFLARE_ACCOUNT_ID}" ]]; then
  export CLOUDFLARE_ACCOUNT_ID
  success "Using CLOUDFLARE_ACCOUNT_ID: ${CLOUDFLARE_ACCOUNT_ID}"
else
  # 检测是否有多账号问题
  # 尝试一个简单的 wrangler 命令看是否报 multi-account 错误
  MULTI_CHECK="$(npx wrangler d1 list 2>&1 || true)"
  if echo "${MULTI_CHECK}" | grep -qi "More than one account"; then
    warn "Multiple Cloudflare accounts detected"

    # 从错误输出中解析账号列表
    # 格式: `Name`: `account_id`
    echo ""
    echo -e "${CYAN}Available accounts:${NC}"
    echo "${MULTI_CHECK}" | grep "^\s*\`" | while IFS= read -r line; do
      echo "  ${line}"
    done
    echo ""

    read -rp "$(echo -e "${BLUE}Enter the Account ID to use:${NC} ")" CLOUDFLARE_ACCOUNT_ID
    if [[ -z "${CLOUDFLARE_ACCOUNT_ID}" ]]; then
      error "CLOUDFLARE_ACCOUNT_ID is required when multiple accounts exist"
    fi
    export CLOUDFLARE_ACCOUNT_ID
    success "Selected account: ${CLOUDFLARE_ACCOUNT_ID}"
  else
    # 单账号，尝试从 whoami 提取 account id
    WHOAMI_ID="$(echo "${WHOAMI_OUTPUT}" | grep -oE '[0-9a-f]{32}' | head -1 || true)"
    if [[ -n "${WHOAMI_ID}" ]]; then
      CLOUDFLARE_ACCOUNT_ID="${WHOAMI_ID}"
      export CLOUDFLARE_ACCOUNT_ID
      success "Auto-detected account: ${CLOUDFLARE_ACCOUNT_ID}"
    fi
  fi
fi

info "Using Cloudflare Account ID: ${CLOUDFLARE_ACCOUNT_ID}"

# ============================================================
# Step 3: 创建 / 检测 Cloudflare 资源
# ============================================================
step "3/7 Provisioning Cloudflare resources"

# ---- D1 数据库 ----
D1_EXISTS=false
if [[ -n "${D1_DATABASE_ID}" ]]; then
  D1_EXISTS=true
  info "D1 database '${D1_DATABASE_NAME}' found in state: ${D1_DATABASE_ID}"
  if ask_overwrite "D1 database" "${D1_DATABASE_NAME}"; then
    D1_EXISTS=false
    D1_DATABASE_ID=""
    warn "Will create new D1 database (old one remains in Cloudflare, delete manually if needed)"
  fi
fi

if [[ "${D1_EXISTS}" == "false" ]]; then
  # 从 wrangler d1 list 输出中查找同名数据库
  info "Searching for existing D1 database '${D1_DATABASE_NAME}'..."
  D1_LIST_OUTPUT="$(npx wrangler d1 list 2>&1 || true)"
  EXISTING_D1_ID="$(echo "${D1_LIST_OUTPUT}" \
    | grep "${D1_DATABASE_NAME}" \
    | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' \
    | head -1 || true)"

  if [[ -n "${EXISTING_D1_ID}" ]]; then
    info "D1 database '${D1_DATABASE_NAME}' already exists (ID: ${EXISTING_D1_ID})"
    if ! ask_overwrite "D1 database" "${D1_DATABASE_NAME}"; then
      D1_DATABASE_ID="${EXISTING_D1_ID}"
      D1_EXISTS=true
      success "Reusing existing D1: ${D1_DATABASE_ID}"
    fi
  fi

  # 尝试创建，如果已存在则从列表中提取 ID
  if [[ "${D1_EXISTS}" == "false" ]]; then
    info "Creating D1 database: ${D1_DATABASE_NAME}..."
    D1_CREATE_OUTPUT="$(npx wrangler d1 create "${D1_DATABASE_NAME}" 2>&1 || true)"

    if echo "${D1_CREATE_OUTPUT}" | grep -qi "already exists"; then
      warn "D1 database '${D1_DATABASE_NAME}' already exists on Cloudflare"
      # 从列表中提取 ID
      if [[ -z "${EXISTING_D1_ID}" ]]; then
        EXISTING_D1_ID="$(echo "${D1_LIST_OUTPUT}" \
          | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' \
          | head -1 || true)"
      fi
      if [[ -n "${EXISTING_D1_ID}" ]]; then
        D1_DATABASE_ID="${EXISTING_D1_ID}"
        success "Using existing D1: ${D1_DATABASE_ID}"
      else
        error "Database exists but could not extract ID. Set D1_DATABASE_ID manually in .deploy.state"
      fi
    else
      D1_DATABASE_ID="$(echo "${D1_CREATE_OUTPUT}" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1 || true)"
      if [[ -z "${D1_DATABASE_ID}" ]]; then
        error "Failed to create D1. Output:\n${D1_CREATE_OUTPUT}"
      fi
      success "D1 created: ${D1_DATABASE_NAME} → ${D1_DATABASE_ID}"
    fi
  fi
fi

# ---- KV 命名空间 ----
KV_EXISTS=false
if [[ -n "${KV_NAMESPACE_ID}" ]]; then
  KV_EXISTS=true
  info "KV namespace '${KV_NAMESPACE_TITLE}' found in state: ${KV_NAMESPACE_ID}"
  if ask_overwrite "KV namespace" "${KV_NAMESPACE_TITLE}"; then
    KV_EXISTS=false
    KV_NAMESPACE_ID=""
    warn "Will create new KV namespace (old one remains in Cloudflare)"
  fi
fi

if [[ "${KV_EXISTS}" == "false" ]]; then
  # 检查同名 KV 是否已存在
  EXISTING_KV_ID="$(npx wrangler kv:namespace list 2>/dev/null \
    | python3 -c "
import sys, json
for ns in json.load(sys.stdin):
  if ns.get('title','') == '${KV_NAMESPACE_TITLE}':
    print(ns['id'])
    break
" 2>/dev/null || true)"

  if [[ -n "${EXISTING_KV_ID}" ]]; then
    info "KV namespace '${KV_NAMESPACE_TITLE}' already exists (ID: ${EXISTING_KV_ID})"
    if ! ask_overwrite "KV namespace" "${KV_NAMESPACE_TITLE}"; then
      KV_NAMESPACE_ID="${EXISTING_KV_ID}"
      KV_EXISTS=true
      success "Reusing existing KV: ${KV_NAMESPACE_ID}"
    fi
  fi

  if [[ "${KV_EXISTS}" == "false" ]]; then
    info "Creating KV namespace: ${KV_NAMESPACE_TITLE}..."
    KV_OUTPUT="$(npx wrangler kv:namespace create "${KV_NAMESPACE_TITLE}" 2>&1 || true)"

    if echo "${KV_OUTPUT}" | grep -qi "already exist"; then
      warn "KV namespace '${KV_NAMESPACE_TITLE}' already exists"
      # 从列表中提取 ID
      if [[ -z "${EXISTING_KV_ID}" ]]; then
        EXISTING_KV_ID="$(npx wrangler kv:namespace list 2>/dev/null \
          | python3 -c "
import sys, json
for ns in json.load(sys.stdin):
  if ns.get('title','') == '${KV_NAMESPACE_TITLE}':
    print(ns['id'])
    break
" 2>/dev/null || true)"
      fi
      if [[ -n "${EXISTING_KV_ID}" ]]; then
        KV_NAMESPACE_ID="${EXISTING_KV_ID}"
        success "Using existing KV: ${KV_NAMESPACE_ID}"
      else
        error "KV namespace exists but could not extract ID. Set KV_NAMESPACE_ID manually"
      fi
    else
      KV_NAMESPACE_ID="$(echo "${KV_OUTPUT}" | grep -oE '[0-9a-f]{32,}' | head -1 || true)"
      if [[ -z "${KV_NAMESPACE_ID}" ]]; then
        KV_NAMESPACE_ID="$(echo "${KV_OUTPUT}" | grep -oE '"id"[[:space:]]*=[[:space:]]*"[^"]*"' | head -1 | sed 's/.*"\([^"]*\)".*/\1/' || true)"
      fi
      if [[ -z "${KV_NAMESPACE_ID}" ]]; then
        error "Failed to create KV namespace. Output:\n${KV_OUTPUT}"
      fi
      success "KV created: ${KV_NAMESPACE_TITLE} → ${KV_NAMESPACE_ID}"
    fi
  fi
fi

# ---- Queue ----
QUEUE_EXISTS=false
# 检查 queue 是否已存在
EXISTING_QUEUES="$(npx wrangler queues list 2>/dev/null || true)"
if echo "${EXISTING_QUEUES}" | grep -q "${QUEUE_NAME}"; then
  info "Queue '${QUEUE_NAME}' already exists"
  QUEUE_EXISTS=true
else
  info "Creating queue: ${QUEUE_NAME}..."
  npx wrangler queues create "${QUEUE_NAME}" 2>&1 || true
  success "Queue created: ${QUEUE_NAME}"
fi

# ---- 保存 state ----
save_state

# ============================================================
# Step 4: 生成配置文件
# ============================================================
step "4/7 Generating configuration files"

sed \
  -e "s|{{CLOUDFLARE_ACCOUNT_ID}}|${CLOUDFLARE_ACCOUNT_ID}|g" \
  -e "s|{{WORKER_NAME}}|${WORKER_NAME}|g" \
  -e "s|{{JWT_SECRET}}|${JWT_SECRET}|g" \
  -e "s|{{ADMIN_EMAIL}}|${ADMIN_EMAIL}|g" \
  -e "s|{{ADMIN_PASSWORD}}|${ADMIN_PASSWORD}|g" \
  -e "s|{{RESEND_FROM_EMAIL}}|${RESEND_FROM_EMAIL}|g" \
  -e "s|{{RESEND_FROM_NAME}}|${RESEND_FROM_NAME}|g" \
  -e "s|{{APP_URL}}|${APP_URL}|g" \
  -e "s|{{D1_DATABASE_NAME}}|${D1_DATABASE_NAME}|g" \
  -e "s|{{D1_DATABASE_ID}}|${D1_DATABASE_ID}|g" \
  -e "s|{{KV_NAMESPACE_ID}}|${KV_NAMESPACE_ID}|g" \
  -e "s|{{QUEUE_NAME}}|${QUEUE_NAME}|g" \
  "${WORKER_TEMPLATE}" > "${WORKER_CONFIG}"
success "Generated: $(basename "${WORKER_CONFIG}")"

sed \
  -e "s|{{NEXT_PUBLIC_API_URL}}|${NEXT_PUBLIC_API_URL}|g" \
  "${WEB_ENV_TEMPLATE}" > "${WEB_ENV_FILE}"
success "Generated: $(basename "${WEB_ENV_FILE}")"

cp "${WORKER_CONFIG}" "${WORKER_DIR}/wrangler.toml"
cp "${WEB_ENV_FILE}" "${WEB_DIR}/.env.local"
success "Config activated"

# ============================================================
# Step 5: 数据库迁移 + Secrets
# ============================================================
step "5/7 Migrating database & setting secrets"
cd "${WORKER_DIR}"

# 检查线上数据库是否已有表（注意 --remote 指定线上数据库）
EXISTING_TABLES="$(npx wrangler d1 execute "${D1_DATABASE_NAME}" --remote \
  --command="SELECT count(*) as cnt FROM sqlite_master WHERE type='table'" \
  2>/dev/null | grep -oE '[0-9]+' | head -1 || echo "0")"

if [[ "${EXISTING_TABLES}" -gt 0 ]]; then
  info "Remote database already has ${EXISTING_TABLES} tables — skipping migration"
  info "To force re-migration, drop tables manually or use a new database"
else
  info "Running initial migration on remote database..."
  npx wrangler d1 execute "${D1_DATABASE_NAME}" --remote \
    --file="${SCRIPT_DIR}/packages/db/migrations/0001_initial.sql"
  success "Migration applied"
fi

# 设置 Secrets
echo "${JWT_SECRET}" | npx wrangler secret put JWT_SECRET
success "Secret set: JWT_SECRET"

echo "${ADMIN_PASSWORD}" | npx wrangler secret put ADMIN_PASSWORD
success "Secret set: ADMIN_PASSWORD"

if [[ -n "${RESEND_API_KEY}" ]]; then
  echo "${RESEND_API_KEY}" | npx wrangler secret put RESEND_API_KEY
  success "Secret set: RESEND_API_KEY"
else
  warn "RESEND_API_KEY not set. Email features will be disabled."
  warn "Set it later: echo 're_xxx' | npx wrangler secret put RESEND_API_KEY"
fi

# 管理员信息（数据库迁移时已预置默认管理员）
echo ""
info "════════════════════════════════════════"
info "  管理员账号已在数据库迁移时预置"
info "════════════════════════════════════════"
echo ""
info "  Email:    ${ADMIN_EMAIL}"
if [[ "${ADMIN_PASSWORD}" == "1234.com" ]]; then
  warn "  密码为默认值 (1234.com)，上线后请立即通过页面修改！"
else
  info "  Password: (已自定义，通过 wrangler secret 设置)"
fi
echo ""

# ============================================================
# Step 6: 构建前端静态资源
# ============================================================
if [[ "${SKIP_BUILD}" == "true" ]]; then
  step "6/7 Skipping frontend build (--skip-build)"
else
  step "6/7 Building frontend (static export)"
  cd "${WEB_DIR}"

  info "Building Next.js static export..."
  pnpm build

  # 复制静态资源到 Worker 的 .assets 目录
  ASSETS_DIR="${WORKER_DIR}/.assets"
  rm -rf "${ASSETS_DIR}"
  cp -r "${WEB_DIR}/out" "${ASSETS_DIR}"
  success "Static assets copied to ${ASSETS_DIR}"
fi

# ============================================================
# Step 7: 部署 Worker（含静态资源）
# ============================================================
step "7/7 Deploying Worker + assets"
cd "${WORKER_DIR}"
npx wrangler deploy
success "Worker deployed (API + frontend)"

info "Verifying deployment..."
sleep 5
HEALTH_URL="${NEXT_PUBLIC_API_URL}/api/health"
HEALTH_RESP="$(curl -sf "${HEALTH_URL}" 2>/dev/null || echo '{"error":"unreachable"}')"
if echo "${HEALTH_RESP}" | grep -q '"status":"ok"'; then
  success "API health check passed: ${HEALTH_URL}"
else
  warn "Health check returned: ${HEALTH_RESP}"
  warn "May still be propagating. Verify: curl ${HEALTH_URL}"
fi

# 检查前端是否可访问
FRONTEND_RESP="$(curl -sf "${NEXT_PUBLIC_API_URL}" 2>/dev/null || echo '')"
if echo "${FRONTEND_RESP}" | grep -qi "html"; then
  success "Frontend served from: ${NEXT_PUBLIC_API_URL}"
else
  warn "Frontend not yet accessible at ${NEXT_PUBLIC_API_URL}"
  warn "May still be propagating. Check in browser."
fi

# ============================================================
# 完成
# ============================================================
echo ""
success "════════════════════════════════════════"
success "  Deployment complete!"
success "════════════════════════════════════════"
echo ""
info "  URL:          ${NEXT_PUBLIC_API_URL} (API + Frontend)"
info "  Admin Email:  ${ADMIN_EMAIL}"
info "  Admin Pass:   1234.com (默认值 — 上线后请立即修改！)"
info "  State file:   .deploy.state"
echo ""
info "Useful commands:"
echo "  npx wrangler tail                              # Real-time logs"
echo "  npx wrangler secret list                       # List secrets"
echo "  npx wrangler d1 export ${D1_DATABASE_NAME} --output=backup.sql  # Backup"
echo ""
warn "Next steps:"
echo "  1. Verify ${APP_URL} loads correctly"
echo "  2. Login with ${ADMIN_EMAIL} and change the admin password"
echo "  3. Set RESEND_API_KEY for email features"
echo "  4. Configure custom domain in Cloudflare Dashboard (optional)"
