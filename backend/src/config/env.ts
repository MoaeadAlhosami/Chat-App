import 'dotenv/config';
export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '4000', 10),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',

  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',

  upstashRestUrl: process.env.UPSTASH_REDIS_REST_URL || '',
  upstashRestToken: process.env.UPSTASH_REDIS_REST_TOKEN || '',

  fileStorageLocalDir: process.env.FILE_STORAGE_LOCAL_DIR || 'uploads'
};
