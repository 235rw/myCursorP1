/**
 * Step 1.2 验证：确认 @ai-interview/shared 可被 api 包解析导入。
 * 无运行时逻辑，仅用于 typecheck。
 */
import {
  ApiErrorSchema,
  CreateInterviewSchema,
  INTERVIEW_QUESTION_COUNT,
  InterviewModeSchema,
  ScoreResultSchema,
  UserLevelSchema,
} from '@ai-interview/shared';

const _count: number = INTERVIEW_QUESTION_COUNT;
const _mode = InterviewModeSchema.parse('bagu');
const _level = UserLevelSchema.parse('junior');
const _interview = CreateInterviewSchema.parse({ mode: 'mixed' });
const _score = ScoreResultSchema.parse({
  score: 80,
  analysis: 'ok',
  suggestion: 'ok',
  followup: 'ok?',
});
const _err = ApiErrorSchema.parse({ code: 'TEST', message: 'test' });

void _count;
void _mode;
void _level;
void _interview;
void _score;
void _err;
