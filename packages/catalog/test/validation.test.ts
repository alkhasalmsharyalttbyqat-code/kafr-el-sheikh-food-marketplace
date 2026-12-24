import { describe, expect, it } from 'vitest';
import {
  deliveryZonesSchema,
  menuItemInputSchema,
  openingHoursSchema,
  optionGroupInputSchema,
} from '../src/validation';

const RESTAURANT_ID = 'f1000000-0000-0000-0000-000000000001';
const CATEGORY_ID = 'aa000000-0000-0000-0000-000000000001';
const ITEM_ID = 'ab000000-0000-0000-0000-000000000001';
const ZONE_ID = 'b1100000-0000-0000-0000-000000000001';

describe('menuItemInputSchema', () => {
  it('accepts a valid dish', () => {
    const parsed = menuItemInputSchema.safeParse({
      restaurant_id: RESTAURANT_ID,
      category_id: CATEGORY_ID,
      name_ar: 'كشري',
      price_piastres: 4500,
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects a negative price', () => {
    const parsed = menuItemInputSchema.safeParse({
      restaurant_id: RESTAURANT_ID,
      category_id: CATEGORY_ID,
      name_ar: 'كشري',
      price_piastres: -100,
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects a fractional price in piastres', () => {
    const parsed = menuItemInputSchema.safeParse({
      restaurant_id: RESTAURANT_ID,
      category_id: CATEGORY_ID,
      name_ar: 'كشري',
      price_piastres: 45.5,
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects an http image url', () => {
    const parsed = menuItemInputSchema.safeParse({
      restaurant_id: RESTAURANT_ID,
      category_id: CATEGORY_ID,
      name_ar: 'كشري',
      price_piastres: 4500,
      image_url: 'http://cdn.example.test/dish.webp',
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects an empty name', () => {
    const parsed = menuItemInputSchema.safeParse({
      restaurant_id: RESTAURANT_ID,
      category_id: CATEGORY_ID,
      name_ar: '   ',
      price_piastres: 4500,
    });
    expect(parsed.success).toBe(false);
  });
});

describe('optionGroupInputSchema', () => {
  it('rejects a range where the minimum exceeds the maximum', () => {
    const parsed = optionGroupInputSchema.safeParse({
      menu_item_id: ITEM_ID,
      name_ar: 'الحجم',
      min_select: 3,
      max_select: 1,
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects a required group with zero minimum', () => {
    const parsed = optionGroupInputSchema.safeParse({
      menu_item_id: ITEM_ID,
      name_ar: 'الإضافات',
      min_select: 0,
      max_select: 2,
      is_required: true,
    });
    expect(parsed.success).toBe(false);
  });

  it('accepts a valid optional group', () => {
    const parsed = optionGroupInputSchema.safeParse({
      menu_item_id: ITEM_ID,
      name_ar: 'الإضافات',
      min_select: 0,
      max_select: 2,
    });
    expect(parsed.success).toBe(true);
  });
});

describe('openingHoursSchema', () => {
  it('accepts a closed day without times', () => {
    const parsed = openingHoursSchema.safeParse([{ day_of_week: 5, is_closed: true }]);
    expect(parsed.success).toBe(true);
  });

  it('rejects an open day without times', () => {
    const parsed = openingHoursSchema.safeParse([{ day_of_week: 0, is_closed: false }]);
    expect(parsed.success).toBe(false);
  });

  it('rejects identical open and close times', () => {
    const parsed = openingHoursSchema.safeParse([
      { day_of_week: 0, is_closed: false, open_time: '09:00', close_time: '09:00' },
    ]);
    expect(parsed.success).toBe(false);
  });

  it('rejects duplicate weekdays', () => {
    const parsed = openingHoursSchema.safeParse([
      { day_of_week: 0, is_closed: true },
      { day_of_week: 0, is_closed: true },
    ]);
    expect(parsed.success).toBe(false);
  });

  it('rejects an invalid time format', () => {
    const parsed = openingHoursSchema.safeParse([
      { day_of_week: 0, is_closed: false, open_time: '25:00', close_time: '23:00' },
    ]);
    expect(parsed.success).toBe(false);
  });
});

describe('deliveryZonesSchema', () => {
  it('accepts a valid zone list', () => {
    const parsed = deliveryZonesSchema.safeParse([
      {
        zone_id: ZONE_ID,
        delivery_fee_piastres: 1500,
        min_order_piastres: 5000,
        eta_minutes: 40,
      },
    ]);
    expect(parsed.success).toBe(true);
  });

  it('rejects duplicate zones', () => {
    const zone = {
      zone_id: ZONE_ID,
      delivery_fee_piastres: 1500,
      min_order_piastres: 5000,
      eta_minutes: 40,
    };
    expect(deliveryZonesSchema.safeParse([zone, zone]).success).toBe(false);
  });

  it('rejects an ETA outside the allowed range', () => {
    const parsed = deliveryZonesSchema.safeParse([
      {
        zone_id: ZONE_ID,
        delivery_fee_piastres: 1500,
        min_order_piastres: 5000,
        eta_minutes: 400,
      },
    ]);
    expect(parsed.success).toBe(false);
  });
});

describe('size limits and hostile input', () => {
  const dish = {
    restaurant_id: RESTAURANT_ID,
    category_id: CATEGORY_ID,
    name_ar: 'كشري',
    price_piastres: 4500,
  };

  const zone = (index: number) => ({
    zone_id: `b1100000-0000-0000-0000-${String(index).padStart(12, '0')}`,
    delivery_fee_piastres: 1500,
    min_order_piastres: 5000,
    eta_minutes: 40,
  });

  it('accepts a full week of opening hours and rejects an eighth day', () => {
    const week = Array.from({ length: 7 }, (_, day) => ({ day_of_week: day, is_closed: true }));
    expect(openingHoursSchema.safeParse(week).success).toBe(true);
    expect(
      openingHoursSchema.safeParse([...week, { day_of_week: 0, is_closed: true }]).success,
    ).toBe(false);
  });

  it('accepts fifty delivery zones and rejects fifty-one', () => {
    expect(
      deliveryZonesSchema.safeParse(Array.from({ length: 50 }, (_, i) => zone(i))).success,
    ).toBe(true);
    expect(
      deliveryZonesSchema.safeParse(Array.from({ length: 51 }, (_, i) => zone(i))).success,
    ).toBe(false);
  });

  it('rejects an oversized collection after a single size check', () => {
    const hostile = Array.from({ length: 200_000 }, (_, day) => ({
      day_of_week: day,
      is_closed: true,
    }));
    const started = performance.now();
    const parsed = openingHoursSchema.safeParse(hostile);
    const elapsed = performance.now() - started;

    if (parsed.success) throw new Error('oversized opening hours were accepted');
    expect(parsed.error.issues).toHaveLength(1);
    expect(parsed.error.issues[0]?.code).toBe('too_big');
    expect(elapsed).toBeLessThan(5_000);
  });

  it('accepts Postgres uuid shapes and rejects anything else', () => {
    expect(menuItemInputSchema.safeParse(dish).success).toBe(true);
    expect(
      menuItemInputSchema.safeParse({
        ...dish,
        restaurant_id: 'A0EEBC99-9C0B-4EF8-BB6D-6BB9BD380A11',
      }).success,
    ).toBe(true);
    for (const restaurant_id of ['not-a-uuid', 'f1000000-0000-0000-0000-00000000000', '']) {
      expect(menuItemInputSchema.safeParse({ ...dish, restaurant_id }).success).toBe(false);
    }
  });

  it('accepts only absolute https image urls', () => {
    for (const image_url of [
      'http://cdn.example.test/dish.webp',
      'https:/cdn.example.test/dish.webp',
      'https://',
      'javascript:alert(1)',
      'data:image/png;base64,AAAA',
      'ftp://cdn.example.test/dish.webp',
    ]) {
      expect(menuItemInputSchema.safeParse({ ...dish, image_url }).success).toBe(false);
    }
    expect(
      menuItemInputSchema.safeParse({
        ...dish,
        image_url: 'https://cdn.example.test/dish.webp?width=640',
      }).success,
    ).toBe(true);
  });

  it('rejects an image url past the 2048 character cap', () => {
    const prefix = 'https://cdn.example.test/';
    const fits = prefix + 'a'.repeat(2048 - prefix.length);
    expect(menuItemInputSchema.safeParse({ ...dish, image_url: fits }).success).toBe(true);
    expect(menuItemInputSchema.safeParse({ ...dish, image_url: `${fits}a` }).success).toBe(false);
  });

  it('enforces the field length caps', () => {
    expect(menuItemInputSchema.safeParse({ ...dish, name_ar: 'ك'.repeat(120) }).success).toBe(true);
    expect(menuItemInputSchema.safeParse({ ...dish, name_ar: 'ك'.repeat(121) }).success).toBe(
      false,
    );
    expect(
      menuItemInputSchema.safeParse({ ...dish, description_ar: 'و'.repeat(601) }).success,
    ).toBe(false);
  });
});
