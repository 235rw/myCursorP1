/**
 * Step 1.2 验证：确认 @ai-interview/shared 可被 web 包解析导入。
 */
import {
  CreateInterviewSchema,
  INTERVIEW_QUESTION_COUNT,
  type ScoreResult,
} from '@ai-interview/shared';

const count: number = INTERVIEW_QUESTION_COUNT;
const input = CreateInterviewSchema.parse({ mode: 'bagu' });

const sample: ScoreResult = {
  score: 90,
  analysis: 'a',
  suggestion: 'b',
  followup: 'c?',
};

void count;
void input;
void sample;
