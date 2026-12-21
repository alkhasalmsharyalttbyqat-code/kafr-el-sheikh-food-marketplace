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
