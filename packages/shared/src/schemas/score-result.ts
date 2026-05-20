import { z } from 'zod';

export const ScoreResultSchema = z.object({
  score: z.number().int().min(0).max(100),
  analysis: z.string().min(1),
  suggestion: z.string().min(1),
  followup: z.string().min(1),
});

export type ScoreResult = z.infer<typeof ScoreResultSchema>;
