import { z } from 'zod';

export const discoverEmailsSchema = z.object({
  companyId: z.string().min(1),
  provider: z.enum(['contact_page', 'hunter', 'apollo']).optional().default('contact_page'),
});
