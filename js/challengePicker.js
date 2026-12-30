/**
 * js/challengePicker.js
 * Picks a random Obsurd Challenge each time a day is replayed, so the same answer can't be used again.
 * It remembers which ones this browser has had, and only repeats one when the rest have all come up.
 */
import { getChallenges, withDayChallenge } from './challenge.js';

const SEEN_KEY = 'mathillion_challenges_v1';
let seenNow = {};

function loadSeen() {
  try {
    const saved = JSON.parse(localStorage.getItem(SEEN_KEY));
    if (saved && typeof saved === 'object') return saved;
  } catch {
    // Storage is blocked, or nothing is saved
  }
  return seenNow;
}

function remember(id, texts) {
  seenNow = { ...loadSeen(), [id]: texts };
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(seenNow));
  } catch {
    // Storage is blocked, so it only lasts until the page is closed
  }
}

const getSeen = (question) => {
  const seen = loadSeen()[question.id];
  return Array.isArray(seen) ? seen : [];
};

export function pickRandomChallenge(question) {
  const all = getChallenges(question);
  if (all.length < 2) return question;
  let seen = getSeen(question);
  let fresh = all.filter(({ text }) => !seen.includes(text));
  if (!fresh.length) {
    seen = seen.slice(-1);
    fresh = all.filter(({ text }) => !seen.includes(text));
  }
  const challenge = fresh[Math.floor(Math.random() * fresh.length)];
  remember(question.id, [...seen, challenge.text]);
  return { ...question, challenge };
}

export function useDayChallenge(question, day) {
  const picked = withDayChallenge(question, day);
  if (!picked.challenge) return question;
  const { text } = picked.challenge;
  remember(question.id, [...getSeen(question).filter((item) => item !== text), text]);
  return picked;
}
