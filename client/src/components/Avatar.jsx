// Studio portraits. Keep the same identity in the room list, chat and Catch up.
const PORTRAITS = [
  { bg: '#f6bb8d', skin: '#d98857', hair: '#3b2524', shirt: '#994a42', long: true, curls: true },
  { bg: '#aed0d0', skin: '#f3b67e', hair: '#58352a', shirt: '#24676b', glasses: true },
  { bg: '#beb8e9', skin: '#a95c3f', hair: '#241e2a', shirt: '#e2b46c', long: true, bun: true },
  { bg: '#e6be93', skin: '#e8a676', hair: '#31252b', shirt: '#366463', beard: true },
  { bg: '#95b6dc', skin: '#c0784d', hair: '#27262a', shirt: '#343e66', glasses: true },
  { bg: '#e9a7a6', skin: '#b36342', hair: '#392228', shirt: '#816583' },
  { bg: '#efe3ab', skin: '#96533b', hair: '#39282f', shirt: '#1a6d5b', long: true, glasses: true },
  { bg: '#c4ccad', skin: '#efaf83', hair: '#843825', shirt: '#b14b35', long: true }
];

function portraitFor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  const face = PORTRAITS[((hash ^ (hash >>> 12)) >>> 0) % PORTRAITS.length];
  const colors = PORTRAITS[(hash >>> 3) % PORTRAITS.length];
  return { ...face, bg: colors.bg, shirt: colors.shirt };
}

export default function Avatar({ name = '?', size = 32 }) {
  const { bg, skin, hair, shirt, long, curls, bun, beard, glasses } = portraitFor(name.trim().toLowerCase());
  return (
    <span className="avatar" aria-hidden="true" style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" width="100%" height="100%" focusable="false">
        <rect width="64" height="64" fill={bg} />
        <g fill={hair}>
          {long ? <rect x="10" y="10" width="45" height="49" rx="21" />
            : <rect x="13" y="8" width="38" height="32" rx="15" />}
          {bun && <circle cx="40" cy="11" r="12" />}
          {curls && <>
            <circle cx="16" cy="19" r="8" />
            <circle cx="15" cy="35" r="10" />
            <circle cx="49" cy="26" r="12" />
          </>}
        </g>
        <path fill={shirt} d="M4 67q1-16 22-19h13q19 3 22 19Z" />
        <rect fill={skin} x="26" y="40" width="13" height="15" rx="6" />
        <path fill="#452620" opacity=".2" d="M26 41h13v7l-13 4Z" />
        <g fill={skin}>
          <circle cx="15" cy="33" r="4" />
          <circle cx="49" cy="33" r="4" />
          <rect x="16" y="13" width="32" height="35" rx="15" />
        </g>
        <g fill={hair}>
          <path d={long
            ? 'M14 33Q9 5 33 6Q54 5 50 35Q42 27 39 18Q33 24 14 28Z'
            : 'M14 31Q5 14 20 11Q26 3 34 7Q46 1 49 11Q57 16 49 29L45 19Q37 24 23 20L17 23Z'} />
          {beard && <path d="M16 32Q21 41 32 40Q45 41 48 31Q48 49 32 49Q17 49 16 32Z" />}
        </g>
        <g fill="#2a1d20">
          <ellipse cx="25" cy="31" rx="1.6" ry="2" />
          <ellipse cx="39" cy="31" rx="1.6" ry="2" />
        </g>
        <g fill="none" stroke="#312027" strokeWidth="1.7" strokeLinecap="round">
          <path d="M22 27l5-.5m9 0 5 .5" />
          <path stroke={beard ? '#fff0d9' : '#70372e'} d="M28 39q4 4 8 0" />
          {glasses && <>
            <circle cx="24" cy="31" r="6" />
            <circle cx="40" cy="31" r="6" />
            <path d="M30 31h4" />
          </>}
        </g>
      </svg>
    </span>
  );
}
