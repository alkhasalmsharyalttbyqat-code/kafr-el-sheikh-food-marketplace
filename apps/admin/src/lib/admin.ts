import { createAdminService, type AdminService } from '@kfs/admin';
import { createSupabaseAdminGateway, type SupabaseAdminLike } from '@kfs/admin/supabase';

export function createService(client: SupabaseAdminLike, userId: string): AdminService {
  return createAdminService({ gateway: createSupabaseAdminGateway(client, { userId }) });
}
