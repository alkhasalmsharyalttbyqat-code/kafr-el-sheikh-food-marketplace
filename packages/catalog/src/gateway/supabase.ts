import type { CatalogGateway } from '../api';
import type { CityListInput } from '../cityRestaurants';
import type { SearchInput } from '../search';

type QueryResult = PromiseLike<{ data: unknown; error: unknown }>;

interface InsertBuilder {
  select(columns?: string): { single(): QueryResult };
}

interface UpdateBuilder {
  eq(column: string, value: unknown): QueryResult;
}

interface DeleteBuilder {
  eq(column: string, value: unknown): QueryResult;
}

export interface SupabaseTable {
  insert(values: Record<string, unknown> | Record<string, unknown>[]): InsertBuilder;
  update(values: Record<string, unknown>): UpdateBuilder;
  delete(): DeleteBuilder;
}

/**
 * Structural subset of the Supabase client, so this package keeps no runtime
 * dependency on @supabase/supabase-js and never sees a service key.
 */
export interface SupabaseCatalogClient {
  rpc(name: string, params?: Record<string, unknown>): QueryResult;
  from(table: string): SupabaseTable;
}

function unwrap(result: { data: unknown; error: unknown }): unknown {
  if (result.error) throw result.error;
  return result.data;
}

export function createSupabaseCatalogGateway(client: SupabaseCatalogClient): CatalogGateway {
  return {
    async searchCatalog(input: SearchInput) {
      return unwrap(
        await client.rpc('search_catalog', {
          p_query: input.query,
          p_city_id: input.cityId,
          p_limit: input.limit,
          p_cursor: input.cursor,
        }),
      );
    },

    async listPublicLocations() {
      return unwrap(await client.rpc('list_public_locations'));
    },

    async getPublicRestaurant(slug: string) {
      return unwrap(await client.rpc('get_public_restaurant', { p_slug: slug }));
    },

    async listCityRestaurants(input: CityListInput) {
      return unwrap(
        await client.rpc('list_city_restaurants', {
          p_city: input.cityId,
          p_zone: input.zoneId,
          p_limit: input.limit,
          p_cursor: input.cursor,
        }),
      );
    },

    async insertRow(table: string, row: Record<string, unknown>) {
      return unwrap(await client.from(table).insert(row).select('id').single());
    },

    async updateRow(table: string, id: string, patch: Record<string, unknown>) {
      return unwrap(await client.from(table).update(patch).eq('id', id));
    },

    async deleteRow(table: string, id: string) {
      return unwrap(await client.from(table).delete().eq('id', id));
    },

    async replaceRows(table: string, restaurantId: string, rows: Record<string, unknown>[]) {
      unwrap(await client.from(table).delete().eq('restaurant_id', restaurantId));
      if (rows.length === 0) return rows;
      return unwrap(await client.from(table).insert(rows).select('id').single());
    },

    async setAccepting(restaurantId: string, accepting: boolean) {
      return unwrap(
        await client.rpc('set_restaurant_accepting', {
          p_restaurant: restaurantId,
          p_accepting: accepting,
        }),
      );
    },

    async approveRestaurant(restaurantId: string, approve: boolean, note: string | null) {
      return unwrap(
        await client.rpc('admin_approve_restaurant', {
          p_restaurant: restaurantId,
          p_approve: approve,
          p_note: note,
        }),
      );
    },
  };
}
