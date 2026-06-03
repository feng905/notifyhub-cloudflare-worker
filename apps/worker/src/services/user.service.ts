import type { AppEnv } from '../types/env';
import { ErrorCodes } from '@notifyhub/shared';
import { hashPassword, comparePassword } from '../utils/crypto';

/**
 * 用户服务
 */
export const UserService = {
  /**
   * 获取用户信息
   */
  async getProfile(c: AppEnv['Bindings'], userId: string): Promise<{
    code: number;
    message: string;
    data?: Record<string, unknown>;
  }> {
    const user = await c.DB.prepare(
      'SELECT id, email, nickname, role, status, created_at, updated_at FROM users WHERE id = ?'
    )
      .bind(userId)
      .first<{ id: string; email: string; nickname: string; role: string; status: string; created_at: string; updated_at: string }>();

    if (!user) {
      return { code: ErrorCodes.USER_NOT_FOUND, message: '用户不存在' };
    }

    return {
      code: ErrorCodes.SUCCESS,
      message: '获取成功',
      data: {
        id: user.id,
        email: user.email,
        nickname: user.nickname,
        role: user.role,
        status: user.status,
        createdAt: user.created_at,
        updatedAt: user.updated_at,
      },
    };
  },

  /**
   * 更新用户信息
   */
  async updateProfile(
    c: AppEnv['Bindings'],
    userId: string,
    data: { nickname?: string; oldPassword?: string; newPassword?: string }
  ): Promise<{ code: number; message: string; data?: Record<string, unknown> }> {
    // 如果需要修改密码
    if (data.oldPassword && data.newPassword) {
      const user = await c.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
        .bind(userId)
        .first<{ password_hash: string }>();

      if (!user) {
        return { code: ErrorCodes.USER_NOT_FOUND, message: '用户不存在' };
      }

      const valid = await comparePassword(data.oldPassword, user.password_hash);
      if (!valid) {
        return { code: ErrorCodes.WRONG_PASSWORD, message: '原密码错误' };
      }

      const newHash = await hashPassword(data.newPassword);
      await c.DB.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(newHash, userId)
        .run();
    }

    // 更新昵称
    if (data.nickname !== undefined) {
      await c.DB.prepare("UPDATE users SET nickname = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(data.nickname, userId)
        .run();
    }

    // 返回更新后的用户信息
    return this.getProfile(c, userId);
  },
};
