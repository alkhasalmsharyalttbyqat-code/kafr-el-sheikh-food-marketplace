-- P1 · menu: categories, items, option groups and choices.

create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name_ar text not null check (length(btrim(name_ar)) between 1 and 80),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint menu_categories_unique_id_restaurant unique (id, restaurant_id)
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  category_id uuid not null,
  name_ar text not null check (length(btrim(name_ar)) between 1 and 120),
  description_ar text check (description_ar is null or length(description_ar) <= 600),
  price_piastres bigint not null check (price_piastres >= 0),
  image_url text check (image_url is null or image_url ~ '^https://'),
  is_available boolean not null default true,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Composite key guarantees the category belongs to the same restaurant.
  constraint menu_items_category_same_restaurant
    foreign key (category_id, restaurant_id)
    references public.menu_categories (id, restaurant_id) on delete cascade
);

create table public.option_groups (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  name_ar text not null check (length(btrim(name_ar)) between 1 and 80),
  min_select smallint not null default 0 check (min_select >= 0),
  max_select smallint not null default 1 check (max_select >= 1),
  is_required boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint option_groups_select_range check (min_select <= max_select),
  constraint option_groups_required_needs_selection check (not is_required or min_select >= 1)
);

create table public.option_choices (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.option_groups (id) on delete cascade,
  name_ar text not null check (length(btrim(name_ar)) between 1 and 80),
  price_delta_piastres bigint not null default 0 check (price_delta_piastres >= 0),
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
