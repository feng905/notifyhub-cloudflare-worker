import type { ApiResponse } from '@notifyhub/shared';
import { ErrorCodes } from '@notifyhub/shared';

/**
 * 统一成功响应
 */
export function success<T>(data: T, message: string = '操作成功'): ApiResponse<T> {
  return {
    code: ErrorCodes.SUCCESS,
    data,
    message,
  };
}

/**
 * 统一错误响应
 */
export function error(code: number, message: string): ApiResponse<null> {
  return {
    code,
    data: null,
    message,
  };
}

/**
 * 分页成功响应
 */
export function paginated<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number,
  message: string = '操作成功',
): ApiResponse<{
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}> {
  return {
    code: ErrorCodes.SUCCESS,
    data: { items, total, page, pageSize },
    message,
  };
}
