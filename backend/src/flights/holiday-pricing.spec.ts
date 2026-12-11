import { holidayPricing } from './holiday-pricing';

describe('holidayPricing', () => {
  it('leaves a quiet date at the base fare', () => {
    expect(holidayPricing('2026-11-10', ['EG', 'AE'])).toEqual({ multiplier: 1 });
  });

  it('applies the New Year peak globally and across the year boundary', () => {
    expect(holidayPricing('2026-12-31', ['EG', 'AE'])).toEqual({
      multiplier: 1.45,
      label: 'New Year peak',
    });
    expect(holidayPricing('2027-01-03', ['FR', 'US']).label).toBe('New Year peak');
    expect(holidayPricing('2026-12-31').multiplier).toBe(1.45);
  });

  it('keeps Christmas and New Year as separate peaks without stacking them', () => {
    expect(holidayPricing('2026-12-25', ['GB', 'US'])).toEqual({
      multiplier: 1.38,
      label: 'Christmas peak',
    });
  });

  it('applies summer pricing to every route', () => {
    expect(holidayPricing('2026-07-20', ['JP', 'DE']).label).toBe('Summer peak');
  });

  it('applies Eid only when the route touches a relevant country', () => {
    expect(holidayPricing('2026-03-20', ['EG', 'AE'])).toEqual({
      multiplier: 1.3,
      label: 'Eid al-Fitr',
    });
    expect(holidayPricing('2026-03-20', ['US', 'GB'])).toEqual({ multiplier: 1 });
  });

  it('prices Egyptian religious and national holidays', () => {
    expect(holidayPricing('2026-01-07', ['EG', 'GB']).label).toBe('Coptic Christmas');
    expect(holidayPricing('2026-01-25', ['EG', 'AE']).label).toBe('Egypt Revolution Day');
    expect(holidayPricing('2026-04-13', ['EG', 'FR']).label).toBe('Sham El-Nessim');
    expect(holidayPricing('2026-03-10', ['EG', 'US']).label).toBe('Ramadan travel season');
    expect(holidayPricing('2026-10-06', ['EG', 'DE']).label).toBe('Armed Forces Day');
    expect(holidayPricing('2026-09-11', ['EG', 'GB']).label).toBe('Coptic New Year (Nayrouz)');
    expect(holidayPricing('2026-08-25', ['EG', 'US']).label).toBe('Prophet’s Birthday');
  });

  it('prices supported countries national holidays on routes that touch them', () => {
    expect(holidayPricing('2026-09-23', ['SA', 'EG']).label).toBe('Saudi National Day');
    expect(holidayPricing('2026-07-14', ['FR', 'GB']).label).toBe('Bastille Day');
    expect(holidayPricing('2026-12-18', ['QA', 'AE']).label).toBe('Qatar National Day');
  });

  it('applies Lunar New Year only to East and South-East Asian routes', () => {
    expect(holidayPricing('2026-02-17', ['CN', 'SG']).label).toBe('Lunar New Year');
    expect(holidayPricing('2026-02-17', ['FR', 'DE'])).toEqual({ multiplier: 1 });
  });

  it('prices US Thanksgiving on the fourth Thursday of November', () => {
    expect(holidayPricing('2026-11-26', ['US', 'GB'])).toEqual({
      multiplier: 1.22,
      label: 'Thanksgiving',
    });
    expect(holidayPricing('2026-11-26', ['CA', 'FR'])).toEqual({ multiplier: 1 });
  });

  it('prices Diwali on Indian routes', () => {
    expect(holidayPricing('2026-11-08', ['IN', 'AE']).label).toBe('Diwali');
    expect(holidayPricing('2026-11-08', ['US', 'GB'])).toEqual({ multiplier: 1 });
  });

  it('prices Japan Golden Week and Obon', () => {
    expect(holidayPricing('2027-05-01', ['JP', 'US']).label).toBe('Golden Week');
    expect(holidayPricing('2027-08-13', ['JP', 'US']).label).toBe('Obon');
  });
});
