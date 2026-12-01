'use client';

import { useEffect, useState } from 'react';
import type { Quiz } from '@dotquiz/contract';
import { downloadJson, resultsFilename } from '@/lib/downloadJson';
import {
  connectRequested,
  endRequested,
  kickRequested,
  lockRequested,
  newGameRequested,
  nextRequested,
  quizSubmitted,
  resultsRequested,
} from '@/store/actions';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectCommandError, selectConnection, selectHostView, selectImport, selectPhaseEndsAt, selectResult } from '@/store/selectors';
import { FinalPanel } from '@/components/organisms/FinalPanel';
import { ImportPanel } from '@/components/organisms/ImportPanel';
import { LobbyPanel } from '@/components/organisms/LobbyPanel';
import { QuestionPanel } from '@/components/organisms/QuestionPanel';
import { RevealPanel } from '@/components/organisms/RevealPanel';
import { ScoreboardPanel } from '@/components/organisms/ScoreboardPanel';
import { HostLayout } from '@/components/templates/HostLayout';
import { Button } from '@dotquiz/ui';

/** Where players open the game. Set NEXT_PUBLIC_JOIN_BASE_URL when this screen is not opened by the address phones can reach. */
function useJoinUrl(pin: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!pin) return setUrl(null);
    const base = process.env.NEXT_PUBLIC_JOIN_BASE_URL || window.location.origin;
    setUrl(`${base.replace(/\/$/, '')}/play?pin=${pin}`);
  }, [pin]);
  return url;
}

/** The host's screen. This is the only place that connects the host UI to the store. */
export function HostPage() {
  const dispatch = useAppDispatch();
  const connection = useAppSelector(selectConnection);
  const view = useAppSelector(selectHostView);
  const importState = useAppSelector(selectImport);
  const result = useAppSelector(selectResult);
  const phaseEndsAt = useAppSelector(selectPhaseEndsAt);
  const commandError = useAppSelector(selectCommandError);
  const joinUrl = useJoinUrl(view?.pin);

  useEffect(() => {
    dispatch(connectRequested());
  }, [dispatch]);

  const ended = view?.phase === 'ended';
  useEffect(() => {
    if (ended && !result) dispatch(resultsRequested());
  }, [ended, result, dispatch]);

  const next = () => dispatch(nextRequested());

  function body() {
    if (!view) {
      return (
        <>
          <div>
            <h1>Host a live quiz</h1>
            <p>Import the quiz file you made in dotQuiz Creator. Players join with a code on their phones.</p>
          </div>
          <ImportPanel
            busy={importState.status === 'creating'}
            serverProblems={importState.problems}
            serverMessage={importState.message}
            onQuiz={(quiz: Quiz) => dispatch(quizSubmitted({ quiz }))}
          />
        </>
      );
    }
    switch (view.phase) {
      case 'lobby':
        return (
          <LobbyPanel
            pin={view.pin}
            joinUrl={joinUrl}
            players={view.players}
            locked={view.locked}
            onStart={next}
            onToggleLock={() => dispatch(lockRequested({ locked: !view.locked }))}
            onKick={(playerId) => dispatch(kickRequested({ playerId }))}
          />
        );
      case 'intro':
      case 'question':
        return view.question ? (
          <>
            <QuestionPanel
              question={view.question}
              stage={view.phase}
              endsAt={phaseEndsAt}
              answered={view.answeredCount}
              playerCount={view.players.length}
              onSkip={next}
            />
            <div>
              <Button variant="secondary" onClick={() => dispatch(endRequested())}>
                End game
              </Button>
            </div>
          </>
        ) : null;
      case 'reveal':
        return view.question && view.reveal ? (
          <RevealPanel question={view.question} reveal={view.reveal} isLastQuestion={view.question.number === view.question.total} onNext={next} />
        ) : null;
      case 'scoreboard':
        return view.question ? (
          <ScoreboardPanel questionNumber={view.question.number} total={view.question.total} leaderboard={view.leaderboard} onNext={next} />
        ) : null;
      case 'ended':
        return (
          <FinalPanel
            quizTitle={view.quizTitle}
            leaderboard={view.leaderboard}
            resultsReady={result !== null}
            error={commandError}
            onDownload={() => result && downloadJson(resultsFilename(result.game.quizTitle, result.game.endedAt), result)}
            onNewGame={() => dispatch(newGameRequested())}
          />
        );
    }
  }

  return (
    <HostLayout quizTitle={view?.quizTitle} connection={connection} notice={view?.phase === 'ended' ? null : commandError}>
      {body()}
    </HostLayout>
  );
}
