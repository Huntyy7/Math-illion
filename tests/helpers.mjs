import fs from 'node:fs';
import { scoreAnswer } from '../js/scoring.js';

const readJson = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

export const config = readJson('data/config.json');
export const days = readJson(config.days);
export const questions = config.banks.flatMap(readJson);
export const TIERS = ['common', 'uncommon', 'rare', 'epic', 'mathillion'];

export const score = (question, answer) => scoreAnswer(question, answer, config.rarityMeta);

export const scoreById = (id, answer) =>
  score(questions.find((q) => q.id === id), answer).rarity;
