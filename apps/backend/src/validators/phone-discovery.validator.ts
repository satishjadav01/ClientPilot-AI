import { z } from 'zod';

export const discoverPhonesSchema = z.object({
  companyId: z.string().min(1),
  provider: z.enum(['contact_page', 'osm', 'google_places']).optional().default('contact_page'),
});
