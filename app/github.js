// What is public on GitHub, without an account. Only the words of a search and
// the names of repositories go there. Private ones can't be read.
const { createHash } = require("node:crypto");

const hosts = ["api.github.com", "raw.githubusercontent.com", "gist.githubusercontent.com", "codeload.github.com"];
const minute = 60000;
const person = "[a-z0-9][a-z0-9-]{0,38}";
const named = "[a-z0-9._-]{1,100}";
const pages = /^(?:about|collections|explore|features|login|marketplace|orgs|search|settings|sponsors|topics|trending)$/i;
const part = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

// The repository, folder or file these words point at.
function link(text) {
  const words = String(text ?? "").replace(/[“”]/g, '"');
  const gist = new RegExp(`\\bgist\\.github(?:usercontent)?\\.com/(?:(${person})/)?([0-9a-f]{20,40})\\b`, "i").exec(words);
  if (gist) return { gist: gist[2].toLowerCase(), owner: gist[1] || "", repo: "gist", url: gist[0] };
  const site = new RegExp(`\\b(raw\\.githubusercontent|github)\\.com/(${person})/(${named})((?:/[^\\s"'<>()]*)?)`, "i").exec(words);
  if (site && !pages.test(site[2])) {
    const raw = /^raw/i.test(site[1]);
    let rest = site[4].replace(/[?#].*$/, "").replace(/[.,;:!]+$/, "").split("/").filter(Boolean).map(part);
    const kind = raw ? "raw" : rest.shift();
    if (rest[0] === "refs" && rest[1] === "heads") rest = rest.slice(2);
    const inside = ["tree", "blob", "raw"].includes(kind) && rest.length > 0;
    return {
      owner: site[2],
      repo: site[3].replace(/[.,;:!]+$/, "").replace(/\.git$/i, ""),
      ref: inside ? rest[0] : undefined,
      path: inside ? rest.slice(1).join("/") : "",
      url: site[0],
    };
  }
  // “From owner/name”, and the lines that other tools print to copy.
  const short = new RegExp(`(?:\\b(?:from|repo|repository|github|skills? add|marketplace add)(?: the)? |^\\s*)(${person})/(${named})(?=$|[\\s,;!?]|\\.(?:\\s|$))`, "i").exec(words);
  if (short) return { owner: short[1], repo: short[2].replace(/\.+$/, "").replace(/\.git$/i, ""), path: "", url: short[1] + "/" + short[2] };
}
// The name git gives a file with this in it. It tells whether one came whole.
const hash = (data) => createHash("sha1").update(`blob ${data.length}\0`).update(data).digest("hex");

const idle = /^(?:a|an|and|any|are|as|at|be|best|by|can|could|do|does|for|from|get|good|great|have|help|helps|how|i|in|into|is|it|its|make|makes|making|me|my|new|nice|of|on|or|our|skill|skills|some|that|the|their|them|to|use|using|want|way|ways|what|which|with|you|your)$/;
const terms = (text) => [...new Set(String(text ?? "").toLowerCase().match(/[\p{L}\p{N}+#.-]+/gu) || [])].map((word) => word.replace(/^[.-]+|[.-]+$/g, "")).filter((word) => word && !idle.test(word));

class GitHub {
  constructor({ request = fetch, now = Date.now } = {}) {
    Object.assign(this, { request, now, kept: new Map() });
  }
  async get(url, { signal, most = 12e6, what = "That" } = {}) {
    const limit = AbortSignal.any([AbortSignal.timeout(20000), ...(signal ? [signal] : [])]);
    let res;
    try {
      res = await this.request(url, { signal: limit, credentials: "omit", headers: { Accept: url.startsWith("https://api.") ? "application/vnd.github+json" : "*/*" } });
    } catch (error) {
      signal?.throwIfAborted();
      throw Error("GitHub didn’t answer. Is this computer online?", { cause: error });
    }
    // A renamed repository leads to its new place. Nothing leads elsewhere.
    if (res.url && !hosts.includes(new URL(res.url).hostname)) throw Error("GitHub sent me somewhere else, so I stopped.");
    if ([403, 429].includes(res.status)) {
      const until = Number(res.headers.get("x-ratelimit-reset")) * 1000 - this.now();
      throw Error(`GitHub only lets me look so often without an account. Try again in ${until > minute ? Math.min(60, Math.ceil(until / minute)) + " minutes" : "a minute"}.`);
    }
    if (res.status === 404) throw Object.assign(Error(`${what} isn’t public on GitHub, or it doesn’t exist.`), { missing: true });
    if (!res.ok) throw Error(`GitHub answered with error ${res.status}.`);
    const parts = [];
    let size = 0;
    for await (const chunk of res.body ?? []) {
      if ((size += chunk.length) > most) throw Object.assign(Error(`${what} is too big.`), { big: true });
      parts.push(Buffer.from(chunk));
    }
    return Buffer.concat(parts);
  }
  // The same question within a few minutes gets the same answer.
  async api(path, options) {
    const known = this.kept.get(path);
    if (known && this.now() - known.at < 5 * minute) return known.data;
    const data = JSON.parse((await this.get("https://api.github.com/" + path, options)).toString("utf8"));
    if (this.kept.size > 40) this.kept.delete(this.kept.keys().next().value);
    this.kept.set(path, { data, at: this.now() });
    return data;
  }
  // Repositories with skills about something, the ones that fit best first.
  async search(text, { signal, count = 8 } = {}) {
    const words = terms(text).slice(0, 6);
    if (!words.length) throw Error("Say what the skill should be about.");
    const ask = (query) => this.api("search/repositories?per_page=30&q=" + encodeURIComponent(query), { signal }).then(({ items }) => items || []);
    const look = async (some) => {
      const both = await Promise.allSettled([ask(`${some.join(" ")} topic:agent-skills`), ask(`${some.join(" ")} skill in:name,description,topics`)]);
      const good = both.filter(({ status }) => status === "fulfilled");
      if (!good.length) throw both[0].reason;
      return good.flatMap(({ value }) => value);
    };
    let found = await look(words);
    // GitHub wants every word in one place. Fewer of them find more.
    if (found.length < 3 && words.length > 2) found = found.concat(await look(words.slice(0, 2)));
    const seen = new Set();
    return found
      .filter((one) => !one.archived && !one.fork && !seen.has(one.full_name) && seen.add(one.full_name))
      .map((one) => {
        const about = `${one.name} ${one.description || ""} ${(one.topics || []).join(" ")}`.toLowerCase();
        const fits = words.filter((word) => about.includes(word)).length / words.length;
        const titled = words.filter((word) => one.name.toLowerCase().includes(word)).length / words.length;
        const kind = /skill/.test(about) ? 1 : 0;
        return { one, score: 3 * fits + titled + kind + 0.7 * Math.log10(one.stargazers_count + 1) };
      })
      .filter(({ score }) => score >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, count)
      .map(({ one }) => ({ owner: one.owner.login, repo: one.name, path: "", ...told(one) }));
  }
  async repo({ owner, repo }, options) {
    const one = await this.api(`repos/${owner}/${repo}`, { ...options, what: `${owner}/${repo}` });
    return { owner: one.owner.login, repo: one.name, branch: one.default_branch, size: one.size, ...told(one) };
  }
  // Every file in it, or below one folder of a very big one.
  async files({ owner, repo, ref, path }, options) {
    const what = `${owner}/${repo}`;
    const read = (tree) => this.api(`repos/${owner}/${repo}/git/trees/${encodeURIComponent(tree)}?recursive=1`, { ...options, what });
    const blobs = ({ tree }, below = "") => tree.filter(({ type, mode }) => type === "blob" && mode !== "120000").map((one) => ({ path: below + one.path, sha: one.sha, size: one.size || 0 }));
    const all = await read(ref || "HEAD");
    if (!all.truncated) return blobs(all);
    if (!path) throw Error(`${what} is too big to look through. Give me the link to the folder with the skill.`);
    return blobs(await read(`${ref || "HEAD"}:${path}`), path + "/");
  }
  async file({ owner, repo, ref }, { path, sha, size }, options) {
    const url = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(ref || "HEAD")}/${path.split("/").map(encodeURIComponent).join("/")}`;
    const data = await this.get(url, { ...options, most: size + 1000, what: path });
    if (sha && hash(data) !== sha) throw Error(`${path} didn’t arrive whole.`);
    return data;
  }
  pack({ owner, repo, ref }, options) {
    return this.get(`https://codeload.github.com/${owner}/${repo}/zip/${encodeURIComponent(ref || "HEAD")}`, { ...options, most: 60e6, what: `${owner}/${repo}` });
  }
  async gist({ gist }, options) {
    const one = await this.api(`gists/${gist}`, { ...options, what: "That gist" });
    const files = [];
    for (const { filename, size, raw_url: url, content, truncated } of Object.values(one.files || {}).slice(0, 30)) {
      if (size > 400000) continue;
      files.push({ path: filename, data: truncated ? await this.get(url, options) : Buffer.from(content || "") });
    }
    return { files, about: one.description || "", owner: one.owner?.login || "" };
  }
}
function told(one) {
  return { about: String(one.description || "").replace(/\s+/g, " ").trim().slice(0, 300), stars: one.stargazers_count || 0, licence: one.license?.spdx_id && one.license.spdx_id !== "NOASSERTION" ? one.license.spdx_id : "" };
}
module.exports = { GitHub, link, hash, terms };
