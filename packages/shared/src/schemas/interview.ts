import { z } from 'zod';
import { InterviewModeSchema } from '../enums.js';

export const CreateInterviewSchema = z.object({
  mode: InterviewModeSchema,
});

export type CreateInterviewInput = z.infer<typeof CreateInterviewSchema>;
