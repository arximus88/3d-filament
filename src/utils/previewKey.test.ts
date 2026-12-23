import { describe, expect, test } from 'bun:test';
import { colorHex } from './colorHex';
import { previewKey } from './previewKey';

const key = (material: string, color: string | null, name = '') => previewKey({ material, color, name });

describe('previewKey', () => {
  test('plain plastics use the preset of their family', () => {
    expect(key('PLA', 'чорний')).toBe('basic-1a1a1a');
    expect(key('PETG', 'хакі')).toBe('petg-6b6a41');
    expect(key('TPE', 'd70 білий')).toBe('tpu-ffffff');
    expect(key('ABS+', 'червоний')).toBe('abs-d92020');
  });
  test('the finish comes from the name or the colour', () => {
    expect(key('PLA', 'білий', 'Білий з шовковим ефектом')).toBe('silk-ffffff');
    expect(key('PETG', 'синій металік')).toBe('metal-1f4fbf');
    expect(key('PLA', 'чорний мармур')).toBe('marble-1a1a1a');
    expect(key('PLA-CF', 'чорний')).toBe('cf-1a1a1a');
    expect(key('PLA', null, 'Темне дерево')).toBe('wood-6b4a2e');
  });
  test('a transparent colour keeps its hue', () => {
    expect(key('PETG', 'прозорий червоний')).toBe('translucent-d92020');
    expect(key('PETG', 'прозорий')).toBe('translucent-e8f1f5');
    expect(key('PETG', 'натуральний прозорий')).toBe('translucent-e8f1f5');
    expect(key('PETG', 'бурштиновий прозорий')).toBe('translucent-d98a1e');
    expect(key('PETG', 'рубіновий прозорий')).toBe('translucent-9b1b30');
    expect(key('PETG', 'сапфірно-синій напівпрозорий')).toBe('translucent-0f4a52');
  });
  test('transparency mentioned only in the name counts too', () => {
    expect(key('PETG', 'пляшковий', 'Пляшковий (прозорий) пластик')).toBe('translucent-6b7a2a');
    expect(key('PETG', 'пляшково-зелений', 'пляшково-зелений (прозорий)')).toBe('translucent-1f6b32');
    expect(key('PETG', 'бордовий', 'бордовий (прозорий)')).toBe('translucent-7a0f25');
  });
  test('no render when it would be a guess', () => {
    for (const c of ['перехідний колір', 'дуоколір чорний-жовтий', 'рожевий неоновий', 'мультикам', 'чорне золото', null]) {
      expect(key('PLA', c)).toBeNull();
    }
    expect(key('PVA', 'білий')).toBeNull();
  });
});

test('pastel colours are light shades', () => {
  expect(colorHex('пастельний синій')).toBe(colorHex('світло-синій'));
  expect(colorHex('пастельно-синій')).toBe(colorHex('світло-синій'));
});
