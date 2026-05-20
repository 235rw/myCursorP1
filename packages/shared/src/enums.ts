import { z } from 'zod';

export const InterviewModeSchema = z.enum(['bagu', 'project', 'mixed']);
export type InterviewMode = z.infer<typeof InterviewModeSchema>;

export const UserLevelSchema = z.enum(['junior', 'mid']);
export type UserLevel = z.infer<typeof UserLevelSchema>;

export const QuestionTypeSchema = z.enum(['bagu', 'project', 'scenario']);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;
