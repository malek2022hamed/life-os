const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const I = (d: string) => () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...P}>
    <path d={d} />
  </svg>
)

export const IcToday = I('M12 3v2M12 19v2M5 12H3M21 12h-2M6.3 6.3 4.9 4.9M19.1 19.1l-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z')
export const IcProjects = I('M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z')
export const IcSettings = I('M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4')
export const IcPlus = I('M12 5v14M5 12h14')
export const IcCheck = I('M5 12.5 10 17 19 7')
export const IcBack = I('M15 18 9 12l6-6')
export const IcStar = I('M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z')
export const IcTrash = I('M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3')
export const IcEdit = I('M4 20h4L19 9l-4-4L4 16zM14 6l4 4')
export const IcDownload = I('M12 4v11M7 10l5 5 5-5M5 20h14')
export const IcUpload = I('M12 20V9M7 14l5-5 5 5M5 4h14')
export const IcCalendar = I('M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M9 2v4M15 2v4M8 14h2M14 14h2M8 17h2')
export const IcSpaces = I('M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM2.5 13.5c1.5 2.5 18 -1 19-5')
export const IcFocus = I('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2')
export const IcNote = I('M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5')
export const IcLink = I('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1')
export const IcBook = I('M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7')
export const IcIdea = I('M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.5 1.5 1.4 1.5 2.1h4c0-.7.8-1.6 1.5-2.1A6 6 0 0 0 12 3z')
export const IcFlag = I('M5 21V4M5 4h11l-2 4 2 4H5')
export const IcPin = I('M9 4h6l-1 6 3 3H7l3-3zM12 13v8')
export const IcOpen = I('M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5')
export const IcLib = I('M4 4h4v16H4zM10 4h4v16h-4zM16 5l3.5-1 2 15-3.5 1z')
export const IcInsights = I('M4 20V10M10 20V4M16 20v-7M22 20H2')
export const IcHobby = I('M12 3l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.4 7.2 17.9l.9-5.4L4.2 8.7l5.4-.8z')
export const IcPlay = I('M7 4v16l13-8z')
export const IcClock = I('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2')
export const IcX = I('M6 6l12 12M18 6 6 18')
export const IcSearch = I('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4')
export const IcMinus = I('M5 12h14')
export const IcUp = I('M6 15l6-6 6 6')
export const IcDown = I('M6 9l6 6 6-6')
export const IcMore = I('M5 12h.01M12 12h.01M19 12h.01')
/** Any 24×24 stroke path, for template icons. */
export const Svg = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...P}>
    <path d={d} />
  </svg>
)
