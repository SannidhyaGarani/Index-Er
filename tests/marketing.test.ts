import { describe, expect, it } from 'vitest';
import { aggregateRevenueBySource, computeCampaignMetrics } from '../api/_lib/modules/marketing';

describe('Marketing & BD ROI helpers', () => {
  it('computes cost per lead, conversion rate and ROI accurately', () => {
    const m = computeCampaignMetrics({ budget: 50000, leadsCount: 200, convertedCount: 40, revenueGenerated: 200000 });
    expect(m).toEqual({ costPerLead: 250, conversionRatePct: 20, roiPct: 300 });
  });

  it('aggregates converted revenue strictly by lead source', () => {
    const rev = aggregateRevenueBySource([
      { source: 'Google Ads', stage: 'converted', estimatedRevenue: 45000 },
      { source: 'Google Ads', stage: 'lost', estimatedRevenue: 15000 },
      { source: 'Health Camp', stage: 'converted', estimatedRevenue: 12000 },
      { source: 'Google Ads', stage: 'converted', estimatedRevenue: 5000 }
    ]);
    expect(rev).toEqual({ 'Google Ads': 50000, 'Health Camp': 12000 });
  });
});
