import {Composition, staticFile} from 'remotion';
import {TextBehindSubject, Caption} from './TextBehindSubject';

// Example caption track — edit text/timings, or generate from a transcript
// (native captions or Whisper). `from`/`to` are in seconds.
const captions: Caption[] = [
  {text: 'Random', from: 0.0, to: 1.2, colors: ['#ffffff', '#e9e9e9']},
  {text: 'CLIENTS', from: 0.6, to: 2.0, colors: ['#ffd15c', '#ff5a1f']},
  {text: "If you're", from: 2.0, to: 3.2, colors: ['#8fb7ff', '#2f6bff']},
  {text: 'on Instagram', from: 3.0, to: 4.6, colors: ['#ffd15c', '#ff5a1f']},
];

// Set these to your real files placed in remotion/public/
const FPS = 30;
const DURATION_SECONDS = 5;

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="TextBehindSubject"
      component={TextBehindSubject}
      durationInFrames={FPS * DURATION_SECONDS}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{
        backgroundSrc: staticFile('input.mp4'),
        subjectSrc: staticFile('subject_alpha.webm'),
        captions,
      }}
    />
  );
};
