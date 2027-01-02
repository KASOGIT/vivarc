// Tidy: which open tabs go together, and under which name. Pure helpers, tested.
// A topic is a word several tabs share: one of their titles, or the name of their site. Rules only, nothing leaves the
// browser.
(() => {
  const { groupOf, nameOf, tiled } = window.__vm.stacks;
  // The name Tidy gave a tab's stack. A stack that still has it is Tidy's to change: renamed, it is the user's.
  const MARK = "vivarcTidy";
  const OTHER = "Other";
  const markOf = (tab) => {
    try { return JSON.parse(tab?.vivExtData || "{}")[MARK]; } catch (_) { return undefined; }
  };

  // Words that say nothing of the topic, in English and French: small words, then the web's own.
  const STOP = new Set(`the and for with from you your this that are was not but all how what why who when where can our out new its has have
    more about into over will just get use one two best top free
    les des une pour avec dans sur par est pas que qui quoi vous votre vos nous notre nos son ses leur aux comment pourquoi plus tout tous
    www com org net html php http https web site page pages home homepage index main welcome login signin sign log app apps online official
    search recherche results query untitled accueil bienvenue connexion
    pull request requests issue issues commit commits actions runs blob tree watch wiki other`.split(/\s+/));
  const SITES = new Map(["GitHub", "GitLab", "YouTube", "LinkedIn", "ChatGPT", "OpenAI"].map((name) => [name.toLowerCase(), name]));
  const SUFFIX = new Set(["co", "com", "org", "net", "gov", "gouv", "edu", "ac", "ne", "or", "go"]); // co.uk, com.br
  const capital = (word) => (word === word.toLowerCase() ? word[0].toUpperCase() + word.slice(1) : word);
  const keyOf = (word) => word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const counts = (key) => key.length > 2 && /\p{L}/u.test(key) && !STOP.has(key);

  // The name in an address: "github" for github.com and gist.github.com, "example" for example.co.uk. None for an
  // address that is not on the web, or a number.
  const siteOf = (url) => {
    if (!/^https?:$/.test(url?.protocol) || /^[\d.]+$|:/.test(url.hostname)) return "";
    const parts = url.hostname.replace(/^www\./, "").split(".");
    const suffix = parts.length > 2 && parts.at(-1).length === 2 && SUFFIX.has(parts.at(-2)) ? 2 : 1;
    return parts.at(-1 - suffix) ?? parts[0];
  };
  // What a tab says: its title as runs of words (cut at punctuation), the words of its path, its site.
  const read = (tab) => {
    let url = null;
    try { url = new URL(tab.url); } catch (_) {}
    const title = tab.title || "";
    const address = /^\S+[./]\S+$/.test(title) && (tab.url || "").includes(title); // not loaded yet
    const runs = address ? [] : title.split(/\s[-–—]\s|[^\p{L}\p{M}\p{N}\s'’-]+/u)
      .map((run) => run.trim().split(/\s+/).filter(Boolean).map((word) => ({ word, key: keyOf(word) })));
    const path = (url?.pathname || "").split(/[^\p{L}\p{N}]+/u).map(keyOf);
    return { id: tab.id, runs, words: new Map(runs.flat().toReversed().map(({ word, key }) => [key, word])), path, site: siteOf(url) };
  };

  // The phrase the titles share from that word on, three words at most: "Stack Overflow", "Google Docs".
  const phrase = (key, tabs) => {
    const after = (tab) => tab.runs.map((run) => run.slice(run.findIndex((w) => w.key === key))).find((run) => run[0]?.key === key) ?? [];
    const [first, ...rest] = tabs.map(after);
    let length = 1;
    while (length < 3 && first[length] && counts(first[length].key) && rest.every((run) => run[length]?.key === first[length].key)) length += 1;
    return first.slice(0, length).map(({ word }) => word).join(" ");
  };

  // The tabs that share each word, or a site with it.
  const sharers = (tabs) => {
    const byWord = new Map();
    for (const tab of tabs) {
      for (const key of new Set([...tab.words.keys()].filter(counts).concat(tab.site || []))) {
        byWord.has(key) ? byWord.get(key).push(tab) : byWord.set(key, [tab]);
      }
    }
    return [...byWord].filter(([, sharing]) => sharing.length > 1);
  };
  // The best topic: a word that is in every title and every path (the owner of a repository) first, then the one most
  // tabs share, then a site that signs its titles, a word of the titles, a site alone.
  const topic = (shared) => shared.map(([key, sharing]) => {
    const titled = sharing.every((t) => t.words.has(key)), site = sharing.some((t) => t.site === key);
    const owner = !site && titled && sharing.every((t) => t.path.includes(key));
    return { key, sharing, titled, owner, rank: titled ? (site ? 2 : 1) : 0,
      at: owner ? sharing[0].path.indexOf(key) : [...sharing[0].words.keys()].toReversed().indexOf(key) };
  }).sort((a, b) => b.owner - a.owner || b.sharing.length - a.sharing.length || b.rank - a.rank || a.at - b.at)[0];

  // The stacks Tidy made and nobody renamed, by id.
  const madeStacks = (tabs) => {
    const stacks = Map.groupBy(tabs.filter(groupOf), groupOf);
    return new Set([...stacks].filter(([, members]) => members.some((t) => markOf(t) && markOf(t) === nameOf(members))).map(([id]) => id));
  };
  // groups: {name, ids}, the biggest first, then Other with what has no topic. alone: the tab left over when it is the
  // only one, which goes loose. Both empty when no loose tab would find a place. The stacks Tidy made are sorted again
  // with the loose tabs. isBound: the tabs that are not the open list's (the pins').
  const plan = (tabs, isBound) => {
    const none = { groups: [], alone: [] };
    const made = madeStacks(tabs);
    const stacks = Map.groupBy(tabs, groupOf);
    const isLoose = (t) => !groupOf(t) || stacks.get(groupOf(t)).length < 2;
    const pool = tabs.filter((t) => t.url && t.url !== "about:blank" && !t.pinned && !tiled(t) && !isBound(t) && (isLoose(t) || made.has(groupOf(t))))
      .sort((a, b) => a.index - b.index);
    const loose = new Set(pool.filter(isLoose).map((t) => t.id));
    if (!loose.size) return none;
    const groups = [];
    const rest = new Set(pool.map(read));
    let shared = sharers(rest);
    while (shared.length) {
      const { key, sharing, titled } = topic(shared);
      const name = titled ? phrase(key, sharing) : SITES.get(key) ?? sharing.map((t) => t.words.get(key)).find(Boolean) ?? key;
      groups.push({ name: capital(name), ids: sharing.map((t) => t.id) });
      for (const t of sharing) rest.delete(t);
      shared = shared.map(([word, all]) => [word, all.filter((t) => rest.has(t))]).filter(([, all]) => all.length > 1);
    }
    if (!groups.length) return none;
    const order = new Map(pool.map((t, i) => [t.id, i]));
    groups.sort((a, b) => b.ids.length - a.ids.length || order.get(a.ids[0]) - order.get(b.ids[0]));
    const left = [...rest].map((t) => t.id);
    if (left.length > 1) groups.push({ name: OTHER, ids: left });
    if (!groups.some(({ ids }) => ids.some((id) => loose.has(id)))) return none;
    return { groups, alone: left.length === 1 ? left : [] };
  };
  // A new page Vivaldi put in one of Tidy's stacks, beside the tab it was opened from.
  const stray = (tab, tabs) => !markOf(tab) && madeStacks(tabs).has(groupOf(tab));

  window.__vm.tidy = { MARK, plan, stray, madeStacks };
})();
