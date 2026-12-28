// The color and icon of a group, a stack or a pinned folder (10-sidebar.js). Pure helpers, tested.
(() => {
  // Vivaldi's own keys and order: a stack's color is Vivaldi's, so its menus show the same one.
  const COLORS = [["color1", "Gray"], ["color2", "Blue"], ["color3", "Red"], ["color4", "Yellow"], ["color5", "Green"],
    ["color6", "Pink"], ["color7", "Purple"], ["color8", "Cyan"], ["color9", "Orange"]];

  const draw = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  const ICONS = {
    star: draw('<path d="m12 4 2.5 5 5.5.8-4 3.9.95 5.5L12 16.6l-4.95 2.6L8 13.7 4 9.8 9.5 9z"/>'),
    heart: draw('<path d="M12 19.5 5.3 12.8a4.2 4.2 0 0 1 6-5.9l.7.7.7-.7a4.2 4.2 0 0 1 6 5.9z"/>'),
    bookmark: draw('<path d="M7 4.5h10v15l-5-4-5 4z"/>'),
    flag: draw('<path d="M6 20V4.5h11.5l-2.5 4 2.5 4H6"/>'),
    bell: draw('<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1H5z"/><path d="M10.5 20h3"/>'),
    bolt: draw('<path d="M13 4 6 13.5h5L10.5 20l7.5-9.5h-5.5z"/>'),
    fire: draw('<path d="M12 4c.5 3.5 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.5 1 2 1.5 2C11 9.5 10.5 6.5 12 4z"/>'),
    sun: draw('<circle cx="12" cy="12" r="3.5"/><path d="M12 4v1.5M12 18.5V20M4 12h1.5M18.5 12H20M6.3 6.3l1.1 1.1M16.6 16.6l1.1 1.1M6.3 17.7l1.1-1.1M16.6 7.4l1.1-1.1"/>'),
    moon: draw('<path d="M19 14a7.5 7.5 0 1 1-9-9 6 6 0 0 0 9 9z"/>'),
    cloud: draw('<path d="M7.5 18a3.5 3.5 0 0 1-.3-7A5 5 0 0 1 17 11.5a3.25 3.25 0 0 1-.5 6.5z"/>'),
    leaf: draw('<path d="M6 18C4.5 10 10 5.5 19 5.5c0 9-4.5 14-11.5 11.5"/><path d="M5 20c1.5-4.5 4-7 8-9"/>'),
    globe: draw('<circle cx="12" cy="12" r="7.5"/><path d="M4.5 12h15M12 4.5c4.5 4.5 4.5 10.5 0 15-4.5-4.5-4.5-10.5 0-15z"/>'),
    pin: draw('<path d="M12 20c-4-4.5-6-7.2-6-10a6 6 0 0 1 12 0c0 2.8-2 5.5-6 10z"/><circle cx="12" cy="10" r="2"/>'),
    home: draw('<path d="m4.5 11.5 7.5-7 7.5 7"/><path d="M6.5 10v9.5h11V10"/><path d="M10 19.5V14h4v5.5"/>'),
    work: draw('<rect x="4.5" y="8" width="15" height="11" rx="2"/><path d="M9 8V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2M4.5 13h15"/>'),
    cart: draw('<path d="M4 5h2.5l2 10.5h8.5l2-7.5H7"/><circle cx="9.5" cy="19" r="1"/><circle cx="16" cy="19" r="1"/>'),
    card: draw('<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M4 10h16M7 14.5h3"/>'),
    gift: draw('<path d="M5.5 12v7.5h13V12M4.5 8.5h15V12h-15zM12 8.5v11"/><path d="M12 8.5C9 8.5 7.5 7.5 8 6s3-1.5 4 2.5c1-4 3.5-4 4-2.5s-1 2.5-4 2.5z"/>'),
    book: draw('<path d="M12 7c-2-1.5-4.5-2-7.5-2v13c3 0 5.5.5 7.5 2 2-1.5 4.5-2 7.5-2V5c-3 0-5.5.5-7.5 2zM12 7v13"/>'),
    pen: draw('<path d="m5 19 1-4L16 5l3 3L9 18z"/><path d="m14 7 3 3"/>'),
    code: draw('<path d="m8.5 7.5-4.5 4.5 4.5 4.5M15.5 7.5l4.5 4.5-4.5 4.5M13.5 5.5l-3 13"/>'),
    chart: draw('<path d="M4.5 4.5v15h15M8.5 16v-4M12.5 16V8M16.5 16v-6"/>'),
    calendar: draw('<rect x="4.5" y="6" width="15" height="13.5" rx="2"/><path d="M4.5 10.5h15M8.5 4v3.5M15.5 4v3.5"/>'),
    clock: draw('<circle cx="12" cy="12" r="7.5"/><path d="M12 7.5V12l3 2"/>'),
    mail: draw('<rect x="4" y="6" width="16" height="12" rx="2"/><path d="m4.5 7.5 7.5 6 7.5-6"/>'),
    chat: draw('<path d="M6.5 5h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H11l-4 3.5V16h-.5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>'),
    camera: draw('<path d="M4 9a2 2 0 0 1 2-2h2l1.5-2h5L16 7h2a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3"/>'),
    music: draw('<path d="M9 17V6l9.5-1.5v11"/><circle cx="7" cy="17" r="2"/><circle cx="16.5" cy="15.5" r="2"/>'),
    video: draw('<rect x="4" y="6" width="16" height="12" rx="2"/><path d="m10.5 9.5 4 2.5-4 2.5z"/>'),
    game: draw('<path d="M8 7.5h8a4.5 4.5 0 0 1 4.5 5c-.2 2.5-1 4.5-2.5 4.5s-2-2.5-3.5-2.5h-5C8 14.5 7.5 17 6 17s-2.3-2-2.5-4.5a4.5 4.5 0 0 1 4.5-5zM8.5 9.5v3M7 11h3M15.5 11h.01"/>'),
    key: draw('<circle cx="8.5" cy="15.5" r="3.5"/><path d="m11 13 7.5-7.5M15.5 8.5l2.5 2.5"/>'),
    lock: draw('<rect x="5.5" y="10.5" width="13" height="9" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
    cup: draw('<path d="M5 8.5h11V14a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10h1.5a2 2 0 0 1 0 4H16M8.5 4v1.5M12.5 4v1.5"/>'),
    plane: draw('<path d="m4 11.5 16-7-5.5 15.5-3-6.5z"/><path d="M11.5 13.5 20 4.5"/>'),
    person: draw('<circle cx="12" cy="8.5" r="3.5"/><path d="M5.5 19.5a6.5 6.5 0 0 1 13 0"/>'),
  };

  // The saved looks with one group's changed: {color, icon}, "" takes one away. An id outlives its group (a folder in
  // the trash can come back), so only the groups changed last are kept.
  const MOST = 500;
  const put = (looks, id, change) => {
    const look = Object.fromEntries(Object.entries({ ...looks.get(id), ...change }).filter(([, value]) => value));
    const rest = [...looks].filter(([other]) => other !== id);
    return new Map([...rest, ...(Object.keys(look).length ? [[id, look]] : [])].slice(-MOST));
  };

  // What the icon field holds when it is one emoji, or "".
  const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const fromField = (text) => {
    const trimmed = text.trim();
    return [...segments.segment(trimmed)].length === 1 && /\p{Emoji_Presentation}|\p{Extended_Pictographic}|\u20E3/u.test(trimmed) ? trimmed : "";
  };

  window.__vm.looks = { COLORS, ICONS, put, fromField };
})();
