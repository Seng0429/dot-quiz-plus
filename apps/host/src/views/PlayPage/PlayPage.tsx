'use client';

import { useEffect } from 'react';
import { AnswerPad } from '@/components/organisms/AnswerPad';
import { JoinPanel } from '@/components/organisms/JoinPanel';
import { Leaderboard } from '@/components/organisms/Leaderboard';
import { PlayerFinalPanel } from '@/components/organisms/PlayerFinalPanel';
import { ResultPanel } from '@/components/organisms/ResultPanel';
import { WaitPanel } from '@/components/organisms/WaitPanel';
import { PlayerLayout } from '@/components/templates/PlayerLayout';
import { answerRequested, connectRequested, joinRequested, leaveRequested } from '@/playerStore/actions';
import { usePlayerDispatch, usePlayerSelector } from '@/playerStore/hooks';
import { selectAnswerError, selectConnection, selectJoin, selectPhaseEndsAt, selectPlayerView } from '@/playerStore/selectors';

export interface PlayPageProps {
  /** From the QR code link (?pin=123456). */
  initialPin?: string;
}

/** The player's screen. The only place that connects the player UI to the store. */
export function PlayPage({ initialPin }: PlayPageProps) {
  const dispatch = usePlayerDispatch();
  const connection = usePlayerSelector(selectConnection);
  const view = usePlayerSelector(selectPlayerView);
  const join = usePlayerSelector(selectJoin);
  const answerError = usePlayerSelector(selectAnswerError);
  const endsAt = usePlayerSelector(selectPhaseEndsAt);

  useEffect(() => {
    dispatch(connectRequested());
  }, [dispatch]);

  function body() {
    if (!view) {
      return (
        <JoinPanel
          initialPin={initialPin}
          busy={join.status === 'joining'}
          message={join.message}
          onJoin={(pin, name) => dispatch(joinRequested({ pin, name }))}
        />
      );
    }
    switch (view.phase) {
      case 'lobby':
        return <WaitPanel title="You're in!" detail="Look at the big screen. The game starts when the host is ready." />;
      case 'intro':
        return <WaitPanel title={`Question ${view.question?.number ?? ''}`} detail="Get ready. Read the question on the big screen." />;
      case 'question':
        return view.question ? (
          <AnswerPad question={view.question} endsAt={endsAt} answered={view.answered} error={answerError} onAnswer={(choice) => dispatch(answerRequested({ choice }))} />
        ) : null;
      case 'reveal':
        return view.question && view.reveal ? (
          <ResultPanel
            correctText={view.question.options[view.reveal.correct] ?? ''}
            outcome={view.reveal.outcome}
            answered={view.reveal.yourChoice !== null}
            score={view.score}
            rank={view.rank}
            playerCount={view.playerCount}
          />
        ) : null;
      case 'scoreboard':
        return <Leaderboard title="Leaderboard" rows={view.leaderboard} youId={view.id} />;
      case 'ended':
        return <PlayerFinalPanel youId={view.id} score={view.score} rank={view.rank} leaderboard={view.leaderboard} onLeave={() => dispatch(leaveRequested())} />;
    }
  }

  return (
    <PlayerLayout name={view?.name} score={view?.score} connection={connection}>
      {body()}
    </PlayerLayout>
  );
}
