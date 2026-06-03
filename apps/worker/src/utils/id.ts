/**
 * 生成 32 字符小写 hex ID
 * 使用 crypto.randomUUID() 并去掉横线
 */
export function generateId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}
