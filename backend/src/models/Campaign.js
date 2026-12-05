import mongoose from 'mongoose';

const campaignSchema = new mongoose.Schema(
  {
    metaCampaignId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    adAccountId: {
      type: String,
      default: '',
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      default: 'UNKNOWN',
    },
    objective: {
      type: String,
      default: '',
    },
    insights: {
      spend: { type: Number, default: 0 },
      impressions: { type: Number, default: 0 },
      reach: { type: Number, default: 0 },
      clicks: { type: Number, default: 0 },
      leads: { type: Number, default: 0 },
      cpl: { type: Number, default: 0 },
    },
    adSets: [
      {
        metaAdSetId: String,
        name: String,
        status: String,
      },
    ],
    ads: [
      {
        metaAdId: String,
        metaAdSetId: String,
        name: String,
        status: String,
      },
    ],
    lastSyncedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

const Campaign = mongoose.model('Campaign', campaignSchema);
export default Campaign;
