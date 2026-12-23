import { createCatalogService, type CatalogService } from '@kfs/catalog';
import { createSupabaseCatalogGateway, type SupabaseCatalogClient } from '@kfs/catalog/supabase';

import type { KfsClient } from '../lib/supabase';

/**
 * The catalog gateway declares the narrow slice of the client it needs (no
 * service key, no direct table access), so the generated Database type is
 * widened here once, at the composition root.
 */
export function createMobileCatalogService(client: KfsClient): CatalogService {
  return createCatalogService(
    createSupabaseCatalogGateway(client as unknown as SupabaseCatalogClient),
  );
}
