import { describe, expect, test } from 'bun:test';
import companies from '../data/companies.json';
import data from '../data/products.json';
import { kyivDay, parseClick, shopHosts } from './clicks';

const hosts = shopHosts(companies);
const click = (url: unknown, page: unknown = '/') => parseClick(JSON.stringify({ url, page }), hosts);

describe('лічильник переходів до магазинів', () => {
  test('кожен товар каталогу зараховується своєму магазину', () => {
    const wrong = data.products.filter(p => click(p.url)?.store !== p.store).map(p => p.url);
    expect(wrong).toEqual([]);
  });
  test('www і якір не заважають, сторінка зберігається', () => {
    expect(click('https://www.monofilament.com.ua/x?a=1#top', '/material/pla/')).toEqual({
      store: 'monofilament', url: 'https://www.monofilament.com.ua/x?a=1', page: '/material/pla/',
    });
  });
  test('чужі домени й зіпсовані дані не рахуються', () => {
    expect(click('https://example.com/')).toBeNull();
    expect(click('https://monofilament.com.ua.example.com/')).toBeNull();
    expect(click('javascript:alert(1)')).toBeNull();
    expect(click(5)).toBeNull();
    expect(click(`https://monofilament.com.ua/${'x'.repeat(600)}`)).toBeNull();
    expect(parseClick('не json', hosts)).toBeNull();
    expect(parseClick('null', hosts)).toBeNull();
  });
  test('дивний шлях сторінки відкидається, перехід лишається', () => {
    expect(click('https://monofilament.com.ua/', '/?q=Іван')?.page).toBe('');
  });
  test('день рахується за Києвом', () => {
    expect(kyivDay(new Date('2027-01-01T22:30:00Z'))).toBe('2027-01-02');
  });
});
