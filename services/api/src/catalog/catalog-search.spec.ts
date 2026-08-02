import { normalizeCatalogSearch } from './catalog-search';

describe('normalizeCatalogSearch', () => {
  it('normalizes Arabic letter variants and strips diacritics without changing display data', () => {
    expect(normalizeCatalogSearch('  إِختِبار آمن ـة  ')).toBe('اختبار امن ه');
  });

  it('normalizes Arabic and Eastern Arabic digits to Latin digits', () => {
    expect(normalizeCatalogSearch('فرع ١٥ و ۱۵')).toBe('فرع 15 و 15');
  });

  it('normalizes Latin case and punctuation', () => {
    expect(normalizeCatalogSearch(' MAYO--Shop ')).toBe('mayo shop');
  });

  it('safely reduces whitespace-only input to empty', () => {
    expect(normalizeCatalogSearch('   ')).toBe('');
  });
});
