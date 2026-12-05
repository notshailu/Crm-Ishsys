import mongoose from 'mongoose';

const integrationSettingSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      enum: ['meta', 'whatsapp', 'capi'],
      required: true,
      unique: true,
    },
    metaAppId: { type: String, default: '' },
    metaAppSecret: { type: String, default: '' },
    metaAccessToken: { type: String, default: '' },
    tokenExpiresAt: { type: Date, default: null },
    metaBusinessId: { type: String, default: '' },
    metaBusinessName: { type: String, default: '' },
    facebookPageId: { type: String, default: '' },
    facebookPageName: { type: String, default: '' },
    adAccountId: { type: String, default: '' },
    adAccountName: { type: String, default: '' },

    whatsappBusinessAccountId: { type: String, default: '' },
    whatsappPhoneNumberId: { type: String, default: '' },
    whatsappAccessToken: { type: String, default: '' },
    webhookVerifyToken: { type: String, default: '' },

    pixelId: { type: String, default: '' },
    capiAccessToken: { type: String, default: '' },
    capiEnabled: { type: Boolean, default: false },

    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const IntegrationSetting = mongoose.model('IntegrationSetting', integrationSettingSchema);
export default IntegrationSetting;
