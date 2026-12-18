import type { OnboardingAnswers } from '../types';

function clipChip(raw: string, maxLength?: number): string {
  let item = String(raw ?? '').trim();
  if (maxLength && maxLength > 0) {
    item = item.slice(0, maxLength).trim();
  }
  return item;
}

export function addChip(chips: string[], raw: string, maxLength?: number): string[] {
  const next = [...chips];
  const seen = new Set(next.map((c) => c.trim().toLowerCase()).filter(Boolean));
  const parts = String(raw ?? '').split(/[,\n]/);
  for (const part of parts) {
    const item = clipChip(part, maxLength);
    if (!item) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(item);
  }
  return next;
}

export function removeChip(chips: string[], index: number): string[] {
  if (index < 0 || index >= chips.length) return [...chips];
  return chips.filter((_, i) => i !== index);
}

export function updateChip(chips: string[], index: number, raw: string, maxLength?: number): string[] {
  if (index < 0 || index >= chips.length) return [...chips];
  const item = clipChip(raw, maxLength);
  if (!item) return [...chips];
  const key = item.toLowerCase();
  const collides = chips.some((c, i) => i !== index && c.trim().toLowerCase() === key);
  if (collides) return [...chips];
  return chips.map((c, i) => (i === index ? item : c));
}

export function moveChip(chips: string[], index: number, direction: -1 | 1): string[] {
  const target = index + direction;
  if (index < 0 || index >= chips.length || target < 0 || target >= chips.length) {
    return [...chips];
  }
  const next = [...chips];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function parsePipelineText(text: string): string[] {
  const parts = String(text ?? '').split(/(?:→|->|=>|\n|,)/);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const item = part.trim();
    if (!item) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export function buildOnboardingPayload(
  answers: OnboardingAnswers,
  opts: { services: string; products: string; pipelineStages: string[] },
): OnboardingAnswers {
  const cleanStages: string[] = [];
  const seen = new Set<string>();
  for (const s of opts.pipelineStages || []) {
    const item = String(s ?? '').trim();
    if (!item) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleanStages.push(item);
  }

  const services = String(opts.services ?? '').trim();
  const products = String(opts.products ?? '').trim();
  const offering = [
    services && `Services: ${services}`,
    products && `Products: ${products}`,
  ].filter(Boolean).join('\n') || answers.offering;

  const salesProcess = cleanStages.join(' → ') || answers.salesProcess;

  return {
    ...answers,
    industry: answers.industry || 'other',
    offering,
    pipelineStages: cleanStages,
    salesProcess,
  };
}
