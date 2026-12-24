import { z } from 'zod';

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const slugSchema = z.string().trim().min(2).max(80).regex(SLUG_PATTERN);

export const menuCategoryInputSchema = z.object({
  restaurant_id: z.guid(),
  name_ar: z.string().trim().min(1).max(80),
  sort_order: z.number().int().min(0).max(10_000).optional(),
  is_active: z.boolean().optional(),
});

export const menuItemInputSchema = z.object({
  restaurant_id: z.guid(),
  category_id: z.guid(),
  name_ar: z.string().trim().min(1).max(120),
  description_ar: z.string().trim().max(600).nullish(),
  price_piastres: z.number().int().min(0).max(100_000_000),
  image_url: z
    .string()
    .startsWith('https://')
    .max(2048, 'image_url_too_long')
    .pipe(z.url({ protocol: /^https$/ }))
    .nullish(),
  is_available: z.boolean().optional(),
  sort_order: z.number().int().min(0).max(10_000).optional(),
});

export const optionGroupInputSchema = z
  .object({
    menu_item_id: z.guid(),
    name_ar: z.string().trim().min(1).max(80),
    min_select: z.number().int().min(0).max(50),
    max_select: z.number().int().min(1).max(50),
    is_required: z.boolean().optional(),
    sort_order: z.number().int().min(0).max(10_000).optional(),
  })
  .refine((value) => value.min_select <= value.max_select, {
    error: 'min_select_greater_than_max',
    path: ['min_select'],
  })
  .refine((value) => !value.is_required || value.min_select >= 1, {
    error: 'required_group_needs_selection',
    path: ['min_select'],
  });

export const openingHourSchema = z
  .object({
    day_of_week: z.number().int().min(0).max(6),
    is_closed: z.boolean(),
    open_time: z.string().regex(TIME_PATTERN).nullish(),
    close_time: z.string().regex(TIME_PATTERN).nullish(),
  })
  .refine((value) => value.is_closed || (value.open_time && value.close_time), {
    error: 'open_day_needs_times',
    path: ['open_time'],
  })
  .refine((value) => value.is_closed || value.open_time !== value.close_time, {
    error: 'open_and_close_must_differ',
    path: ['close_time'],
  });

export const openingHoursSchema = z
  .array(openingHourSchema)
  .max(7)
  .refine((days) => new Set(days.map((day) => day.day_of_week)).size === days.length, {
    error: 'duplicate_weekday',
  });

export const deliveryZoneSchema = z.object({
  zone_id: z.guid(),
  delivery_fee_piastres: z.number().int().min(0).max(1_000_000),
  min_order_piastres: z.number().int().min(0).max(100_000_000),
  eta_minutes: z.number().int().min(1).max(240),
});

export const deliveryZonesSchema = z
  .array(deliveryZoneSchema)
  .max(50)
  .refine((zones) => new Set(zones.map((zone) => zone.zone_id)).size === zones.length, {
    error: 'duplicate_zone',
  });

export type MenuItemInput = z.infer<typeof menuItemInputSchema>;
export type MenuCategoryInput = z.infer<typeof menuCategoryInputSchema>;
export type OptionGroupInput = z.infer<typeof optionGroupInputSchema>;
export type OpeningHourInput = z.infer<typeof openingHourSchema>;
export type DeliveryZoneInput = z.infer<typeof deliveryZoneSchema>;
