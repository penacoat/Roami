import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { palette } from './tokens';

// heart for likes: filled red when liked
export function Heart({ liked }: { liked: boolean }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" aria-hidden>
      <Path
        d="M 12 20 C 12 20 3 14 3 8.5 C 3 5.5 5.5 3.5 8.2 3.5 C 10 3.5 11.3 4.6 12 6 C 12.7 4.6 14 3.5 15.8 3.5 C 18.5 3.5 21 5.5 21 8.5 C 21 14 12 20 12 20 Z"
        fill={liked ? palette.red : 'none'}
        stroke={liked ? palette.red : palette.primary}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// speech bubble for comments: filled when the comments are open
export function CommentBubble({ open }: { open: boolean }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" aria-hidden>
      <Path
        d="M 5 4 H 19 Q 21 4 21 6 V 15 Q 21 17 19 17 H 10 L 5 21 V 17 Q 3 17 3 15 V 6 Q 3 4 5 4 Z"
        fill={open ? palette.primary : 'none'}
        stroke={palette.primary}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </Svg>
  );
}
