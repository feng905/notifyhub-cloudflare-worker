import type { AppEnv } from '../types/env';
import { ErrorCodes } from '@notifyhub/shared';
import { hashPassword, comparePassword, generateVerificationCode, generateToken, hashResetToken, hashToken } from '../utils/crypto';
import { generateId } from '../utils/id';
import { sendEmail } from './email.service';
import { sign } from 'hono/jwt';

/**
 * 认证服务
 */
export const AuthService = {
  /**
   * 发送验证码
   */
  async sendCode(c: AppEnv['Bindings'], email: string, type: 'register' | 'reset_password'): Promise<{ code: number; message: string }> {
    // 检查 KV 限流
    const rateLimitKey = `rate_limit:send_code:${email}:${type}`;
    const rateLimited = await c.KV.get(rateLimitKey);
    if (rateLimited) {
      return { code: ErrorCodes.RATE_LIMITED, message: '发送过于频繁，请60秒后重试' };
    }

    // 根据类型检查邮箱
    if (type === 'register') {
      const existing = await c.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
      if (existing) {
        return { code: ErrorCodes.EMAIL_ALREADY_EXISTS, message: '该邮箱已注册' };
      }
    } else if (type === 'reset_password') {
      const existing = await c.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
      if (!existing) {
        // 防枚举：不暴露邮箱是否存在
        return { code: ErrorCodes.SUCCESS, message: '验证码已发送' };
      }
    }

    // 检查是否允许注册
    if (type === 'register') {
      const setting = await c.DB.prepare("SELECT value FROM system_settings WHERE key = 'allow_registration'").first();
      if (setting && setting.value === 'false') {
        return { code: ErrorCodes.REGISTRATION_DISABLED, message: '暂不允许新用户注册' };
      }
    }

    // 生成验证码
    const code = generateVerificationCode();
    const verificationKey = `verification_code:${email}:${type}`;

    // 存入 KV（300s TTL）
    await c.KV.put(verificationKey, code, { expirationTtl: 300 });

    // 存入 D1
    const id = generateId();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    await c.DB.prepare(
      `INSERT INTO email_verification_codes (id, email, code, type, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))`
    )
      .bind(id, email, code, type, expiresAt)
      .run();

    // 发送邮件
    const emailResult = await sendEmail(c, {
      to: email,
      subject: type === 'register' ? '注册验证码' : '重置密码验证码',
      content: `您的验证码是: ${code}，5分钟内有效。`,
    });

    if (!emailResult.success) {
      return { code: ErrorCodes.EMAIL_SEND_FAILED, message: emailResult.error || '邮件发送失败' };
    }

    // 设置 KV 限流键（60s TTL）
    await c.KV.put(rateLimitKey, '1', { expirationTtl: 60 });

    return { code: ErrorCodes.SUCCESS, message: '验证码已发送' };
  },

  /**
   * 注册
   */
  async register(
    c: AppEnv['Bindings'],
    email: string,
    password: string,
    code: string
  ): Promise<{ code: number; message: string; data?: Record<string, unknown> }> {
    // 检查是否允许注册
    const setting = await c.DB.prepare("SELECT value FROM system_settings WHERE key = 'allow_registration'").first();
    if (setting && setting.value === 'false') {
      return { code: ErrorCodes.REGISTRATION_DISABLED, message: '暂不允许新用户注册' };
    }

    // 检查邮箱是否已注册
    const existing = await c.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (existing) {
      return { code: ErrorCodes.EMAIL_ALREADY_EXISTS, message: '该邮箱已注册' };
    }

    // 验证码校验
    const verificationKey = `verification_code:${email}:register`;
    const storedCode = await c.KV.get(verificationKey);
    if (!storedCode || storedCode !== code) {
      return { code: ErrorCodes.VERIFICATION_CODE_ERROR, message: '验证码错误' };
    }

    // 删除已使用的验证码
    await c.KV.delete(verificationKey);

    // bcrypt hash 密码
    const passwordHash = await hashPassword(password);

    // 创建用户
    const id = generateId();
    await c.DB.prepare(
      `INSERT INTO users (id, email, password_hash, nickname, role, status, created_at, updated_at)
       VALUES (?, ?, ?, '', 'user', 'active', datetime('now'), datetime('now'))`
    )
      .bind(id, email, passwordHash)
      .run();

    return {
      code: ErrorCodes.SUCCESS,
      message: '注册成功',
      data: {
        id,
        email,
        role: 'user',
        status: 'active',
      },
    };
  },

  /**
   * 登录
   */
  async login(
    c: AppEnv['Bindings'],
    email: string,
    password: string
  ): Promise<{
    code: number;
    message: string;
    data?: Record<string, unknown>;
    token?: string;
  }> {
    // 查询用户
    const user = await c.DB.prepare('SELECT id, email, password_hash, nickname, role, status FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string; email: string; password_hash: string; nickname: string; role: string; status: string }>();

    if (!user) {
      return { code: ErrorCodes.WRONG_PASSWORD, message: '邮箱或密码错误' };
    }

    // 校验密码
    const valid = await comparePassword(password, user.password_hash);
    if (!valid) {
      return { code: ErrorCodes.WRONG_PASSWORD, message: '邮箱或密码错误' };
    }

    // 检查状态
    if (user.status === 'disabled') {
      return { code: ErrorCodes.USER_DISABLED, message: '账户已被禁用' };
    }

    // 生成 JWT
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + 15 * 60, // 15 分钟有效
    };
    const token = await sign(payload, c.JWT_SECRET, 'HS256');

    return {
      code: ErrorCodes.SUCCESS,
      message: '登录成功',
      data: {
        id: user.id,
        email: user.email,
        nickname: user.nickname,
        role: user.role,
        status: user.status,
      },
      token,
    };
  },

  /**
   * 登出
   */
  async logout(c: AppEnv['Bindings'], token: string): Promise<{ code: number; message: string }> {
    try {
      // 验证 JWT 获取 payload
      const { verify } = await import('hono/jwt');
      const payload = await verify(token, c.JWT_SECRET, 'HS256');

      // 计算 token hash 并加入 KV 黑名单
      const tokenHash = await hashToken(token);

      // TTL = token 剩余有效期
      const exp = (payload as { exp: number }).exp;
      const now = Math.floor(Date.now() / 1000);
      const ttl = Math.max(exp - now, 0);

      if (ttl > 0) {
        await c.KV.put(`token_blacklist:${tokenHash}`, '1', { expirationTtl: ttl });
      }

      return { code: ErrorCodes.SUCCESS, message: '登出成功' };
    } catch {
      // token 无效也返回成功（幂等）
      return { code: ErrorCodes.SUCCESS, message: '登出成功' };
    }
  },

  /**
   * 忘记密码 - 发送重置链接
   */
  async forgotPassword(
    c: AppEnv['Bindings'],
    email: string
  ): Promise<{ code: number; message: string }> {
    // 查询用户（无论是否存在均返回成功，防枚举）
    const user = await c.DB.prepare('SELECT id, email FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string; email: string }>();

    if (!user) {
      // 静默返回成功
      return { code: ErrorCodes.SUCCESS, message: '如果该邮箱已注册，重置链接已发送' };
    }

    // 生成随机 reset token
    const token = generateToken();
    const tokenHash = await hashResetToken(token);
    const id = generateId();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 小时有效

    await c.DB.prepare(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, datetime('now'))`
    )
      .bind(id, user.id, tokenHash, expiresAt)
      .run();

    // 发送重置链接
    const resetUrl = `${c.APP_URL}/auth/reset-password?token=${token}`;
    await sendEmail(c, {
      to: email,
      subject: '重置密码',
      content: `请点击以下链接重置密码: ${resetUrl}\n此链接1小时内有效。`,
    });

    return { code: ErrorCodes.SUCCESS, message: '如果该邮箱已注册，重置链接已发送' };
  },

  /**
   * 重置密码
   */
  async resetPassword(
    c: AppEnv['Bindings'],
    token: string,
    newPassword: string
  ): Promise<{ code: number; message: string }> {
    // 计算 token hash
    const tokenHash = await hashResetToken(token);

    // 查找匹配且未过期未使用的记录
    const resetRecord = await c.DB.prepare(
      `SELECT id, user_id FROM password_reset_tokens
       WHERE token_hash = ? AND expires_at > datetime('now') AND used_at IS NULL`
    )
      .bind(tokenHash)
      .first<{ id: string; user_id: string }>();

    if (!resetRecord) {
      return { code: ErrorCodes.RESET_TOKEN_INVALID, message: '重置令牌无效或已过期' };
    }

    // bcrypt hash 新密码
    const passwordHash = await hashPassword(newPassword);

    // 更新用户密码
    await c.DB.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?")
      .bind(passwordHash, resetRecord.user_id)
      .run();

    // 标记 token 已使用
    await c.DB.prepare("UPDATE password_reset_tokens SET used_at = datetime('now') WHERE id = ?")
      .bind(resetRecord.id)
      .run();

    return { code: ErrorCodes.SUCCESS, message: '密码重置成功' };
  },
};
