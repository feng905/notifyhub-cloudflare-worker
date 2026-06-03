-- ============================================================
-- NotifyHub 初始数据库迁移（幂等）
-- ============================================================
--
-- 所有 DDL 使用 IF NOT EXISTS，确保重复执行安全。
-- DML 使用 INSERT OR IGNORE，避免重复插入。
--
-- 管理员账号:
--   默认管理员在迁移时预置: admin@example.com / 1234.com
--   Worker 启动时 initAdmin() 幂等检查，不会重复创建。
--   上线后请立即修改密码。
--
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  nickname TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

CREATE TABLE IF NOT EXISTS email_verification_codes (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  email TEXT NOT NULL,
  code TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('register', 'reset_password')),
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_verification_codes_email_type ON email_verification_codes(email, type);
CREATE INDEX IF NOT EXISTS idx_verification_codes_expires ON email_verification_codes(expires_at);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_reset_tokens_user ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_reset_tokens_hash ON password_reset_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_reset_tokens_expires ON password_reset_tokens(expires_at);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  description TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO system_settings (key, value, description) VALUES
  ('allow_registration', 'true', '是否允许新用户注册'),
  ('admin_email', 'admin@example.com', '管理员邮箱'),
  ('resend_api_key', '', 'Resend API Key'),
  ('resend_from_email', 'notify@notifyhub.dev', '发件人邮箱'),
  ('resend_from_name', 'NotifyHub', '发件人名称'),
  ('notification_retry_max', '3', '通知最大重试次数'),
  ('notification_retry_delay_ms', '300000', '重试间隔(毫秒)');

-- ============================================================
-- 预置默认管理员 (admin@example.com / 1234.com)
-- 上线后请立即修改密码！
-- ============================================================
INSERT OR IGNORE INTO users (id, email, password_hash, nickname, role, status, created_at, updated_at)
VALUES (
  '00000000000000000000000000000000',
  'admin@example.com',
  '$2b$10$tLLWUQNwygr5uw/HmTNiXOPf6tZPqxesrRwX5LjiKSCaOvfN4x3tO',
  '管理员',
  'admin',
  'active',
  datetime('now'),
  datetime('now')
);

CREATE TABLE IF NOT EXISTS notification_channels (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('wecom', 'dingtalk', 'feishu', 'ntfy')),
  config TEXT NOT NULL DEFAULT '{}',
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  last_test_at TEXT,
  last_test_result TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_channels_user ON notification_channels(user_id);
CREATE INDEX IF NOT EXISTS idx_channels_type ON notification_channels(type);
CREATE INDEX IF NOT EXISTS idx_channels_enabled ON notification_channels(enabled);

CREATE TABLE IF NOT EXISTS notification_tasks (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id TEXT NOT NULL REFERENCES notification_channels(id),
  name TEXT NOT NULL,
  content TEXT NOT NULL,
  schedule_type TEXT NOT NULL CHECK (schedule_type IN ('once', 'daily', 'weekly', 'monthly', 'quarterly', 'every_n_months', 'specific_months')),
  schedule_config TEXT NOT NULL DEFAULT '{}',
  cron_expression TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Shanghai',
  next_run_at TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tasks_user ON notification_tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_channel ON notification_tasks(channel_id);
CREATE INDEX IF NOT EXISTS idx_tasks_enabled_next_run ON notification_tasks(enabled, next_run_at);

CREATE TABLE IF NOT EXISTS notification_task_runs (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  task_id TEXT NOT NULL REFERENCES notification_tasks(id) ON DELETE CASCADE,
  channel_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'failed', 'retrying')),
  retry_count INTEGER NOT NULL DEFAULT 0,
  content TEXT NOT NULL,
  response TEXT,
  error TEXT,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_task_runs_task ON notification_task_runs(task_id);
CREATE INDEX IF NOT EXISTS idx_task_runs_status ON notification_task_runs(status);
CREATE INDEX IF NOT EXISTS idx_task_runs_created ON notification_task_runs(task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_runs_dedup ON notification_task_runs(task_id, created_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  detail TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
