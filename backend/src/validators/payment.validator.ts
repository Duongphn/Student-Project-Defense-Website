import { z } from 'zod';

export const checkoutSchema = z.object({
  packageId: z.enum(['fast', 'standard', 'student-pro', 'group']),
});
