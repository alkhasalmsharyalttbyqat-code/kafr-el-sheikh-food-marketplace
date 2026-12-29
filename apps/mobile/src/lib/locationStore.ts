import { z } from 'zod';
import type { LocationSelection } from '@kfs/catalog';

import type { SessionStorage } from './secureStore';

/**
 * The chosen zone is the one piece of state the customer should never re-enter.
 * Names are cached with the ids so the header can render before the network
 * answers; the ids are what the API calls use.
 */
export const LOCATION_STORAGE_KEY = 'kfs.customer.location.v1';

const storedSchema = z.object({
  version: z.literal(1),
  governorateId: z.guid(),
  governorateNameAr: z.string().min(2),
  cityId: z.guid(),
  cityNameAr: z.string().min(2),
  zoneId: z.guid(),
  zoneNameAr: z.string().min(2),
});

export interface LocationStore {
  read(): Promise<LocationSelection | null>;
  write(selection: LocationSelection): Promise<void>;
  clear(): Promise<void>;
}

export function createLocationStore(storage: SessionStorage): LocationStore {
  return {
    async read() {
      const raw = await storage.getItem(LOCATION_STORAGE_KEY);
      if (raw === null) return null;

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(raw);
      } catch {
        // A value we cannot read is a value we cannot trust: ask again.
        await storage.removeItem(LOCATION_STORAGE_KEY);
        return null;
      }

      const parsed = storedSchema.safeParse(parsedJson);
      if (!parsed.success) {
        await storage.removeItem(LOCATION_STORAGE_KEY);
        return null;
      }

      const { version: _version, ...selection } = parsed.data;
      return selection;
    },

    async write(selection) {
      await storage.setItem(LOCATION_STORAGE_KEY, JSON.stringify({ version: 1, ...selection }));
    },

    async clear() {
      await storage.removeItem(LOCATION_STORAGE_KEY);
    },
  };
}
