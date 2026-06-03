import bcrypt from 'bcryptjs';

/**
 * 对密码进行 bcrypt hash
 * @param password 明文密码
 * @param rounds salt rounds，默认 10
 */
export async function hashPassword(password: string, rounds: number = 10): Promise<string> {
  return bcrypt.hash(password, rounds);
}

/**
 * 校验密码
 * @param password 明文密码
 * @param hash 存储的 hash
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * 生成 6 位数字验证码
 */
export function generateVerificationCode(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return (arr[0] % 1000000).toString().padStart(6, '0');
}

/**
 * 生成随机 token (32 字符 hex)
 */
export function generateToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * 生成 token 的 SHA-256 hash（用于 KV 黑名单键）
 */
export async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 生成密码重置 token 的 hash
 */
export async function hashResetToken(token: string): Promise<string> {
  return hashToken(token);
}
