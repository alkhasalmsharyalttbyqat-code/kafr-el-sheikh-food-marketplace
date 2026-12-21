export const RESTAURANT_ID = 'f1000000-0000-0000-0000-000000000001';
export const CITY_ID = 'b1000000-0000-0000-0000-00000000000a';
export const CATEGORY_ID = 'aa000000-0000-0000-0000-000000000001';
export const ITEM_ID = 'ab000000-0000-0000-0000-000000000001';
export const ZONE_ID = 'b1100000-0000-0000-0000-000000000001';

export function publicRestaurantPayload() {
  return {
    restaurant: {
      id: RESTAURANT_ID,
      slug: 'koshary-el-sheikh',
      name_ar: 'كشري الشيخ',
      description_ar: 'أكل بيتي',
      logo_url: null,
      cover_url: 'https://cdn.example.test/cover.webp',
      phone: '+201000000000',
      address_text: 'شارع الجمهورية',
      min_order_piastres: 5000,
      avg_prep_minutes: 20,
      rating_avg: 4.5,
      rating_count: 12,
      is_accepting_orders: true,
      city: { id: CITY_ID, name_ar: 'كفر الشيخ' },
    },
    hours: [
      { day_of_week: 0, open_time: '09:00', close_time: '23:00', is_closed: false },
      { day_of_week: 1, open_time: null, close_time: null, is_closed: true },
    ],
    delivery_zones: [
      {
        zone_id: ZONE_ID,
        name_ar: 'وسط البلد',
        delivery_fee_piastres: 1500,
        min_order_piastres: 5000,
        eta_minutes: 40,
      },
    ],
    menu: [
      {
        id: CATEGORY_ID,
        name_ar: 'الأطباق',
        sort_order: 0,
        items: [
          {
            id: ITEM_ID,
            name_ar: 'طبق كشري',
            description_ar: null,
            price_piastres: 4500,
            image_url: null,
            is_available: true,
            sort_order: 0,
            options: [
              {
                id: 'ac000000-0000-0000-0000-000000000003',
                name_ar: 'الحجم',
                min_select: 1,
                max_select: 1,
                is_required: true,
                choices: [
                  {
                    id: 'ac000000-0000-0000-0000-000000000004',
                    name_ar: 'كبير',
                    price_delta_piastres: 500,
                    is_available: true,
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}
