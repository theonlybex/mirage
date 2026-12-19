// SPDX-License-Identifier: MIT
import type { CommentView, StepLine } from '../../view-types.js';
import { Icon } from '../components/Icon.js';
import type { IconName } from '../components/icon-names.js';
import { Spinner } from '../components/Spinner.js';
import { buildStages, type StageRow, type StageState, type StageView } from './stages.js';

/** A stage that isn't the one going on shows its newest rows; the earlier ones fold away. */
const SHOWN = 3;
/** The stage going on shows more: this is where the person is looking. */
const SHOWN_CURRENT = 12;

const clock = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const STATE_WORDS: Record<StageState, string> = { waiting: 'Not started', running: 'Going on', done: 'Done', failed: 'Didn’t work' };
const COMMENT_TEXT: Record<CommentView['kind'], [label: string | null, icon: IconName]> = {
  comment: [null, 'rate_review'],
  guess: ['Guess', 'alt_route'],
  question: ['Question for you', 'add_comment'],
  concern: ['Concern', 'warning'],
  warning: ['Warning', 'warning'],
};

function StageMark({ stage, number }: { stage: StageView; number: number }) {
  const { state } = stage;
  return (
    <span className="stage__mark" aria-hidden="true">
      {state === 'running' ? <Spinner size={20} /> : state === 'done' ? <Icon name="check" size={20} /> : state === 'failed' ? <Icon name="error" size={20} filled /> : number}
    </span>
  );
}

function Row({ row }: { row: StageRow }) {
  if (row.kind === 'comment') {
    const [label, icon] = COMMENT_TEXT[row.comment.kind];
    return (
      <li className="stage__row stage__row--comment" data-kind={row.comment.kind}>
        <Icon name={icon} size={18} />
        <p className="stage__say">
          {label && <strong>{label}: </strong>}
          {row.comment.text}
        </p>
        <time className="stage__time" dateTime={row.at}>
          {clock(row.at)}
        </time>
      </li>
    );
  }
  const { line } = row;
  const words = { running: 'Running', done: 'Done', failed: 'Didn’t work', denied: 'Held back' }[line.status];
  return (
    <li className="stage__row" data-status={line.status}>
      <span className="stage__dot" aria-hidden="true" />
      <p className="stage__step">
        <span className="visually-hidden">{words}: </span>
        {line.label}
        {line.status === 'failed' && line.detail && <span className="stage__detail">{line.detail}</span>}
        {line.status === 'denied' && <span className="stage__detail">Held back: your word was passed on</span>}
      </p>
      <time className="stage__time" dateTime={row.at}>
        {clock(row.at)}
      </time>
    </li>
  );
}

/**
 * The edit from its first stage at the top to its last at the bottom: each stage with how far it has got, what Claude
 * did in it and what Claude said about it, as it happens.
 */
export function StageList({ steps, comments }: { steps: readonly StepLine[]; comments: readonly CommentView[] }) {
  const stages = buildStages(steps, comments);
  return (
    <section className="stages" aria-labelledby="stages-title">
      <h2 id="stages-title" className="stages__title">
        How the edit is going
      </h2>
      <ol className="stages__list">
        {stages.map((stage, i) => {
          const shown = stage.current ? SHOWN_CURRENT : SHOWN;
          const earlier = stage.rows.slice(0, Math.max(0, stage.rows.length - shown));
          const latest = stage.rows.slice(earlier.length);
          return (
            <li key={stage.id} className="stage" data-state={stage.state} data-current={stage.current || undefined} aria-current={stage.current ? 'step' : undefined}>
              <StageMark stage={stage} number={i + 1} />
              <div className="stage__body">
                <h3 className="stage__title">
                  {stage.title}
                  <span className="visually-hidden"> — {STATE_WORDS[stage.state]}</span>
                </h3>
                {stage.rows.length === 0 ? (
                  <p className="stage__about">{stage.about}</p>
                ) : (
                  <>
                    {earlier.length > 0 && (
                      <details className="stage__earlier">
                        <summary>
                          {earlier.length} earlier {earlier.length === 1 ? 'step' : 'steps'}
                        </summary>
                        <ol className="stage__rows">
                          {earlier.map((r) => (
                            <Row key={r.key} row={r} />
                          ))}
                        </ol>
                      </details>
                    )}
                    <ol className="stage__rows" aria-live={stage.current ? 'polite' : undefined}>
                      {latest.map((r) => (
                        <Row key={r.key} row={r} />
                      ))}
                    </ol>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
