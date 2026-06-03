/**
 * 共享工具函数
 */

/** 安全地解析 JSON，失败返回 null */
export function safeJsonParse<T = unknown>(str: string | null | undefined): T | null {
  if (!str) return null;
  try {
    return JSON.parse(str) as T;
  } catch {
    return null;
  }
}

/** 将布尔值转换为 D1 存储的 INTEGER (0/1) */
export function boolToInt(value: boolean): number {
  return value ? 1 : 0;
}

/** 将 D1 的 INTEGER 转换为布尔值 */
export function intToBool(value: number | boolean | null | undefined): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  return false;
}

/** 生成当前 UTC 时间的 ISO 8601 字符串 */
export function utcNow(): string {
  return new Date().toISOString();
}

/** 掩码敏感字符串，只显示后 N 位 */
export function maskSecret(value: string | undefined | null, visibleChars: number = 4): string {
  if (!value) return '';
  if (value.length <= visibleChars) return value;
  return '*'.repeat(value.length - visibleChars) + value.slice(-visibleChars);
}
