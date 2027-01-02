// Their prices, and a quote or an invoice from them as a clean PDF. The sums are
// worked out here, never by the AI. Bank, card and account numbers have no place
// in it: whoever sends it adds those.
const fs = require("node:fs");
const path = require("node:path");
const { secret } = require("./brain");

const most = { prices: 200, rows: 60, text: 200 };
const line = (text, length = most.text) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, length).trim();
const plain = (text) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const safe = (text) => String(text ?? "").replace(/[&<>"']/g, (one) => `&#${one.charCodeAt(0)};`);
// A long run of digits is an account or a card, whatever it's called.
const account = (text) => secret(String(text ?? "")) || /\d(?:[ -]?\d){9,}/.test(String(text ?? "")) || /\b(?:iban|swift|bic|routing|rekening|account (?:no|number))\b/i.test(String(text ?? ""));
const homes = { IDR: "id-ID", EUR: "de-DE", GBP: "en-GB", JPY: "ja-JP", AUD: "en-AU", SGD: "en-SG", MYR: "ms-MY", INR: "en-IN" };
function money(amount, currency) {
  const whole = ["IDR", "JPY", "KRW", "VND"].includes(currency) || Number.isInteger(amount);
  return new Intl.NumberFormat(homes[currency] || "en-US", { style: "currency", currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(amount).replace(/\u00a0/g, " ");
}
const cents = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

class Prices {
  // `pdf` turns a page into a file, `home` is where papers go without a project.
  constructor(file, { pdf, home, on = () => true, now = Date.now } = {}) {
    Object.assign(this, { file, pdf, home, on, now });
  }
  get data() {
    if (!this.kept) {
      try {
        const { prices, from, papers } = JSON.parse(fs.readFileSync(this.file, "utf8"));
        this.kept = { prices: (prices || []).filter((one) => one?.name && Number.isFinite(one.price)), from: from || {}, papers: papers || { quote: 0, invoice: 0 } };
      } catch {
        this.kept = { prices: [], from: {}, papers: { quote: 0, invoice: 0 } };
      }
    }
    return this.kept;
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file + ".new", JSON.stringify(this.data, null, 1));
    fs.renameSync(this.file + ".new", this.file);
  }
  find(name) {
    const wanted = plain(name);
    return this.data.prices.find((one) => plain(one.name) === wanted) || this.data.prices.find((one) => wanted.length > 3 && (plain(one.name).includes(wanted) || wanted.includes(plain(one.name))));
  }
  words(one) {
    return `${one.name}: ${money(one.price, one.currency)}${one.unit ? ` per ${one.unit}` : ""}${one.note ? ` (${one.note})` : ""}`;
  }
  about(text) {
    if (!this.on() || !/\b(?:prices?|pricing|rates?|cost|costs|quote|quotation|invoice|bill|charge|budget|offer|harga|penawaran)\b/i.test(text) || !this.data.prices.length) return;
    return "Their own prices, kept with prices. Use these and never make one up:\n" + this.data.prices.slice(0, 40).map((one) => "- " + this.words(one)).join("\n");
  }
  sums({ items, currency, discount = 0, tax = 0 }) {
    const rows = (Array.isArray(items) ? items : []).slice(0, most.rows).map((one) => {
      const known = this.find(one.name);
      const price = Number(one.price ?? known?.price);
      if (!line(one.name) || !Number.isFinite(price) || price < 0) throw Error(`There is no price for “${line(one.name) || "one of the items"}”. Ask them for it.`);
      const count = Number(one.count ?? 1);
      if (!(count > 0 && count < 1e6)) throw Error(`How many of “${line(one.name)}” isn’t clear.`);
      return { name: line(one.name), note: line(one.note), count, unit: line(one.unit || known?.unit, 20), price, total: cents(price * count), currency: known && one.price === undefined ? known.currency : undefined };
    });
    if (!rows.length) throw Error("Give items, at least one.");
    const own = new Set(rows.map((one) => one.currency).filter(Boolean));
    const unit = String(currency || [...own][0] || "USD").toUpperCase();
    if (!/^[A-Z]{3}$/.test(unit)) throw Error("currency is three letters, such as USD or IDR.");
    if ([...own].some((one) => one !== unit)) throw Error(`Some prices are in ${[...own].join(" and ")}, and this is in ${unit}. Ask them which one counts.`);
    const part = (value, name) => {
      const n = Number(value) || 0;
      if (n < 0 || n > 100) throw Error(`${name} is a percentage from 0 to 100.`);
      return n;
    };
    const less = part(discount, "discount"),
      more = part(tax, "tax");
    const sum = cents(rows.reduce((all, one) => all + one.total, 0));
    const off = cents((sum * less) / 100);
    const added = cents(((sum - off) * more) / 100);
    return { rows, currency: unit, sum, less, off, more, added, total: cents(sum - off + added) };
  }
  page(kind, number, args, sums) {
    const { from } = this.data;
    const day = (at) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const m = (amount) => safe(money(amount, sums.currency));
    const many = sums.rows.some((one) => one.count !== 1 || one.unit);
    const block = (title, all) => `<div><small>${title}</small>${all.filter(Boolean).map((one) => `<p>${safe(one)}</p>`).join("")}</div>`;
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${safe(number)}</title><style>
@page { size: A4; margin: 0 }
* { box-sizing: border-box; margin: 0 }
body { color: #111; font: 400 10.5pt/1.5 "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", Arial, sans-serif; padding: 20mm 20mm 18mm }
header { align-items: flex-end; display: flex; justify-content: space-between; margin-bottom: 16mm }
h1 { font: 600 30pt/1 "SF Pro Display", "Segoe UI Variable Display", "Segoe UI", Arial, sans-serif; letter-spacing: -0.03em }
header p { color: #666; text-align: right }
.who { display: grid; gap: 10mm; grid-template-columns: 1fr 1fr; margin-bottom: 12mm }
small { color: #777; display: block; font-size: 8.5pt; margin-bottom: 1mm }
.who p:first-of-type { font-weight: 600 }
table { border-collapse: collapse; width: 100% }
th { border-bottom: 0.4mm solid #111; color: #777; font-size: 8.5pt; font-weight: 400; padding: 0 0 2.5mm; text-align: left }
td { border-bottom: 0.2mm solid #ddd; padding: 3.2mm 0; vertical-align: top }
td i { color: #777; display: block; font-size: 9pt; font-style: normal }
tr { break-inside: avoid }
.n { font-variant-numeric: tabular-nums; padding-left: 5mm; text-align: right; white-space: nowrap }
.sum { break-inside: avoid; margin: 5mm 0 0 auto; width: 78mm }
.sum p { display: flex; justify-content: space-between; padding: 1mm 0 }
.sum .all { border-top: 0.4mm solid #111; font-size: 14pt; font-weight: 600; letter-spacing: -0.01em; margin-top: 2mm; padding-top: 3mm }
.note { break-inside: avoid; margin-top: 14mm; max-width: 120mm; white-space: pre-line }
</style></head><body>
<header><h1>${kind === "invoice" ? "Invoice" : "Quote"}</h1><p>${safe(number)}<br>${day(this.now())}${args.until ? `<br>${kind === "invoice" ? "Due" : "Valid until"} ${safe(line(args.until, 40))}` : ""}</p></header>
<div class="who">${block("From", [from.name, from.address, from.email])}${block("For", [line(args.client), line(args.project)])}</div>
<table><thead><tr><th>What</th>${many ? '<th class="n">How many</th><th class="n">Each</th>' : ""}<th class="n">Amount</th></tr></thead><tbody>
${sums.rows.map((one) => `<tr><td>${safe(one.name)}${one.note ? `<i>${safe(one.note)}</i>` : ""}</td>${many ? `<td class="n">${one.count}${one.unit ? " " + safe(one.unit) : ""}</td><td class="n">${m(one.price)}</td>` : ""}<td class="n">${m(one.total)}</td></tr>`).join("\n")}
</tbody></table>
<div class="sum">${sums.off || sums.added ? `<p><span>Sum</span><span>${m(sums.sum)}</span></p>` : ""}${sums.off ? `<p><span>Discount ${sums.less}%</span><span>−${m(sums.off)}</span></p>` : ""}${sums.added ? `<p><span>Tax ${sums.more}%</span><span>${m(sums.added)}</span></p>` : ""}<p class="all"><span>Total</span><span>${m(sums.total)}</span></p></div>
${args.note ? `<p class="note">${safe(String(args.note).slice(0, 1200))}</p>` : ""}
</body></html>`;
  }
  async use(args = {}) {
    if (!this.on()) return "Remembering is turned off in Settings.";
    const { do: act } = args;
    const { data } = this;
    if (act === "list") return (data.prices.length ? data.prices.map((one) => this.words(one)).join("\n") : "No prices are kept yet.") + (data.from.name ? `\nPapers come from: ${[data.from.name, data.from.address, data.from.email].filter(Boolean).join(", ")}` : "\nWho papers come from isn’t known yet. Ask for the name before the first one.");
    if (act === "set") {
      const price = Number(args.price);
      if (!line(args.name) || !Number.isFinite(price) || price < 0) return "Give name and price.";
      const currency = String(args.currency || data.prices[0]?.currency || "").toUpperCase();
      if (!/^[A-Z]{3}$/.test(currency)) return "Give currency, three letters such as USD or IDR.";
      if (account(args.name) || account(args.note)) return "Not kept. Account numbers have no place here.";
      const one = { name: line(args.name, 80), price, currency, unit: line(args.unit, 20), note: line(args.note) };
      const at = data.prices.findIndex((x) => plain(x.name) === plain(one.name));
      const was = data.prices[at];
      if (at >= 0) data.prices[at] = one;
      else if (data.prices.push(one) > most.prices) data.prices.shift();
      this.save();
      return `Kept: ${this.words(one)}.${was ? ` It was ${money(was.price, was.currency)}.` : ""}`;
    }
    if (act === "remove") {
      const one = this.find(args.name);
      if (!one) return "There is no price of that name.";
      data.prices.splice(data.prices.indexOf(one), 1);
      this.save();
      return `“${one.name}” is out of the list.`;
    }
    if (act === "from") {
      if ([args.name, args.address, args.email].some(account)) return "Not kept. Account numbers have no place here.";
      data.from = { name: line(args.name || data.from.name, 80), address: line(args.address ?? data.from.address), email: line(args.email ?? data.from.email, 80) };
      this.save();
      return `Papers come from ${data.from.name} now.`;
    }
    if (act === "quote" || act === "invoice") {
      if (!data.from.name) return "First ask whose name goes on it, and keep that with do from.";
      if (!line(args.client)) return "Give client, who it is for.";
      if (account(args.note) || (args.items || []).some((one) => account(one.note) || account(one.name))) return "Nothing was made. There’s an account or card number in it, and Marvis doesn’t write those. Leave it out, and tell them to add it themselves.";
      let sums;
      try {
        sums = this.sums(args);
      } catch (error) {
        return "Nothing was made. " + error.message;
      }
      const year = new Date(this.now()).getFullYear();
      const count = (data.papers[act] || 0) + 1;
      const number = line(args.number, 30) || `${act === "invoice" ? "INV" : "Q"}-${year}-${String(count).padStart(3, "0")}`;
      const folder = args.folder && path.isAbsolute(args.folder) ? args.folder : this.home();
      const name = `${act === "invoice" ? "Invoice" : "Quote"} ${number} ${line(args.client, 50)}`.replace(/[<>:"/\\|?*]/g, "").trim();
      let file = path.join(folder, name + ".pdf");
      for (let i = 2; fs.existsSync(file); i++) file = path.join(folder, `${name} (${i}).pdf`);
      fs.mkdirSync(folder, { recursive: true });
      await this.pdf(this.page(act, number, args, sums), file);
      if (!args.number) data.papers[act] = count;
      this.save();
      return `It’s made: ${file}. Total ${money(sums.total, sums.currency)}${sums.off ? `, after ${sums.less}% off` : ""}${sums.added ? `, with ${sums.more}% tax` : ""}. Open it for them and tell them the total.${act === "invoice" ? " How to pay isn’t on it. They add their bank details themselves." : ""} Send it to nobody unless they ask.`;
    }
    return "do is list, set, remove, from, quote or invoice.";
  }
  clear() {
    this.kept = undefined;
    fs.rmSync(this.file, { force: true });
  }
}
const string = (description) => ({ type: "string", description });
const pricesTool = {
  name: "prices",
  description:
    "Their price list, and quotes and invoices as PDF made from it. `set` keeps or changes a price, `remove` takes one out, `list` shows all, `from` keeps whose name, address and mail stand on the papers. `quote` and `invoice` make the PDF: a price left out comes from the list, and the sums are worked out for you. Never make up a price, ask for it. Never put in bank, card or account numbers.",
  parameters: {
    type: "object",
    properties: {
      do: { type: "string", enum: ["list", "set", "remove", "from", "quote", "invoice"] },
      name: string("The item, or with from the person or company"),
      price: { type: "number" },
      currency: string("Three letters, such as USD or IDR"),
      unit: string("Per what, such as hour, video or page"),
      note: string("With a price, a few words. With a quote, what is included, how many revisions, when it is ready"),
      address: string("With from"),
      email: string("With from"),
      client: string("Who the quote or invoice is for"),
      project: string("What it is about"),
      items: { type: "array", items: { type: "object", properties: { name: { type: "string" }, count: { type: "number" }, unit: { type: "string" }, price: { type: "number", description: "Only if it isn’t the one in the list" }, note: { type: "string" } }, required: ["name"] } },
      discount: { type: "number", description: "Percent" },
      tax: { type: "number", description: "Percent" },
      until: string("Valid until, or due, as a date in words"),
      number: string("Only if they give one"),
      folder: string("Full path of a folder, such as the project’s own"),
    },
    required: ["do"],
    additionalProperties: false,
  },
};
module.exports = { Prices, pricesTool, money };
