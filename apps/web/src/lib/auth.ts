import api from '@/lib/api';
import type { User } from '@/types';

/** 用户登录 */
export async function login(email: string, password: string): Promise<User> {
  const res = await api.post('/api/auth/login', { email, password });
  return res.data.data;
}

/** 用户注册 */
export async function register(
  email: string,
  password: string,
  code: string,
  nickname?: string
): Promise<User> {
  const res = await api.post('/api/auth/register', { email, password, code, nickname });
  return res.data.data;
}

/** 发送验证码 */
export async function sendCode(email: string, type: 'register' | 'reset_password'): Promise<void> {
  await api.post('/api/auth/send-code', { email, type });
}

/** 忘记密码 - 发送重置邮件 */
export async function forgotPassword(email: string): Promise<void> {
  await api.post('/api/auth/forgot-password', { email });
}

/** 重置密码 */
export async function resetPassword(token: string, password: string): Promise<void> {
  await api.post('/api/auth/reset-password', { token, password });
}

/** 获取当前用户 */
export async function getCurrentUser(): Promise<User> {
  const res = await api.get('/api/me');
  return res.data.data;
}

/** 更新个人资料 */
export async function updateProfile(data: {
  nickname?: string;
  oldPassword?: string;
  newPassword?: string;
}): Promise<User> {
  const res = await api.put('/api/me', data);
  return res.data.data;
}
