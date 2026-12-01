import { rankChange, rankPlayers, topRanked, type Phase } from '@dotquiz/game-engine';
import type { HostView, LeaderboardRow, PlayerView, QuestionView, RevealView } from '../../shared/protocol';
import type { GameRecord, PlayerRecord } from './types';

export type { HostView, LeaderboardRow, PlayerView, QuestionView, RevealView };

/**
 * Views are the ONLY shape of game data that leaves the server.
 * They are built field by field so the quiz (and above all the answer key) cannot leak by accident:
 * the correct answer appears only from the reveal of that question onwards.
 */

const SHOWS_ANSWER: ReadonlySet<Phase> = new Set(['reveal', 'scoreboard']);

function questionView(game: GameRecord): QuestionView | null {
  const question = game.quiz.questions[game.questionIndex];
  if (!question || game.phase === 'lobby' || game.phase === 'ended') return null;
  return {
    number: game.questionIndex + 1,
    total: game.quiz.questions.length,
    text: question.text,
    options: [...question.options],
    timeSeconds: question.time,
  };
}

function revealView(game: GameRecord): RevealView | null {
  if (!SHOWS_ANSWER.has(game.phase)) return null;
  const question = game.quiz.questions[game.questionIndex];
  const summary = game.summaries[game.questionIndex];
  if (!question || !summary) return null;
  return { correct: question.correct, counts: summary.options.map((option) => option.count), noAnswer: summary.noAnswer };
}

function leaderboard(game: GameRecord): LeaderboardRow[] {
  const ranked = rankPlayers(Object.values(game.players).map((p) => ({ id: p.id, name: p.name, score: p.stats.score, connected: p.connected })));
  return ranked.map((row) => ({
    id: row.id,
    rank: row.rank,
    name: row.name,
    score: row.score,
    change: rankChange(game.previousRanks[row.id], row.rank),
    connected: row.connected,
  }));
}

// ── Host ───────────────────────────────────────────────────────────────

const remaining = (game: GameRecord, now: number) => (game.phaseEndsAt === null ? null : Math.max(0, game.phaseEndsAt - now));

export function toHostView(game: GameRecord, now: number): HostView {
  const showBoard = game.phase === 'scoreboard' || game.phase === 'ended' || game.phase === 'reveal';
  return {
    role: 'host',
    pin: game.pin,
    phase: game.phase,
    locked: game.locked,
    quizTitle: game.quiz.title,
    question: questionView(game),
    remainingMs: remaining(game, now),
    answeredCount: Object.keys(game.answers).length,
    players: Object.values(game.players).map((p) => ({ id: p.id, name: p.name, connected: p.connected, answered: p.id in game.answers })),
    reveal: revealView(game),
    leaderboard: showBoard ? leaderboard(game) : [],
  };
}

// ── Player ─────────────────────────────────────────────────────────────

export function toPlayerView(game: GameRecord, player: PlayerRecord, now: number): PlayerView {
  const board = leaderboard(game);
  const own = board.find((row) => row.id === player.id);
  const reveal = revealView(game);
  const showBoard = game.phase === 'scoreboard' || game.phase === 'ended';
  const top = topRanked(board, 5);
  const rows = own && !top.some((row) => row.id === own.id) ? [...top, own] : top;

  return {
    role: 'player',
    id: player.id,
    phase: game.phase,
    name: player.name,
    playerCount: Object.keys(game.players).length,
    question: questionView(game),
    remainingMs: remaining(game, now),
    answered: player.id in game.answers,
    reveal: reveal ? { ...reveal, outcome: player.lastOutcome, yourChoice: game.answers[player.id]?.choice ?? null } : null,
    score: player.stats.score,
    rank: own?.rank ?? null,
    leaderboard: showBoard ? rows : [],
  };
}
