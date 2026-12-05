import dotenv from 'dotenv';

dotenv.config();

const env = {
  port: Number(process.env.PORT) || 5001,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ishsys_crm',
  jwtSecret: process.env.JWT_SECRET || 'ishsys-crm-dev-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  metaGraphVersion: process.env.META_GRAPH_VERSION || 'v21.0',
  metaAppId: process.env.META_APP_ID || '',
  metaAppSecret: process.env.META_APP_SECRET || '',
  metaVerifyToken: process.env.META_VERIFY_TOKEN || '',
  whatsappAccessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
  whatsappBusinessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '',
  metaPixelId: process.env.META_PIXEL_ID || '',
  metaCapiAccessToken: process.env.META_CAPI_ACCESS_TOKEN || '',
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'ishsys-crm-dev-secret-change-in-production') {
  throw new Error('JWT_SECRET must be set in production');
}

export default env;
