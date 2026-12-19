import { GoogleGenAI } from '@google/genai';
import type { Project, SkillGapResult, UserProfile } from './types.ts';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface AiMatchInsight {
  candidateId: string;
  headline: string;
  collaborationTip: string;
  suggestedFirstMessage: string;
}

export async function generateMatchInsight(
  viewer: UserProfile,
  candidate: UserProfile,
  score: number
): Promise<AiMatchInsight> {
  const ai = getClient();
  const prompt = [
    `Analyze why these two college students could make a great hackathon or project team.`,
    `Compatibility Score: ${score}/100.`,
    `Student A (viewer): ${viewer.fullName}, ${viewer.year} in ${viewer.major} at ${viewer.college}. Skills: ${viewer.skills.map((s) => `${s.name} (${s.level})`).join(', ')}. Interests: ${viewer.interests.join(', ')}.`,
    `Student B (candidate): ${candidate.fullName}, ${candidate.year} in ${candidate.major} at ${candidate.college}. Availability: ${candidate.availability}. Skills: ${candidate.skills.map((s) => `${s.name} (${s.level})`).join(', ')}. Interests: ${candidate.interests.join(', ')}.`,
    `Return concise, practical, non-generic JSON matching the schema.`,
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'You are an experienced college hackathon mentor helping students form high-performing, complementary teams. Keep every field crisp, specific to their actual skills, and encouraging.',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          headline: {
            type: 'string',
            description: 'One concise sentence explaining why these two complement each other.',
          },
          collaborationTip: {
            type: 'string',
            description: 'One practical idea for how to split roles on a weekend build.',
          },
          suggestedFirstMessage: {
            type: 'string',
            description: 'A friendly 1-2 sentence invite message Student A can send to Student B.',
          },
        },
        required: ['headline', 'collaborationTip', 'suggestedFirstMessage'],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The AI service returned an empty response.');
  }
  const parsed = JSON.parse(text) as Omit<AiMatchInsight, 'candidateId'>;
  return {
    candidateId: candidate.id,
    headline: parsed.headline,
    collaborationTip: parsed.collaborationTip,
    suggestedFirstMessage: parsed.suggestedFirstMessage,
  };
}

export interface AiSkillGapAdvice {
  summary: string;
  priorityRoles: string[];
  riskIfUnfilled: string;
  recommendedOutreach: string;
}

export async function generateSkillGapAdvice(
  project: Project,
  gap: SkillGapResult
): Promise<AiSkillGapAdvice> {
  const ai = getClient();
  const prompt = [
    `Project: ${project.title} (${project.category}). Summary: ${project.summary}.`,
    `Deadline: ${project.deadline}. Team size: ${gap.teamMembersCount}.`,
    `Required skills: ${gap.requiredSkills.join(', ') || 'None specified'}.`,
    `Covered skills: ${gap.coveredSkills.join(', ') || 'None yet'}.`,
    `Missing skills: ${gap.missingSkills.join(', ') || 'None — full coverage!'}.`,
    `Coverage: ${gap.coveragePercent}%.`,
    `Top suggested candidates: ${gap.suggestedStudents.map((s) => `${s.student.fullName} (fills: ${s.fillsSkills.join(', ')})`).join('; ') || 'None'}.`,
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'You are a technical hackathon advisor evaluating a student team skill gap. Be direct, actionable, and concise.',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string', description: 'Two short sentences evaluating readiness.' },
          priorityRoles: {
            type: 'array',
            items: { type: 'string' },
            description: 'Up to 3 highest-priority skills or roles to recruit next.',
          },
          riskIfUnfilled: { type: 'string', description: 'One concise sentence on delivery risk.' },
          recommendedOutreach: { type: 'string', description: 'One actionable next step for the team lead.' },
        },
        required: ['summary', 'priorityRoles', 'riskIfUnfilled', 'recommendedOutreach'],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The AI service returned an empty response.');
  }
  return JSON.parse(text) as AiSkillGapAdvice;
}
