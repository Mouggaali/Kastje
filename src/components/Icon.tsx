const PATHS = {
  vandaag: 'M12 9V7.6a2.6 2.6 0 1 0-2.6-2.6M12 9 2.5 17.5h19Z',
  plannen: 'M4 5.5h16v15H4zM4 10h16M8.5 3v4M15.5 3v4',
  outfits: 'M8.5 3 3.5 6l1.6 4L7 9.2V13h10V9.2l1.9.8 1.6-4-5-3a3.5 3.5 0 0 1-7 0ZM7.5 13 7 21h4l1-5 1 5h4l-.5-8',
  kast: 'M4 3h16v16H4zM12 3v16M9.5 10v2.5M14.5 10v2.5M6 19v2M18 19v2',
  inzicht: 'M4 20.5h16M6.5 20V12M12 20V4M17.5 20V8.5',
  duimOp: 'M7 10.5 11 3a2.3 2.3 0 0 1 2.3 2.6L12.8 9H19a1.8 1.8 0 0 1 1.8 2.2l-1.6 7.2A2 2 0 0 1 17.2 20H7zM7 10.5H3.5V20H7',
  duimNeer: 'M17 13.5 13 21a2.3 2.3 0 0 1-2.3-2.6l.5-3.4H5a1.8 1.8 0 0 1-1.8-2.2l1.6-7.2A2 2 0 0 1 6.8 4H17zM17 13.5h3.5V4H17',
  speld: 'M8 3h8l-1.2 6.5L18 13H6l3.2-3.5ZM12 13v8',
};

export type IconName = keyof typeof PATHS;

/** Eigen lijniconen, allemaal met dezelfde lijndikte. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
