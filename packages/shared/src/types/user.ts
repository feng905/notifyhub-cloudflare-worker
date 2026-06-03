/** 用户角色 */
export type UserRole = 'admin' | 'user';

/** 用户状态 */
export type UserStatus = 'active' | 'disabled';

/** 用户信息（不含密码） */
export interface User {
  id: string;
  email: string;
  nickname: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

/** 用户个人资料（API 响应用） */
export interface UserProfile {
  id: string;
  email: string;
  nickname: string;
  role: UserRole;
  status: UserStatus;
}

/** 更新用户请求 */
export interface UserUpdateInput {
  nickname?: string;
  oldPassword?: string;
  newPassword?: string;
}
