import { describe, expect, it } from 'vitest';
import { planFeatureLines, planQuotaLines } from '../src/config/planMarketing';
import { resolveStandalonePage } from '../src/views/Public/standalonePage';

describe('plan cards only promise what the plan includes', () => {
  const quotas = { maxUsers: 3, maxEmployees: 15, maxDevices: 1 };

  it('hides employee and device quotas when the modules are not in the plan', () => {
    expect(planQuotaLines({ features: ['core', 'invoices'], ...quotas })).toEqual(['حتى 3 مستخدمين']);
  });
  it('shows them when the modules are included', () => {
    expect(planQuotaLines({ features: ['core', 'hr', 'zkteco'], ...quotas })).toEqual([
      'حتى 3 مستخدمين',
      'حتى 15 موظفاً في الموارد البشرية',
      'جهاز بصمة واحد',
    ]);
  });
  it('does not advertise keys that unlock nothing', () => {
    expect(planFeatureLines({ features: ['core', 'customers', 'reports', 'executive_reports'] })).toEqual(['التقارير']);
  });
});

describe('resolveStandalonePage', () => {
  it('reads recovery tokens from the hash and legal pages from the query', () => {
    expect(resolveStandalonePage({ search: '', hash: '#reset=abc_-1' })).toEqual({ kind: 'reset', token: 'abc_-1' });
    expect(resolveStandalonePage({ search: '?page=terms', hash: '' })).toEqual({ kind: 'legal', page: 'terms' });
  });
  it('ignores everything else, including landing anchors', () => {
    expect(resolveStandalonePage({ search: '', hash: '#pricing' })).toBeNull();
    expect(resolveStandalonePage({ search: '?page=x', hash: '#reset=' })).toBeNull();
  });
});
