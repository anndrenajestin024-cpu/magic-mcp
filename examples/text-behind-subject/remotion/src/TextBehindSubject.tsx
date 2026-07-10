import {
  AbsoluteFill,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import React from 'react';

/**
 * "Text behind subject" kinetic-caption effect.
 *
 * Layer order (back to front):
 *   1. background  — the ORIGINAL footage
 *   2. caption     — big animated words, sitting BEHIND the person
 *   3. subject     — the SAME footage with its background removed (matte.py → alpha WebM)
 *
 * Because layer 3 is the person cut out on transparency, the words in layer 2
 * are occluded by the person but still float in front of the room. That is the
 * whole trick — no per-frame masking inside Remotion; the alpha video does it.
 */

export type Caption = {
  text: string;
  /** absolute seconds in the clip */
  from: number;
  to: number;
  /** two-color gradient for the word fill */
  colors?: [string, string];
};

export type Props = {
  backgroundSrc: string; // e.g. staticFile('input.mp4')
  subjectSrc: string; // e.g. staticFile('subject_alpha.webm')
  captions: Caption[];
};

const CaptionWord: React.FC<{caption: Caption}> = ({caption}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const [c1, c2] = caption.colors ?? ['#ffffff', '#ffffff'];

  // Pop-in: spring scale + slight rise, quick fade at the tail.
  const enter = spring({frame, fps, config: {damping: 12, mass: 0.6}});
  const scale = interpolate(enter, [0, 1], [0.6, 1]);
  const rise = interpolate(enter, [0, 1], [40, 0]);

  const lifeFrames = (caption.to - caption.from) * fps;
  const opacity = interpolate(
    frame,
    [0, 4, Math.max(5, lifeFrames - 5), lifeFrames],
    [0, 1, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  return (
    <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
      <div
        style={{
          transform: `translateY(${rise}px) scale(${scale})`,
          opacity,
          fontFamily: '"Arial Black", Inter, system-ui, sans-serif',
          fontWeight: 900,
          fontSize: 190,
          letterSpacing: -4,
          lineHeight: 0.9,
          textTransform: 'none',
          background: `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)`,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
          textShadow: '0 10px 30px rgba(0,0,0,0.35)',
          filter: 'drop-shadow(0 6px 14px rgba(0,0,0,0.45))',
          textAlign: 'center',
          padding: '0 40px',
        }}
      >
        {caption.text}
      </div>
    </AbsoluteFill>
  );
};

export const TextBehindSubject: React.FC<Props> = ({
  backgroundSrc,
  subjectSrc,
  captions,
}) => {
  const {fps} = useVideoConfig();
  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      {/* 1. Background: the original footage.
          NOTE: each video gets its OWN AbsoluteFill wrapper. Two bare
          <OffthreadVideo>s as siblings don't composite alpha correctly —
          the wrapper gives each an independent stacking context. */}
      <AbsoluteFill>
        <OffthreadVideo src={backgroundSrc} />
      </AbsoluteFill>

      {/* 2. Captions BEHIND the subject */}
      {captions.map((cap, i) => (
        <Sequence
          key={i}
          from={Math.round(cap.from * fps)}
          durationInFrames={Math.max(1, Math.round((cap.to - cap.from) * fps))}
        >
          <CaptionWord caption={cap} />
        </Sequence>
      ))}

      {/* 3. Subject on top — transparent WebM from matte.py.
          `transparent` is REQUIRED, else OffthreadVideo flattens alpha onto black. */}
      <AbsoluteFill>
        <OffthreadVideo src={subjectSrc} transparent />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
