/**
 * Cloudflare Workers Bindings 类型定义
 */
export type Bindings = {
  ASSETS: Fetcher;
  DB: D1Database;
  KV: KVNamespace;
  NOTIFICATION_QUEUE: Queue;
  JWT_SECRET: string;
  ADMIN_EMAIL: string;
  ADMIN_PASSWORD: string;
  RESEND_API_KEY: string;
  RESEND_FROM_EMAIL: string;
  RESEND_FROM_NAME: string;
  APP_URL: string;
};

export type Variables = {
  user: {
    sub: string;
    email: string;
    role: 'admin' | 'user';
  };
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: Variables;
};
