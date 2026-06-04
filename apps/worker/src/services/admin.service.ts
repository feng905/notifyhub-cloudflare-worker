import type { AppEnv } from '../types/env';
import { ErrorCodes, safeJsonParse, maskSecret } from '@notifyhub/shared';
import { hashPassword } from '../utils/crypto';
import { generateId } from '../utils/id';

/**
 * 管理员服务
 */
export const AdminService = {
  /**
   * 初始化默认管理员
   * Worker 启动时调用
   */
  async initAdmin(c: AppEnv['Bindings']): Promise<void> {
    try {
      // 查询是否存在 admin 角色用户
      const admin = await c.DB.prepare("SELECT id FROM users WHERE role = 'admin'")
        .first();

      if (!admin) {
        // 创建默认管理员
        const id = generateId();
        const passwordHash = await hashPassword(c.ADMIN_PASSWORD);

        await c.DB.prepare(
          `INSERT INTO users (id, email, password_hash, nickname, role, status, created_at, updated_at)
           VALUES (?, ?, ?, '管理员', 'admin', 'active', datetime('now'), datetime('now'))`
        )
          .bind(id, c.ADMIN_EMAIL, passwordHash)
          .run();

        // 同步管理员邮箱到 system_settings 表
        await c.DB.prepare(
          "INSERT OR REPLACE INTO system_settings (key, value, description, updated_at) VALUES (?, ?, ?, datetime('now'))"
        )
          .bind('admin_email', c.ADMIN_EMAIL, '管理员邮箱（Worker 启动时同步）')
          .run();

        console.log(`默认管理员已创建: ${c.ADMIN_EMAIL}`);
      }
    } catch (err) {
      console.error('初始化管理员失败:', err);
    }
  },

  /**
   * 创建用户
   */
  async createUser(
    c: AppEnv['Bindings'],
    data: { email: string; password: string; nickname?: string; role?: string }
  ): Promise<{ code: number; message: string; data?: { id: string } }> {
    // 检查邮箱是否已存在
    const existing = await c.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(data.email)
      .first();

    if (existing) {
      return { code: ErrorCodes.EMAIL_ALREADY_EXISTS, message: '该邮箱已被注册' };
    }

    const id = generateId();
    const passwordHash = await hashPassword(data.password);
    const nickname = data.nickname || data.email.split('@')[0];
    const role = data.role || 'user';

    await c.DB.prepare(
      `INSERT INTO users (id, email, password_hash, nickname, role, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))`
    )
      .bind(id, data.email, passwordHash, nickname, role)
      .run();

    return { code: ErrorCodes.SUCCESS, message: '创建成功', data: { id } };
  },

  /**
   * 获取用户列表（分页）
   */
  async listUsers(
    c: AppEnv['Bindings'],
    options: { page?: number; pageSize?: number; search?: string; role?: string; status?: string }
  ): Promise<{
    code: number;
    message: string;
    data?: { items: Record<string, unknown>[]; total: number; page: number; pageSize: number };
  }> {
    const page = Math.max(options.page || 1, 1);
    const pageSize = Math.min(Math.max(options.pageSize || 20, 1), 100);
    const offset = (page - 1) * pageSize;

    let whereClause = '';
    const params: unknown[] = [];
    const conditions: string[] = [];

    if (options.search) {
      conditions.push('(email LIKE ? OR nickname LIKE ?)');
      params.push(`%${options.search}%`, `%${options.search}%`);
    }
    if (options.role) {
      conditions.push('role = ?');
      params.push(options.role);
    }
    if (options.status) {
      conditions.push('status = ?');
      params.push(options.status);
    }

    if (conditions.length > 0) {
      whereClause = 'WHERE ' + conditions.join(' AND ');
    }

    // 获取总数
    const countResult = await c.DB.prepare(
      `SELECT COUNT(*) as total FROM users ${whereClause}`
    )
      .bind(...params)
      .first<{ total: number }>();

    const total = countResult?.total || 0;

    // 获取分页数据
    const results = await c.DB.prepare(
      `SELECT id, email, nickname, role, status, created_at, updated_at
       FROM users ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`
    )
      .bind(...params, pageSize, offset)
      .all();

    const items = (results.results || []).map((row: Record<string, unknown>) => ({
      id: row.id,
      email: row.email,
      nickname: row.nickname,
      role: row.role,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    return {
      code: ErrorCodes.SUCCESS,
      message: '获取成功',
      data: { items, total, page, pageSize },
    };
  },

  /**
   * 修改用户信息（角色/状态/重置密码）
   */
  async updateUser(
    c: AppEnv['Bindings'],
    userId: string,
    data: { role?: string; status?: string; newPassword?: string }
  ): Promise<{ code: number; message: string }> {
    const user = await c.DB.prepare('SELECT id FROM users WHERE id = ?')
      .bind(userId)
      .first();

    if (!user) {
      return { code: ErrorCodes.USER_NOT_FOUND, message: '用户不存在' };
    }

    const updates: string[] = [];
    const params: unknown[] = [];

    if (data.role !== undefined) {
      updates.push('role = ?');
      params.push(data.role);
    }
    if (data.status !== undefined) {
      updates.push('status = ?');
      params.push(data.status);
    }
    if (data.newPassword) {
      const passwordHash = await hashPassword(data.newPassword);
      updates.push('password_hash = ?');
      params.push(passwordHash);
    }

    if (updates.length === 0) {
      return { code: ErrorCodes.SUCCESS, message: '无更新' };
    }

    updates.push("updated_at = datetime('now')");
    params.push(userId);

    await c.DB.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`)
      .bind(...params)
      .run();

    return { code: ErrorCodes.SUCCESS, message: '更新成功' };
  },

  /**
   * 获取公开设置（无需鉴权）
   */
  async getPublicSettings(c: AppEnv['Bindings']): Promise<{
    code: number;
    message: string;
    data?: Record<string, string>;
  }> {
    const keys = ['allow_registration'];
    const results = await c.DB.prepare(
      `SELECT key, value FROM system_settings WHERE key IN (${keys.map(() => '?').join(', ')})`
    )
      .bind(...keys)
      .all<{ key: string; value: string }>();

    const settings: Record<string, string> = {};
    for (const row of results.results || []) {
      settings[row.key] = row.value;
    }

    return { code: ErrorCodes.SUCCESS, message: '获取成功', data: settings };
  },

  /**
   * 获取系统设置
   */
  async getSettings(c: AppEnv['Bindings']): Promise<{
    code: number;
    message: string;
    data?: Record<string, string>;
  }> {
    const results = await c.DB.prepare('SELECT key, value FROM system_settings')
      .all<{ key: string; value: string }>();

    const settings: Record<string, string> = {};
    for (const row of results.results || []) {
      // 敏感值脱敏
      let value = row.value;
      if (row.key === 'resend_api_key' && value) {
        value = maskSecret(value, 4);
      }
      settings[row.key] = value;
    }

    return { code: ErrorCodes.SUCCESS, message: '获取成功', data: settings };
  },

  /**
   * 更新系统设置
   */
  async updateSettings(
    c: AppEnv['Bindings'],
    settings: Record<string, string>
  ): Promise<{ code: number; message: string }> {
    for (const [key, value] of Object.entries(settings)) {
      // 传入 *** 表示保持原值
      if (value === '***') continue;

      await c.DB.prepare(
        "UPDATE system_settings SET value = ?, updated_at = datetime('now') WHERE key = ?"
      )
        .bind(value, key)
        .run();
    }

    return { code: ErrorCodes.SUCCESS, message: '设置已更新' };
  },

  /**
   * 获取审计日志（分页）
   */
  async getAuditLogs(
    c: AppEnv['Bindings'],
    options: { page?: number; pageSize?: number; userId?: string; action?: string; resourceType?: string }
  ): Promise<{
    code: number;
    message: string;
    data?: { items: Record<string, unknown>[]; total: number; page: number; pageSize: number };
  }> {
    const page = Math.max(options.page || 1, 1);
    const pageSize = Math.min(Math.max(options.pageSize || 20, 1), 100);
    const offset = (page - 1) * pageSize;

    let whereClause = '';
    const params: unknown[] = [];
    const conditions: string[] = [];

    if (options.userId) {
      conditions.push('user_id = ?');
      params.push(options.userId);
    }
    if (options.action) {
      conditions.push('action LIKE ?');
      params.push(`%${options.action}%`);
    }
    if (options.resourceType) {
      conditions.push('resource_type = ?');
      params.push(options.resourceType);
    }

    if (conditions.length > 0) {
      whereClause = 'WHERE ' + conditions.join(' AND ');
    }

    // 获取总数
    const countResult = await c.DB.prepare(
      `SELECT COUNT(*) as total FROM audit_logs ${whereClause}`
    )
      .bind(...params)
      .first<{ total: number }>();

    const total = countResult?.total || 0;

    // 获取分页数据（LEFT JOIN users 获取 email）
    const results = await c.DB.prepare(
      `SELECT a.id, a.user_id, u.email as user_email, a.action, a.resource_type, a.resource_id, a.detail, a.ip_address, a.user_agent, a.created_at
       FROM audit_logs a LEFT JOIN users u ON a.user_id = u.id ${whereClause} ORDER BY a.created_at DESC LIMIT ? OFFSET ?`
    )
      .bind(...params, pageSize, offset)
      .all();

    const items = (results.results || []).map((row: Record<string, unknown>) => ({
      id: row.id,
      userId: row.user_id,
      userEmail: row.user_email || null,
      action: row.action,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      detail: row.detail ? safeJsonParse(row.detail as string) : null,
      ipAddress: row.ip_address,
      userAgent: row.user_agent,
      createdAt: row.created_at,
    }));

    return {
      code: ErrorCodes.SUCCESS,
      message: '获取成功',
      data: { items, total, page, pageSize },
    };
  },
};
