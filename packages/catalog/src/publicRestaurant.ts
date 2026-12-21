import { z } from 'zod';
import { catalogFailure, catalogSuccess, type CatalogResult } from './errors';
import { slugSchema } from './validation';

const numeric = z.union([z.number(), z.string()]).transform(Number);

export const publicRestaurantSchema = z.object({
  restaurant: z.object({
    id: z.string().uuid(),
    slug: slugSchema,
    name_ar: z.string().min(1),
    description_ar: z.string().nullable(),
    logo_url: z.string().nullable(),
    cover_url: z.string().nullable(),
    phone: z.string().nullable(),
    address_text: z.string().nullable(),
    min_order_piastres: numeric,
    avg_prep_minutes: numeric,
    rating_avg: numeric,
    rating_count: numeric,
    is_accepting_orders: z.boolean(),
    city: z.object({ id: z.string().uuid(), name_ar: z.string().min(1) }),
  }),
  hours: z.array(
    z.object({
      day_of_week: numeric,
      open_time: z.string().nullable(),
      close_time: z.string().nullable(),
      is_closed: z.boolean(),
    }),
  ),
  delivery_zones: z.array(
    z.object({
      zone_id: z.string().uuid(),
      name_ar: z.string().min(1),
      delivery_fee_piastres: numeric,
      min_order_piastres: numeric,
      eta_minutes: numeric,
    }),
  ),
  menu: z.array(
    z.object({
      id: z.string().uuid(),
      name_ar: z.string().min(1),
      sort_order: numeric,
      items: z.array(
        z.object({
          id: z.string().uuid(),
          name_ar: z.string().min(1),
          description_ar: z.string().nullable(),
          price_piastres: numeric,
          image_url: z.string().nullable(),
          is_available: z.boolean(),
          sort_order: numeric,
          options: z.array(
            z.object({
              id: z.string().uuid(),
              name_ar: z.string().min(1),
              min_select: numeric,
              max_select: numeric,
              is_required: z.boolean(),
              choices: z.array(
                z.object({
                  id: z.string().uuid(),
                  name_ar: z.string().min(1),
                  price_delta_piastres: numeric,
                  is_available: z.boolean(),
                }),
              ),
            }),
          ),
        }),
      ),
    }),
  ),
});

export type PublicRestaurant = z.infer<typeof publicRestaurantSchema>;

export function parsePublicRestaurant(payload: unknown): CatalogResult<PublicRestaurant | null> {
  if (payload === null || payload === undefined) return catalogSuccess(null);
  const parsed = publicRestaurantSchema.safeParse(payload);
  if (!parsed.success) return catalogFailure('unexpected');
  return catalogSuccess(parsed.data);
}

export function publicRestaurantPath(slug: string): CatalogResult<string> {
  const parsed = slugSchema.safeParse(slug);
  if (!parsed.success) return catalogFailure('invalid_slug');
  return catalogSuccess(`/r/${parsed.data}`);
}

export function publicRestaurantUrl(origin: string, slug: string): CatalogResult<string> {
  const path = publicRestaurantPath(slug);
  if (!path.ok) return path;

  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return catalogFailure('invalid_url');
  }

  const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(isLocal && url.protocol === 'http:')) {
    return catalogFailure('invalid_url');
  }

  return catalogSuccess(`${url.origin}${path.data}`);
}
