import { z } from 'zod';

import type { KfsClient } from '../lib/supabase';

/** The slice of the client this lookup needs, so tests need no network. */
export interface CitiesClient {
  from(table: string): {
    select(columns: string): {
      eq(
        column: string,
        value: string,
      ): {
        maybeSingle(): PromiseLike<{ data: unknown; error: unknown }>;
      };
    };
  };
}

export interface CityLookup {
  byCode(code: string): Promise<string | null>;
}

const citySchema = z.object({ id: z.string().uuid() });

export function createCityLookup(client: CitiesClient): CityLookup {
  return {
    async byCode(code) {
      const { data, error } = await client
        .from('cities')
        .select('id')
        .eq('code', code)
        .maybeSingle();

      if (error) throw error;
      const parsed = citySchema.safeParse(data);
      return parsed.success ? parsed.data.id : null;
    },
  };
}

export function cityLookupFor(client: KfsClient): CityLookup {
  return createCityLookup(client as unknown as CitiesClient);
}
