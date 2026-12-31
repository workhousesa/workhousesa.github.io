// The Work House job board service (a Cloudflare Worker with one Durable Object that keeps the jobs).
//
// Public:
//   GET  /jobs              approved jobs that have not ended
//   POST /jobs              an employer sends a job; it waits for staff approval, and staff get a text message
// Staff (send the token from /login as "Authorization: Bearer <token>"):
//   POST /login   {name, password}       answers {token} that works for 12 hours. The manager leaves the name empty
//                                        (or "manager") and uses STAFF_PASSWORD; employees use their own name and password
//   GET  /staff/schedule                 the published shifts of the next 4 weeks, from Square
//   POST /staff/schedule {action: add | remove}   the manager puts a shift in Square and publishes it, or takes it off
//   GET  /staff/today                    manager: money, who is clocked in, and new people, for the Overview
//   GET  /staff/messages                 manager: the messages of the last week and who read them, and the positions, for the Remote page
//   POST /staff/messages {action: send | drop}    manager: a message that pops up on the employees' screens
//   GET  /staff/alerts                   the messages this person has not read; POST {seen: id} when read
//   GET  /staff/me                       your own account;  POST /staff/me {action: contact | login, ...} changes it
//   POST /logout                         ends this login on the service too, so its ticket is worthless afterwards
//   GET  /staff/jobs                     every job: waiting, approved, turned down
//   POST /staff/jobs/<id> {action, until}  action: approve | reject | remove.  until: YYYY-MM-DD, last day it shows
//   GET  /staff/reports?kind&q&from&to   everyone's reports, newest first, 50 at a time. Read only for employees
//   POST /staff/reports {id, kind, data} kind: incident | daily. Saves the report, then emails it; answers {emailed}
//   GET  /staff/inventory                every inventory with its items, and which items are on the reorder list
//   POST /staff/inventory {action}       itemAdd {list, name, have} | count {item, have} | reorder {item, qty, note} | unmark {item}
//                                        manager only: listAdd {name} | listSave {list, name} | listRemove {list} |
//                                        itemSave {item, name} | itemRemove {item}
//   GET  /staff/reorder                  what must be reordered, what is ordered, and the last 50 that are finished
//   POST /staff/reorder {id, action}     action: ordered | back (not ordered after all) | done (it arrived) | cancel (not needed)
//   GET  /staff/checkin?q                who is staying, who left lately (or who fits q), free bunks, prices, Square Terminals
//   GET  /staff/checkin?guest=<id>       one guest with payments. Of the ID number only the last 4, the manager can ask for all of it
//   POST /staff/checkin {action}         checkIn {guest, details, bunk, pay} | save {guest, details} | pay {guest, pay} | payCheck {pay} |
//                                        payCancel {pay} | move {guest, bunk} | leave {guest} | manager only: showId {guest} | forget {guest}
//                                        pay is {id, plan, amount, until, method, device, receipt}; the page picks the ids, so sending twice counts once
//   GET  /staff/connect                  manager only: are Square and Brivo connected, and what was found there (never the keys)
//   POST /staff/connect {action}         squareSave {token} | squareCheck | squareRemove |
//                                        squarePair {place, name} | squarePaired {id} | terminalRemove {id} |
//                                        brivoStart {key, client, secret}: answers {url}, Brivo's own login page | brivoCheck | brivoRemove |
//                                        brevoSave {key} | brevoSender {sender} | brevoCheck | brevoRemove
//   GET  /staff/cameras                  manager only: the cameras;  POST {action: save {id?, name, place, url} | remove {id}}
//   GET  /staff/donors                   manager: everything behind the donors' page;  POST /staff/donors {action} changes it, see donorDesk()
//   GET  /staff/notifications            manager: what failed in the system, and what works again;  POST {action: seen | done, key}
//   GET  /staff/give                     donations taken at the house;  POST {action: add {id, amount, name?, email?, method, device} | check | cancel, id}
//   GET  /give/open                      for donate.html: can people give by card now, and are gifts tax deductible
//   POST /give/start {amount, kind, name, company, email}   makes a payment page at Square: answers {id, url}. No card number ever comes here
//   GET  /give/receipt?id                the receipt of one donation, for whoever has its long id
//   GET  /give/back                      where the Square app returns to after a donation with the small reader. What it says is always checked with Square
//   GET  /staff/adjust                   who has a bunk and until when it is paid;  POST {action: time | excuse | staffOn | staffOff | staffGive, why}
//   GET  /staff/stays?q&from&to&show&skip  every check-in and check-out with its day and time; all=1 gives them all, to download
//   GET  /staff/accounting?year&fresh    the books: Square's sales and tax, expenses, payroll, tax reserve, day by day and month by month
//   POST /staff/accounting {action}      expense | tax | cat | remove | fileRemove | payroll | payrollPaid | payrollRemove | move | percent | count, see bookDesk()
//   GET  /staff/accounting/hours?from&to the hours worked, from Square, to fill in a payroll record
//   POST /staff/accounting/file?for&name a receipt (the picture or PDF itself is the body);  GET ?id gives it back
//   POST /donors/login {user, passcode}  a donor logs in on donors.html: answers {token}. That token opens nothing of the staff pages
//   GET  /donors/stats                   the numbers for donors.html: sums only, never a name of a resident. For the owner (owner.html) also the reports in full
//   GET  /staff/residents                every bunk with the name and phone number of who has it now, nothing else
//   POST /staff/residents {action: left, id, since}   the resident left: makes the bunk free. Cannot add or delete bunks
//                                        {action: fine, id, since, fine, cents, key}  charges the person in this bunk a fine; it is paid with or before the next rent
//   GET  /staff/bunks                    every bunk: free, taken (by whom) or out of use. The manager also gets the last 50 stays that ended
//   POST /staff/bunks {action: update, id}   emails the person in this bunk their bunk number and paid day, through Brevo
//   POST /staff/bunks {action}           manager only: add {place, from, to} | removeMany {place, from, to} |
//                                        give {id, name, note} | save {id, name, note} | free {id} | out {id, note} | back {id} | remove {id} |
//                                        fineAdd {name, amount} | fineRemove {id} (no longer a choice) | fineDrop {id} (someone does not have to pay it)
//   POST /staff/reports/<id> {action}    action: email (try the email again) | change {data, why, seen}, manager only
// Manager only:
//   POST /staff/jobs {job, until}        adds a job straight to the board;  /staff/jobs/<id> {action: edit, job, until} changes one
//   GET  /staff/log                      logins, wrong passwords and changes to the employee list
//   POST /staff/logout-all               ends every login, the manager's too
//   GET  /staff/admin                    employees, positions, pages and their checks, visits, counts
//   POST /staff/people {action: sync}    reads the employees from Square now (it also happens by itself every 10 minutes)
//   POST /staff/people/<id> {action}     action: password (a new one, the old one stops) | position {group} | remove (only who is not in Square)
//   POST /staff/groups {name, pages}     adds a position;  /staff/groups/<id> {action: save | remove | taskAdd {text} | taskRemove {task}}
//                                        tasks are the position's assignments: each needs an answer on every daily report
//   POST /staff/pages {action}           check: look at the pages now | lock: accept them as they are now
// Everyone:
//   GET  /brivo/callback                 Brivo sends the manager back here after the login there
//   POST /setup {code, look}             the set-up link: look answers {name}; without look it makes the password, once
//   POST /visit {page, first}            counts a page view. Totals per day only, nothing about the visitor
//   GET  /staff/open?page=<key>          every staff page asks this first: may this person open it, and is it really our page?
//
// Settings in Cloudflare (Settings > Variables and Secrets):
//   STAFF_PASSWORD   (secret)  the manager's emergency key: with the name "manager" it always works, also after the
//                              manager picked an own username and password on the Settings page
//   TWILIO_SID, TWILIO_TOKEN (secrets), TWILIO_FROM, ALERT_TO   for the text message alert, e.g. +12105551234.
//   REPORT_TO        where reports are emailed; more than one address with commas between. Each one must be a
//                    confirmed "destination address" in Cloudflare Email Service. REPORT_FROM is in wrangler.jsonc.
//   Without REPORT_TO reports are still saved and can be read on the staff Reports page, only the email is skipped.
//   Without the Twilio settings everything works, only the text message is skipped.

const MAX = { biz: 80, title: 100, phone: 30, pay: 60, where: 80, details: 600 };
const DAY = 86400000;
const WEEKS = 28; // days of schedule to show
const LONGEST = 12 * 3600000; // a login never lasts longer than this
const IDLE = 30 * 60000;     // and ends when it is not used for this long
const today = () => new Date().toISOString().slice(0, 10);
const addDays = n => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const clean = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, n);

// The report forms: [field, label, longest text, required]
const FORMS = {
  incident: { title: "Incident report", fields: [
    ["when", "When", 30, true], ["where", "Where", 100, true], ["type", "What kind", 60, true],
    ["people", "Who was involved", 300], ["what", "What happened", 3000, true], ["done", "What was done", 2000],
    ["called", "Was 911 called", 10, true]] },
  daily: { title: "Daily report", fields: [
    ["date", "Date", 10, true], ["shift", "Shift", 20, true], ["guests", "Men staying tonight", 6, true],
    ["checkins", "New check-ins", 6], ["checkouts", "Check-outs", 6], ["free", "Free beds", 6],
    ["cash", "Cash taken in ($)", 12], ["card", "Card payments ($)", 12],
    ["problems", "Problems or repairs needed", 2000], ["notes", "Notes for the next shift", 2000]] }
};

// What a stay costs, in cents. The same prices are on the home page and the policies page.
const PRICES = { night: { name: "1 night", cents: 2000 }, week: { name: "1 week", cents: 10000 }, month: { name: "1 month", cents: 32900 } };
for (let n = 2; n <= 12; n++) PRICES["m" + n] = { name: n + " months", cents: n * PRICES.month.cents }; // paid at once: m2 to m12
const ID_TYPES = ["Driver license", "State ID", "Passport", "Military ID", "Consular ID", "Permanent resident card", "Other"];
const dollars = cents => "$" + (cents / 100).toFixed(2);
// the last paid day after this plan, counted on from the day already paid for
function shiftDay(from, n, unit) {
  const d = new Date(from + "T00:00:00Z"), day = d.getUTCDate(); if (unit === "day") d.setUTCDate(day + n);
  else { d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); }
  return d.toISOString().slice(0, 10);
}
function paidTo(from, plan) {
  const d = new Date(from + "T00:00:00Z");
  const months = plan === "month" ? 1 : Number((/^m(\d+)$/.exec(plan) || [])[1]);
  if (months) { const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); }
  else d.setUTCDate(d.getUTCDate() + (plan === "week" ? 7 : 1));
  return d.toISOString().slice(0, 10);
}

// Every staff page there is. Menus and positions can only use these, never a loose link.
const PAGES = [
  { key: "admin", file: "staff-admin.html", name: "Admin", manager: true },
  { key: "bunkadmin", file: "staff-bunkadmin.html", name: "Bunks", manager: true },
  { key: "checkin", file: "staff-checkin.html", name: "Check-in", about: "Check people in and out, take their ID details, give them a bunk and take payments" },
  { key: "give", file: "staff-give.html", name: "Take a donation", about: "Take a donation by card, tap or cash with Square, and see the donations taken at the house with the names of the givers" },
  { key: "adjust", file: "staff-adjust.html", name: "Adjustments", about: "Add or take away paid days and months, excuse missed payments, and mark bunks of employees as not charged. This is the same as giving away money" },
  { key: "alerts", file: "staff-alerts.html", name: "Notifications", manager: true },
  { key: "remote", file: "staff-remote.html", name: "Remote", manager: true },
  { key: "donors", file: "staff-donors.html", name: "Donors", manager: true },
  { key: "accounting", file: "staff-accounting.html", name: "Accounting", about: "See all the money: sales and tax from Square, expenses, receipts, everyone's pay, and profit. They can add and remove records" },
  { key: "cameras", file: "staff-cameras.html", name: "Cameras", manager: true },
  { key: "connect", file: "staff-connect.html", name: "Connections", manager: true },
  { key: "bunks", file: "staff-bunks.html", name: "Bunks", about: "See every bunk, which numbers are free and who has the others. They cannot change a bunk" },
  { key: "stays", file: "staff-stays.html", name: "Check-ins and outs", about: "See the day and time everyone checked in and out, and who did it. They cannot change anything" },
  { key: "residents", file: "staff-residents.html", name: "Residents", about: "See who lives in each bunk now, with their phone number, give fines, and clear a bunk when the resident left. They cannot add or delete bunks" },
  { key: "jobs", file: "staff-jobs.html", name: "Job posts", about: "Approve, turn down and take down jobs" },
  { key: "incident", file: "staff-report.html?kind=incident", name: "Incident report", about: "Write and send an incident report" },
  { key: "daily", file: "staff-report.html?kind=daily", name: "Daily report", about: "Write and send a daily report" },
  { key: "reports", file: "staff-reports.html", name: "Reports", about: "Find, read, download and print everyone's reports. They cannot change a report" },
  { key: "inventory", file: "staff-inventory.html", name: "Inventory", about: "Count supplies, add items and mark what needs reordering" },
  { key: "reorder", file: "staff-reorder.html", name: "Reorder list", about: "See what needs reordering and mark it ordered or arrived" },
  { key: "schedule", file: "staff-schedule.html", name: "Schedule", everyone: true },
  { key: "settings", file: "staff-settings.html", name: "Settings", everyone: true }
];
const FILES = ["staff.html", "staff-setup.html", ...new Set(PAGES.map(p => p.file.split("?")[0]))];
const SHARED = ["api.js", "staff-guard.js", "staff.js", "app.js", "official.css"]; // used by every staff page
const ALSO = { "staff-checkin.html": ["idscan.js", "zxing.min.js"] }; // used by one page, and part of its code
const PUBLIC = ["index.html", "help.html", "jobs.html", "post-job.html", "involved.html", "policies.html"];
const localDay = (n = 0) => new Date(Date.now() - n * DAY).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });

export class JobStore {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY, status TEXT NOT NULL, type TEXT NOT NULL,
      biz TEXT, title TEXT, phone TEXT, pay TEXT, place TEXT, details TEXT,
      posted TEXT, until TEXT, created INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS hits (k TEXT NOT NULL, t INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS people (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, login TEXT NOT NULL UNIQUE,
      salt TEXT NOT NULL, hash TEXT NOT NULL, created INTEGER NOT NULL, last INTEGER,
      phone TEXT, email TEXT, grp TEXT, invite TEXT, invite_until INTEGER)`);
    // the manager has an account here too, with no password until one is picked on the Settings page
    this.sql.exec("INSERT OR IGNORE INTO people (id, name, login, salt, hash, created) VALUES ('manager', 'Manager', 'manager', ?, '', ?)", crypto.randomUUID(), Date.now());
    this.sql.exec("CREATE TABLE IF NOT EXISTS visits (day TEXT NOT NULL, page TEXT NOT NULL, views INTEGER NOT NULL, visits INTEGER NOT NULL, PRIMARY KEY (day, page))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS locks (file TEXT PRIMARY KEY, code TEXT, locked INTEGER, seen TEXT, checked INTEGER)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, pages TEXT NOT NULL)");
    this.sql.exec(`CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, by_id TEXT NOT NULL, by_name TEXT NOT NULL,
      data TEXT NOT NULL, created INTEGER NOT NULL, emailed INTEGER)`);
    // What an employee sent can never be changed or deleted: the database itself refuses, whoever asks (only the
    // note that it was emailed can be added). When the manager corrects a report, the new text goes in
    // report_edits with who, when and why, and the original stays as it was.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS report_edits (
      n INTEGER PRIMARY KEY AUTOINCREMENT, report TEXT NOT NULL, by_name TEXT NOT NULL, why TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS edits_no_change BEFORE UPDATE ON report_edits BEGIN SELECT RAISE(ABORT, 'changes cannot be changed'); END`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS edits_no_delete BEFORE DELETE ON report_edits BEGIN SELECT RAISE(ABORT, 'changes cannot be deleted'); END`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS reports_no_change BEFORE UPDATE OF id, kind, by_id, by_name, data, created ON reports
      BEGIN SELECT RAISE(ABORT, 'reports cannot be changed'); END`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS reports_no_delete BEFORE DELETE ON reports
      BEGIN SELECT RAISE(ABORT, 'reports cannot be deleted'); END`);
    this.sql.exec("CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, who TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS log (t INTEGER NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL)");
    // who approved, turned down or took down the job (added later, so older boards need the new column)
    if (!this.sql.exec("PRAGMA table_info(jobs)").toArray().some(c => c.name === "decided_by"))
      this.sql.exec("ALTER TABLE jobs ADD COLUMN decided_by TEXT");
    // employees come from Square: square is their id there, job their first job title, off = no longer active there
    if (!this.sql.exec("PRAGMA table_info(people)").toArray().some(c => c.name === "square")) {
      this.sql.exec("ALTER TABLE people ADD COLUMN square TEXT"); this.sql.exec("ALTER TABLE people ADD COLUMN job TEXT"); this.sql.exec("ALTER TABLE people ADD COLUMN off INTEGER NOT NULL DEFAULT 0");
    }
    // the assignments of a position: [{id, text}] (added later too)
    if (!this.sql.exec("PRAGMA table_info(groups)").toArray().some(c => c.name === "tasks"))
      this.sql.exec("ALTER TABLE groups ADD COLUMN tasks TEXT NOT NULL DEFAULT '[]'");
    // positions are the job titles of Square: square is the id of the job there (null: made here before, or no longer in Square),
    // chosen = 0 until the manager picked its pages. Until then people keep the position they had
    if (!this.sql.exec("PRAGMA table_info(groups)").toArray().some(c => c.name === "square")) {
      this.sql.exec("ALTER TABLE groups ADD COLUMN square TEXT"); this.sql.exec("ALTER TABLE groups ADD COLUMN chosen INTEGER NOT NULL DEFAULT 1");
    }
    // supplies: separate inventories, their items, and everything that was ever put on the reorder list. A reorder
    // keeps the names it had, so it still reads right after an item or inventory is renamed or removed.
    // status: open (must be ordered) | ordered | done (arrived) | cancelled
    this.sql.exec("CREATE TABLE IF NOT EXISTS inventories (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, created INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, list TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE, have INTEGER, created INTEGER NOT NULL, UNIQUE (list, name))");
    this.sql.exec(`CREATE TABLE IF NOT EXISTS reorders (
      id TEXT PRIMARY KEY, item TEXT NOT NULL, item_name TEXT NOT NULL, list_name TEXT NOT NULL, qty TEXT, note TEXT,
      status TEXT NOT NULL, by_name TEXT NOT NULL, created INTEGER NOT NULL,
      ordered_by TEXT, ordered INTEGER, ended_by TEXT, ended INTEGER)`);
    // for the donors' page. ledger: money the manager writes down by hand, kind in | out. repairs: state needed | working | done
    this.sql.exec("CREATE TABLE IF NOT EXISTS donors (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, salt TEXT NOT NULL, hash TEXT NOT NULL, created INTEGER NOT NULL, mailed INTEGER, last INTEGER, visits INTEGER NOT NULL DEFAULT 0, role TEXT NOT NULL DEFAULT 'donor')"); // role donor | owner
    this.sql.exec("CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, day TEXT NOT NULL, kind TEXT NOT NULL, cat TEXT NOT NULL, what TEXT NOT NULL, cents INTEGER NOT NULL, by_name TEXT NOT NULL, created INTEGER NOT NULL)");
    // for the Accounting page. sub is which tax it was (cat Taxes), period the year an income tax payment is for.
    // A payroll record puts its own two lines in the ledger, "<id>:w" the wages and "<id>:t" the taxes the house pays on top
    if (!this.sql.exec("PRAGMA table_info(ledger)").toArray().some(c => c.name === "sub")) { this.sql.exec("ALTER TABLE ledger ADD COLUMN sub TEXT"); this.sql.exec("ALTER TABLE ledger ADD COLUMN period TEXT"); }
    this.sql.exec(`CREATE TABLE IF NOT EXISTS payroll (id TEXT PRIMARY KEY, day TEXT NOT NULL, start TEXT NOT NULL, stop TEXT NOT NULL, gross INTEGER NOT NULL, income INTEGER NOT NULL, theirs INTEGER NOT NULL, ours INTEGER NOT NULL,
      jobless INTEGER NOT NULL, paid TEXT, by_name TEXT NOT NULL, created INTEGER NOT NULL)`); // income tax and theirs were kept back from the pay; ours and jobless come on top; paid is the day the taxes went out
    this.sql.exec("CREATE TABLE IF NOT EXISTS reserve (id TEXT PRIMARY KEY, day TEXT NOT NULL, cents INTEGER NOT NULL, what TEXT NOT NULL, by_name TEXT NOT NULL, created INTEGER NOT NULL)"); // below zero: taken out
    this.sql.exec("CREATE TABLE IF NOT EXISTS counts (day TEXT PRIMARY KEY, cents INTEGER NOT NULL, note TEXT NOT NULL, by_name TEXT NOT NULL, created INTEGER NOT NULL)"); // the cash someone counted at the end of a day
    // receipts, cut in parts because one value in this database can be at most 2 MB. owner is the ledger line or payroll record
    this.sql.exec("CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, by_name TEXT NOT NULL, created INTEGER NOT NULL)");
    this.sql.exec("CREATE INDEX IF NOT EXISTS files_owner ON files (owner)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS file_parts (file TEXT NOT NULL, n INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (file, n))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS repairs (id TEXT PRIMARY KEY, title TEXT NOT NULL, about TEXT NOT NULL, cost INTEGER NOT NULL, have INTEGER NOT NULL, urgent INTEGER NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL, done INTEGER)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS updates (id TEXT PRIMARY KEY, day TEXT NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL, mailed INTEGER)");
    // links: the keys of other services (square, brivo), scrambled before they get here; info is what was found there
    this.sql.exec("CREATE TABLE IF NOT EXISTS links (id TEXT PRIMARY KEY, keys TEXT NOT NULL, info TEXT, problem TEXT, checked INTEGER NOT NULL)");
    // messages from the manager. grp is the position it is for, null for everyone; reads is who pressed "I read it"
    this.sql.exec("CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, text TEXT NOT NULL, grp TEXT, grp_name TEXT, by_name TEXT NOT NULL, created INTEGER NOT NULL, dropped INTEGER)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS reads (message TEXT NOT NULL, who TEXT NOT NULL, name TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (message, who))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS cameras (id TEXT PRIMARY KEY, name TEXT NOT NULL, place TEXT NOT NULL, url TEXT NOT NULL, created INTEGER NOT NULL)");
    // bunks: state is free | taken | out (out of use). place is the room or house, "" when there is only one.
    // stays keeps who had which bunk and when, also after the bunk is deleted
    this.sql.exec("CREATE TABLE IF NOT EXISTS bunks (id TEXT PRIMARY KEY, place TEXT NOT NULL COLLATE NOCASE, number INTEGER NOT NULL, state TEXT NOT NULL, name TEXT, note TEXT, since INTEGER, guest TEXT, UNIQUE (place, number))");
    // guests: the people who checked in. paid_until is the day their paid time ends; payments keep the name they had
    this.sql.exec(`CREATE TABLE IF NOT EXISTS guests (id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE, phone TEXT, email TEXT, id_type TEXT NOT NULL, id_number TEXT NOT NULL,
      em_name TEXT, em_phone TEXT, notes TEXT, paid_until TEXT, created INTEGER NOT NULL, by_name TEXT NOT NULL, seen INTEGER NOT NULL, mailed INTEGER, mailed_by TEXT)`);
    // status: waiting (the card terminal is asking) | paid | cancelled (nothing was charged)
    this.sql.exec(`CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, guest TEXT NOT NULL, name TEXT NOT NULL, plan TEXT NOT NULL, cents INTEGER NOT NULL, method TEXT NOT NULL, status TEXT NOT NULL,
      until TEXT, device TEXT, checkout TEXT, receipt TEXT, problem TEXT, team TEXT, by_name TEXT NOT NULL, created INTEGER NOT NULL, done INTEGER)`);
    // the part of a payment that was for fines (added later); cents is always the whole amount
    if (!this.sql.exec("PRAGMA table_info(payments)").toArray().some(c => c.name === "fines")) this.sql.exec("ALTER TABLE payments ADD COLUMN fines INTEGER NOT NULL DEFAULT 0");
    // a donation is a payment too: plan gift, guest "gift:<id>", email for the thank-you, thanked when that went out
    if (!this.sql.exec("PRAGMA table_info(payments)").toArray().some(c => c.name === "thanked")) { this.sql.exec("ALTER TABLE payments ADD COLUMN email TEXT"); this.sql.exec("ALTER TABLE payments ADD COLUMN thanked INTEGER"); }
    if (!this.sql.exec("PRAGMA table_info(payments)").toArray().some(c => c.name === "link")) { this.sql.exec("ALTER TABLE payments ADD COLUMN contact TEXT"); this.sql.exec("ALTER TABLE payments ADD COLUMN link TEXT"); } // contact: who gave for a company; link: Square's payment page (method online)
    // fine_types: the fines the manager made. fines: the ones people got, with the name and amount of that moment.
    // state: open (must be paid with or before the next rent) | paid | removed. payment is the one that pays it, also while that one is waiting
    this.sql.exec("CREATE TABLE IF NOT EXISTS fine_types (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, cents INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS fines (id TEXT PRIMARY KEY, guest TEXT NOT NULL, name TEXT NOT NULL, bunk TEXT NOT NULL, what TEXT NOT NULL, cents INTEGER NOT NULL, state TEXT NOT NULL, payment TEXT, by_name TEXT NOT NULL, created INTEGER NOT NULL)");
    this.sql.exec("CREATE INDEX IF NOT EXISTS fines_guest ON fines (guest, state)");
    this.sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS one_waiting ON payments (guest) WHERE status = 'waiting'");
    this.sql.exec("CREATE TABLE IF NOT EXISTS stays (id TEXT PRIMARY KEY, bunk TEXT NOT NULL, place TEXT NOT NULL, number INTEGER NOT NULL, name TEXT NOT NULL, started INTEGER NOT NULL, by_name TEXT NOT NULL, ended INTEGER, ended_by TEXT)");
    // the time of day the paid time ends, and the door (Brivo): door is want | stop, or null when this person never got access.
    // brivo is their id there; door_sent what Brivo was told last, so only changes are sent; door_invited the email that got the phone pass
    const has = this.sql.exec("PRAGMA table_info(guests)").toArray().map(c => c.name);
    for (const [c, t] of Object.entries({ paid_time: "TEXT", door: "TEXT", brivo: "TEXT", door_sent: "TEXT", door_group: "TEXT", door_invited: "TEXT", door_again: "INTEGER", door_problem: "TEXT", door_tried: "INTEGER", remind_soon: "TEXT", remind_last: "TEXT", remind_at: "INTEGER", remind_tried: "INTEGER", banned: "TEXT", banned_by: "TEXT", banned_at: "INTEGER" })) if (!has.includes(c)) this.sql.exec(`ALTER TABLE guests ADD COLUMN ${c} ${t}`);
    // a bunk of an employee is not charged. The mark holds the time the bunk was given, so it ends by itself when the bunk is freed
    if (!this.sql.exec("PRAGMA table_info(bunks)").toArray().some(c => c.name === "staff_since")) this.sql.exec("ALTER TABLE bunks ADD COLUMN staff_since INTEGER");
    this.sql.exec("CREATE TABLE IF NOT EXISTS adjusts (id TEXT PRIMARY KEY, name TEXT NOT NULL, number INTEGER NOT NULL, what TEXT NOT NULL, why TEXT NOT NULL, by_name TEXT NOT NULL, created INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS door_gone (brivo TEXT PRIMARY KEY, name TEXT NOT NULL)"); // details deleted here, still to delete in Brivo
    // the Notifications page: one line for everything that can fail. fixed is when it worked again
    this.sql.exec("CREATE TABLE IF NOT EXISTS failures (key TEXT PRIMARY KEY, area TEXT NOT NULL, text TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, times INTEGER NOT NULL, fixed INTEGER, seen INTEGER, told INTEGER)");
    this.leases = new Map();
    this.sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS one_reorder ON reorders (item) WHERE status IN ('open', 'ordered')");
  }
  // something failed (text), or works again (no text)
  failed(key, area, text) {
    const now = Date.now(), old = this.sql.exec("SELECT * FROM failures WHERE key = ?", key).toArray()[0];
    if (!text) { if (old && !old.fixed) this.sql.exec("UPDATE failures SET fixed = ? WHERE key = ?", now, key); return; }
    if (old && !old.fixed) this.sql.exec("UPDATE failures SET text = ?, last = ?, times = times + 1 WHERE key = ?", text, now, key);
    else this.sql.exec("INSERT INTO failures (key, area, text, first, last, times) VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT (key) DO UPDATE SET area = excluded.area, text = excluded.text, first = excluded.first, last = excluded.last, times = 1, fixed = NULL, seen = NULL, told = NULL", key, area, text, now, now);
    this.sql.exec("DELETE FROM failures WHERE fixed < ?", now - 90 * DAY);
  }
  // simple limiter: at most `max` events with key k in the last `ms`
  limited(k, max, ms, peek) { // peek: only look, don't count this one
    const now = Date.now();
    this.sql.exec("DELETE FROM hits WHERE t < ?", now - DAY);
    const n = this.sql.exec("SELECT COUNT(*) AS n FROM hits WHERE k = ? AND t > ?", k, now - ms).one().n;
    if (n >= max) return true;
    if (peek) return false;
    this.sql.exec("INSERT INTO hits (k, t) VALUES (?, ?)", k, now);
    return false;
  }
  // a report as it reads now, with the original and the list of changes beside it
  withEdits(r) {
    if (!r) return null;
    const edits = this.sql.exec("SELECT by_name, why, data, created FROM report_edits WHERE report = ? ORDER BY n", r.id).toArray();
    return { ...r, original: r.data, data: edits.length ? edits[edits.length - 1].data : r.data, edits };
  }
  rows(where = "", more = "", ...args) {
    return this.sql.exec(`SELECT id, status, type, biz, title, phone, pay, place AS "where", details, posted, until, created${more} FROM jobs ${where} ORDER BY created DESC`, ...args).toArray();
  }
  // one change to the bunks; answers {ok, what} (what goes in the log) or {error}
  bunk(a) {
    const one = (q, ...x) => this.sql.exec(q, ...x).toArray()[0], label = b => `bunk ${b.number}${b.place ? ` (${b.place})` : ""}`;
    if (a.action === "add" || a.action === "removeMany") {
      const range = `${a.from === a.to ? "bunk " + a.from : `bunks ${a.from} to ${a.to}`}${a.place ? ` (${a.place})` : ""}`;
      const there = this.sql.exec("SELECT * FROM bunks WHERE place = ? AND number BETWEEN ? AND ? ORDER BY number", a.place, a.from, a.to).toArray();
      if (a.action === "removeMany") {
        const taken = there.filter(b => b.state === "taken").map(b => b.number);
        if (taken.length) return { error: `Someone still has bunk ${taken.slice(0, 10).join(", ")}${taken.length > 10 ? " and more" : ""}. Make those free first.` };
        if (!there.length) return { error: "There are no bunks with those numbers." };
        this.sql.exec("DELETE FROM bunks WHERE place = ? AND number BETWEEN ? AND ?", a.place, a.from, a.to);
        return { ok: true, count: there.length, what: "Deleted " + range };
      }
      const have = new Set(there.map(b => b.number)), count = a.to - a.from + 1 - have.size;
      if (!count) return { error: "Those bunks are already there." };
      if (one("SELECT COUNT(*) AS n FROM bunks").n + count > 5000) return { error: "There is room for 5000 bunks." };
      for (let n = a.from; n <= a.to; n++) if (!have.has(n)) this.sql.exec("INSERT INTO bunks (id, place, number, state) VALUES (?, ?, ?, 'free')", crypto.randomUUID(), a.place, n);
      return { ok: true, count, what: "Added " + range };
    }
    const b = one("SELECT * FROM bunks WHERE id = ?", a.id);
    if (!b) return { error: "That bunk is no longer there." };
    if (a.action === "free" && a.since !== undefined && (b.state !== "taken" || b.since !== a.since)) return { error: `Bunk ${b.number} was just changed. Please look again.` }; // someone else may live there by now
    // each step only from the state it fits, so a bunk can never be given to two people
    const from = { give: ["free"], save: ["taken"], free: ["taken"], out: ["free"], back: ["out"], remove: ["free", "out"] }[a.action];
    if (!from) return { error: "unknown action" };
    if (!from.includes(b.state)) return { error: b.state === "taken" ? `Bunk ${b.number} belongs to ${b.name}. Make it free first.` : "This bunk was just changed. Please look again." };
    if (a.action === "give" || a.action === "save") {
      const other = one("SELECT * FROM bunks WHERE state = 'taken' AND name = ? COLLATE NOCASE AND id != ?", a.name, b.id);
      if (other) return { error: `${a.name} already has ${label(other)}. Make that one free first. If this is another person, add a middle initial.` };
    }
    const now = Date.now();
    if (a.action === "give") {
      this.sql.exec("UPDATE bunks SET state = 'taken', name = ?, note = ?, since = ?, guest = ? WHERE id = ?", a.name, a.note, now, a.guest || null, b.id);
      this.sql.exec("INSERT INTO stays (id, bunk, place, number, name, started, by_name) VALUES (?, ?, ?, ?, ?, ?, ?)", crypto.randomUUID(), b.id, b.place, b.number, a.name, now, a.by);
      return { ok: true, what: `Gave ${label(b)} to ${a.name}` };
    }
    if (a.action === "save") {
      this.sql.exec("UPDATE bunks SET name = ?, note = ? WHERE id = ?", a.name, a.note, b.id);
      if (b.guest) this.sql.exec("UPDATE guests SET name = ? WHERE id = ?", a.name, b.guest);
      this.sql.exec("UPDATE stays SET name = ? WHERE bunk = ? AND ended IS NULL", a.name, b.id);
      return { ok: true, what: `Changed ${label(b)}: ${a.name}` };
    }
    if (a.action === "remove") { this.sql.exec("DELETE FROM bunks WHERE id = ?", b.id); return { ok: true, what: "Deleted " + label(b) }; }
    if (a.action === "free" && b.guest && one("SELECT id FROM payments WHERE guest = ? AND status = 'waiting'", b.guest)) return { error: "A card payment is still waiting. Finish or cancel it on the Check-in page first." };
    if (a.action === "free") this.sql.exec("UPDATE stays SET ended = ?, ended_by = ? WHERE bunk = ? AND ended IS NULL", now, a.by, b.id);
    this.sql.exec("UPDATE bunks SET state = ?, name = NULL, guest = NULL, note = ?, since = ? WHERE id = ?", a.action === "out" ? "out" : "free", a.action === "out" ? a.note : null, a.action === "out" ? now : null, b.id);
    return { ok: true, what: a.action === "free" ? `Made ${label(b)} free, it was ${b.name}'s` : a.action === "out" ? `Took ${label(b)} out of use` : `Put ${label(b)} back in use` };
  }
  // the team as Square has it now. Someone who already had a login here keeps it, with the same password and position
  team(list, titles = [], complete = false) {
    const all = () => this.sql.exec("SELECT * FROM people WHERE id != 'manager'").toArray(), added = [], off = [];
    const groups = this.titles(titles, complete), only = l => l.length === 1 ? l[0] : null, same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
    for (const t of list) {
      const now = all(), free = now.filter(p => !p.square);
      const p = now.find(p => p.square === t.square) || (t.active && (only(free.filter(p => same(p.email, t.email))) || only(free.filter(p => same(p.phone, t.phone))) || only(free.filter(p => same(p.name, t.name)))));
      const title = t.job ? groups.find(g => g.square && g.square === t.jobId) || groups.find(g => same(g.name, t.job)) : null; // the job title in Square is the position
      // no title any more: no position any more. Someone who never had a title keeps what was given here
      const grpOf = p => title ? (title.chosen || !p || !p.grp ? title.id : p.grp) : t.job || !p || p.job ? null : p.grp, grp = grpOf(p);
      if (p) {
        this.sql.exec("UPDATE people SET square = ?, name = ?, phone = ?, email = ?, job = ?, off = ?, grp = ? WHERE id = ?", t.square, t.name, t.phone, t.email, t.job, t.active ? 0 : 1, grp, p.id);
        if (!t.active && !p.off) off.push(p);
      } else if (t.active) {
        let login = t.name.toLowerCase(), n = 2;
        while (login === "manager" || now.some(p => p.login === login)) login = `${t.name.toLowerCase()} ${n++}`;
        this.sql.exec("INSERT INTO people (id, name, login, salt, hash, created, phone, email, grp, square, job) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?)", crypto.randomUUID(), t.name, login, crypto.randomUUID(), Date.now(), t.phone, t.email, grp, t.square, t.job);
        added.push(t.name);
      }
    }
    for (const p of all()) if (p.square && !p.off && !list.some(t => t.square === p.square)) { this.sql.exec("UPDATE people SET off = 1 WHERE id = ?", p.id); off.push(p); }
    for (const p of off) this.sql.exec("DELETE FROM sessions WHERE who = ?", p.id);
    return { added, off: off.map(p => p.name) };
  }
  // a position for every job title in Square; answers all positions. complete: this is the whole list, so what is missing is gone there
  titles(list, complete) {
    const all = () => this.sql.exec("SELECT id, name, square, chosen FROM groups").toArray(), same = (a, b) => a.toLowerCase() === b.toLowerCase();
    if (complete) for (const g of all()) if (g.square && !list.some(t => t.id === g.square)) this.sql.exec("UPDATE groups SET square = NULL WHERE id = ?", g.id);
    for (const t of list) {
      const now = all(), mine = now.find(g => g.square === t.id), named = now.find(g => same(g.name, t.title));
      if (mine) { if (mine.name !== t.title && (!named || named === mine)) this.sql.exec("UPDATE groups SET name = ? WHERE id = ?", t.title, mine.id); }
      else if (!named) this.sql.exec("INSERT INTO groups (id, name, pages, square, chosen) VALUES (?, ?, '[]', ?, 0)", crypto.randomUUID(), t.title, t.id);
      else if (!named.square) this.sql.exec("UPDATE groups SET square = ? WHERE id = ?", t.id, named.id);
    }
    return all();
  }
  // check-in. guest() is everything about one person, with the bunk they have now
  guest(id) {
    const one = (q, ...x) => this.sql.exec(q, ...x).toArray()[0], g = one("SELECT * FROM guests WHERE id = ?", id);
    if (!g) return null;
    return { ...g, bunk: one("SELECT id, place, number, since, (staff_since = since) AS staff FROM bunks WHERE guest = ?", id) || null, payments: this.sql.exec("SELECT * FROM payments WHERE guest = ? ORDER BY created DESC", id).toArray(),
      fines: this.sql.exec("SELECT id, what, cents, bunk, by_name, created FROM fines WHERE guest = ? AND state = 'open' ORDER BY created", id).toArray() };
  }
  // corrections by hand. Nothing here is a payment, so the money in the books stays as it was
  adjust(a) {
    const one = (q, ...x) => this.sql.exec(q, ...x).toArray()[0]; if (one("SELECT id FROM adjusts WHERE id = ?", a.id)) return { ok: true }; // the same press sent twice
    const b = one("SELECT *, (staff_since = since) AS staff FROM bunks WHERE id = ?", a.bunk), gone = { error: "This bunk was just changed. Please look again." }; if (!b) return gone;
    const done = (name, what) => { this.sql.exec("INSERT INTO adjusts (id, name, number, what, why, by_name, created) VALUES (?, ?, ?, ?, ?, ?, ?)", a.id, name, b.number, what, a.why, a.by, Date.now()); return { ok: true, what: `Adjusted bunk ${b.number}, ${name}: ${what}. Reason: ${a.why}` }; };
    if (a.action === "staffGive") {
      const r = this.bunk({ action: "give", id: b.id, name: a.name, note: "Employee", by: a.by }); if (r.error) return r;
      this.sql.exec("UPDATE bunks SET staff_since = since WHERE id = ?", b.id); return done(a.name, "bunk of an employee, not charged");
    }
    if (b.state !== "taken" || b.since !== a.since) return gone;
    const g = b.guest && one("SELECT * FROM guests WHERE id = ?", b.guest), today = localDay();
    if (g && one("SELECT id FROM payments WHERE guest = ? AND status = 'waiting'", g.id)) return { error: "A payment is still waiting. Finish or cancel it on the Check-in page first." };
    if (a.action === "staffOn") { if (b.staff) return { ok: true }; this.sql.exec("UPDATE bunks SET staff_since = since WHERE id = ?", b.id); return done(b.name, "employee, not charged from now on"); }
    if (a.action === "staffOff") {
      if (!b.staff) return { ok: true }; this.sql.exec("UPDATE bunks SET staff_since = NULL WHERE id = ?", b.id);
      if (g && g.paid_until && g.paid_until < today) this.sql.exec("UPDATE guests SET paid_until = ? WHERE id = ?", today, g.id); // the free time is not charged afterwards
      return done(b.name, "no longer free, pays from today");
    }
    if (!g) return { error: `${b.name} was not checked in on the Check-in page, so no paid day is known.` };
    if (b.staff) return { error: `${b.name} is an employee and is not charged.` };
    if ((g.paid_until || "") !== a.was) return { error: "The paid day was just changed. Please look again." };
    let to;
    if (a.action === "excuse") { if (!(g.paid_until < today)) return { error: "There are no missed days." }; to = today; }
    else { if (a.n < 0 && !g.paid_until) return { error: "There is no paid time to take away." }; to = shiftDay(g.paid_until || today, a.n, a.unit); }
    this.sql.exec("UPDATE guests SET paid_until = ?, paid_time = COALESCE(paid_time, ?) WHERE id = ?", to, houseClock(Date.now()), g.id);
    const n = Math.abs(a.n), first = a.action === "excuse" ? "missed days excused" : `${a.n > 0 ? "added" : "took away"} ${n} ${a.unit}${n === 1 ? "" : "s"}`;
    return done(g.name, `${first}, paid until ${to} (was ${g.paid_until || "not paid"})`);
  }
  // someone who was here before: by ID number with first name, or by email
  known(number, name, email) {
    const plain = t => String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), first = t => String(t || "").trim().split(/\s+/)[0].toLowerCase();
    const l = this.sql.exec("SELECT id, name, email, id_number, seen, banned FROM guests ORDER BY seen DESC").toArray(), g = (plain(number).length > 2 && l.find(g => g.banned && plain(g.id_number) === plain(number))) || (plain(number).length > 2 && first(name) && l.find(g => plain(g.id_number) === plain(number) && first(g.name) === first(name))) || (email && l.find(g => (g.email || "").toLowerCase() === email.toLowerCase()));
    if (!g) return null;
    const b = this.sql.exec("SELECT number FROM bunks WHERE guest = ?", g.id).toArray()[0], s = this.sql.exec("SELECT COUNT(*) AS n, MAX(started) AS last FROM stays WHERE name = ? COLLATE NOCASE", g.name).one();
    return { id: g.id, name: g.name, banned: g.banned, bunk: b ? b.number : null, stays: s.n, last: s.last || g.seen };
  }
  owed(guest) { return this.sql.exec("SELECT COALESCE(SUM(cents), 0) AS n FROM fines WHERE guest = ? AND state = 'open'", guest).one().n; }
  // unpaid fines go along with every payment, so rent is never taken without them. p.fines is what the page showed for fines
  finesNo(guest, p) {
    const n = this.owed(guest);
    if (this.sql.exec("SELECT id FROM payments WHERE id = ?", p.id).toArray().length) return "";
    if (n !== p.fines) return `The fines of this person changed, they are now ${dollars(n)}. Fines must be paid with the rent. Please open this page again and look at the amount.`;
    return p.plan === "fines" && !n ? "There are no fines to pay." : "";
  }
  // a fine for whoever has this bunk now, or taking one away
  fine(a) {
    const one = (q, ...x) => this.sql.exec(q, ...x).toArray()[0];
    if (a.action === "typeAdd") {
      if (one("SELECT id FROM fine_types WHERE name = ?", a.name)) return { error: "There is already a fine with that name." };
      if (one("SELECT COUNT(*) AS n FROM fine_types").n >= 30) return { error: "There is room for 30 fines. Delete one first." };
      this.sql.exec("INSERT INTO fine_types (id, name, cents) VALUES (?, ?, ?)", crypto.randomUUID(), a.name, a.cents);
      return { ok: true, what: `Added the fine ${a.name}, ${dollars(a.cents)}` };
    }
    if (a.action === "typeRemove") {
      const t = one("SELECT * FROM fine_types WHERE id = ?", a.type); if (!t) return { ok: true };
      this.sql.exec("DELETE FROM fine_types WHERE id = ?", t.id); return { ok: true, what: `Deleted the fine ${t.name}` };
    }
    if (a.action === "drop") {
      const f = one("SELECT * FROM fines WHERE id = ?", a.id);
      if (!f || f.state !== "open") return { error: "That fine is already paid or removed." };
      if (f.payment) return { error: "A payment for this fine is waiting. Finish or cancel it on the Check-in page first." };
      this.sql.exec("UPDATE fines SET state = 'removed' WHERE id = ?", f.id);
      return { ok: true, what: `Took away the fine of ${f.name}: ${f.what}, ${dollars(f.cents)}` };
    }
    if (one("SELECT id FROM fines WHERE id = ?", a.id)) return { ok: true }; // the same press sent twice
    const b = one("SELECT * FROM bunks WHERE id = ?", a.bunk), t = one("SELECT * FROM fine_types WHERE id = ?", a.type);
    if (!b || b.state !== "taken" || b.since !== a.since) return { error: "This bunk was just changed. Please look again." };
    if (!b.guest) return { error: `${b.name} was not checked in on the Check-in page, so there is nobody to charge. Check them in first.` };
    if (!t || t.cents !== a.cents) return { error: "That fine was just changed. Please look again." };
    this.sql.exec("INSERT INTO fines (id, guest, name, bunk, what, cents, state, by_name, created) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)", a.id, b.guest, b.name, b.number + (b.place ? ", " + b.place : ""), t.name, t.cents, a.by, Date.now());
    return { ok: true, what: `Fined ${b.name}, bunk ${b.number}${b.place ? ` (${b.place})` : ""}: ${t.name}, ${dollars(t.cents)}` };
  }
  addPayment(g, p, by) {
    const now = Date.now(), old = this.sql.exec("SELECT guest FROM payments WHERE id = ?", p.id).toArray()[0];
    if (old) return old.guest === g.id ? "" : "Please try again.";
    if (this.sql.exec("SELECT id FROM payments WHERE guest = ? AND status = 'waiting'", g.id).toArray().length) return "A card payment is still waiting. Finish or cancel that one first.";
    const no = this.finesNo(g.id, p); if (no) return no;
    this.sql.exec("INSERT INTO payments (id, guest, name, plan, cents, method, status, until, device, receipt, team, by_name, created, fines) VALUES (?, ?, ?, ?, ?, ?, 'waiting', ?, ?, ?, ?, ?, ?, ?)",
      p.id, g.id, g.name, p.plan, p.cents + p.fines, p.method, p.until, p.device, p.receipt, p.team || null, by, now, p.fines);
    this.sql.exec("UPDATE fines SET payment = ? WHERE guest = ? AND state = 'open'", p.id, g.id);
    if (p.method === "square") this.settle(p.id, "paid");
    return "";
  }
  // paid or cancelled, once: only a payment that is still waiting moves the paid day
  settle(id, status, receipt, problem) {
    const p = this.sql.exec("SELECT * FROM payments WHERE id = ? AND status = 'waiting'", id).toArray()[0];
    if (!p) return false;
    this.sql.exec("UPDATE payments SET status = ?, done = ?, receipt = COALESCE(?, receipt), problem = ? WHERE id = ?", status, Date.now(), receipt || null, problem || null, id);
    this.sql.exec(status === "paid" ? "UPDATE fines SET state = 'paid' WHERE payment = ? AND state = 'open'" : "UPDATE fines SET payment = NULL WHERE payment = ? AND state = 'open'", id);
    if (status === "paid" && p.plan !== "fines") { // paying only fines gives no extra time
      const g = this.sql.exec("SELECT paid_until FROM guests WHERE id = ?", p.guest).toArray()[0];
      if (g) this.sql.exec("UPDATE guests SET paid_until = ?, paid_time = COALESCE(paid_time, ?) WHERE id = ?", p.plan === "other" ? p.until : paidTo(g.paid_until || localDay(), p.plan), houseClock(Date.now()), p.guest); // the first payment of a stay sets the time of day
    }
    return true;
  }
  desk(a) {
    const g = a.guest ? this.guest(a.guest) : null, d = a.details, gone = { error: "That person is no longer on the list." };
    const write = (id, x) => this.sql.exec("UPDATE guests SET name = ?, phone = ?, email = ?, id_type = ?, id_number = COALESCE(?, id_number), em_name = ?, em_phone = ?, notes = ?, seen = ? WHERE id = ?",
      x.name, x.phone, x.email, x.id_type, x.id_number || null, x.em_name, x.em_phone, x.notes, Date.now(), id);
    if (a.action === "checkIn") {
      if (g && g.bunk) { // the same form sent twice, or two people checking in the same person
        if (g.payments.some(p => p.id === a.pay.id)) return { ok: true, again: true };
        return { error: `${g.name} already has bunk ${g.bunk.number}.` };
      }
      const no = this.finesNo(a.guest, a.pay); if (no) return { error: no }; // fines from an earlier stay
      if (!g && !d.id_number) return { error: "Please type the ID number." };
      const no1 = g?.banned ? g : this.known(d.id_number || g?.id_number, d.name, d.email); // "do not rent" counts by ID number alone, and by email
      if (no1?.banned) return { error: `Do not rent to ${no1.name}: ${no1.banned} A manager can take this mark away on their page.`, known: no1.id };
      const known = !g && this.known(d.id_number, d.name, ""); // the same ID and first name is the same person, so there is never a second record
      if (known) return { error: `${known.name} was here before. Their own record is opened, so nothing is stored twice.`, known: known.id };
      const twin = this.sql.exec("SELECT id, name FROM guests WHERE email = ? COLLATE NOCASE AND id != ?", d.email, a.guest).toArray()[0];
      if (twin) return { error: `This email already belongs to ${twin.name}. The door pass goes to the email, so everyone needs their own. If this is ${twin.name}, check them in from their own record.` };
      const r = this.bunk({ action: "give", id: a.bunk, name: d.name, note: "", by: a.by, guest: a.guest });
      if (r.error) return r.error.startsWith("This bunk") || r.error.startsWith("Bunk ") ? { error: "That bunk was just taken. Please choose another one.", bunk: true } : r;
      if (g) { write(g.id, d); this.sql.exec("UPDATE guests SET paid_until = NULL, paid_time = NULL WHERE id = ?", g.id); }
      else this.sql.exec("INSERT INTO guests (id, name, phone, email, id_type, id_number, em_name, em_phone, notes, created, by_name, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        a.guest, d.name, d.phone, d.email, d.id_type, d.id_number, d.em_name, d.em_phone, d.notes, Date.now(), a.by, Date.now());
      if (a.doors) this.sql.exec("UPDATE guests SET door = 'want' WHERE id = ?", a.guest);
      const bad = this.addPayment({ id: a.guest, name: d.name }, a.pay, a.by);
      return bad ? { error: bad } : { ok: true, what: r.what };
    }
    if (!g) return gone;
    if (a.action === "save") {
      if (g.bunk && d.name !== g.name) { const r = this.bunk({ action: "save", id: g.bunk.id, name: d.name, note: this.sql.exec("SELECT note FROM bunks WHERE id = ?", g.bunk.id).one().note }); if (r.error) return r; }
      write(g.id, d);
      if (a.paid_until !== undefined && a.paid_until !== (g.paid_until || "")) { this.sql.exec("UPDATE guests SET paid_until = ? WHERE id = ?", a.paid_until || null, g.id); return { ok: true, what: `Changed the paid day of ${d.name} from ${g.paid_until || "none"} to ${a.paid_until || "none"}` }; }
      return { ok: true, what: "Changed the details of " + d.name };
    }
    if (a.action === "forget") {
      if (g.bunk) return { error: "Check this person out first." };
      if (g.brivo) this.sql.exec("INSERT OR IGNORE INTO door_gone (brivo, name) VALUES (?, ?)", g.brivo, g.name);
      this.failed("door:" + g.id, "Doors", "");
      this.sql.exec("DELETE FROM guests WHERE id = ?", g.id);
      this.sql.exec("UPDATE fines SET state = 'removed' WHERE guest = ? AND state = 'open'", g.id);
      return { ok: true, what: "Deleted the details of " + g.name };
    }
    if (a.action === "ban") { this.sql.exec("UPDATE guests SET banned = ?, banned_by = ?, banned_at = ? WHERE id = ?", a.why, a.by, Date.now(), g.id); return { ok: true, what: `Marked ${g.name} as do not rent: ${a.why}` }; }
    if (a.action === "unban") { this.sql.exec("UPDATE guests SET banned = NULL, banned_by = NULL, banned_at = NULL WHERE id = ?", g.id); return { ok: true, what: `Took away the do not rent mark of ${g.name}` }; }
    if (a.action === "doorStop") { this.sql.exec("UPDATE guests SET door = 'stop', door_tried = NULL WHERE id = ?", g.id); return { ok: true, what: "Stopped the door access of " + g.name }; }
    if (!g.bunk) return { error: `${g.name} is not checked in.` };
    if (a.action === "doorGive" || a.action === "doorMail") {
      if (!a.doors) return { error: "Door access is not set up yet. The manager can do that on the Connections page, under Brivo." };
      if (!g.email) return { error: "The door pass goes to an email address. Press Change details and add it first." };
      if (a.action === "doorMail") this.sql.exec("UPDATE guests SET door_again = 1, door_sent = NULL, door_tried = NULL WHERE id = ?", g.id);
      else this.sql.exec("UPDATE guests SET door = 'want', door_tried = NULL WHERE id = ?", g.id);
      return { ok: true, what: (a.action === "doorMail" ? "Sent the door pass again to " : "Gave door access to ") + g.name };
    }
    if (a.action === "pay") { const bad = this.addPayment(g, a.pay, a.by); return bad ? { error: bad } : { ok: true, again: g.payments.some(p => p.id === a.pay.id) }; }
    if (a.action === "leave") return this.bunk({ action: "free", id: g.bunk.id, by: a.by });
    if (a.action === "move") {
      const to = this.sql.exec("SELECT * FROM bunks WHERE id = ? AND state = 'free'", a.bunk).toArray()[0];
      if (!to) return { error: "That bunk was just taken. Please choose another one." };
      const now = Date.now(), old = this.sql.exec("SELECT note FROM bunks WHERE id = ?", g.bunk.id).one();
      this.sql.exec("UPDATE stays SET ended = ?, ended_by = ? WHERE bunk = ? AND ended IS NULL", now, a.by, g.bunk.id);
      this.sql.exec("UPDATE bunks SET state = 'free', name = NULL, note = NULL, since = NULL, guest = NULL WHERE id = ?", g.bunk.id);
      this.bunk({ action: "give", id: to.id, name: g.name, note: old.note, by: a.by, guest: g.id });
      if (g.bunk.staff) this.sql.exec("UPDATE bunks SET staff_since = since WHERE id = ?", to.id);
      return { ok: true, what: `Moved ${g.name} from bunk ${g.bunk.number} to bunk ${to.number}` };
    }
    return { error: "unknown action" };
  }
  // what hangs on a line of the books goes with it: its receipts, and what was taken from the tax reserve for it
  dropLine(id) {
    this.sql.exec("DELETE FROM file_parts WHERE file IN (SELECT id FROM files WHERE owner = ?)", id); this.sql.exec("DELETE FROM files WHERE owner = ?", id); this.sql.exec("DELETE FROM reserve WHERE id = ?", id + ":r");
  }
  // the Accounting page. what goes in the log comes back as {what}
  books(a) {
    const all = (q, ...x) => this.sql.exec(q, ...x).toArray(), one = (q, ...x) => all(q, ...x)[0], run = (q, ...x) => { this.sql.exec(q, ...x); }, now = Date.now();
    const takeOut = (id, day, cents, what) => run("INSERT OR IGNORE INTO reserve (id, day, cents, what, by_name, created) VALUES (?, ?, ?, ?, ?, ?)", id + ":r", day, -cents, what, a.by, now);
    if (a.do === "all") {
      const from = a.year + "-01-01", to = a.year + "-12-31", days = {}, on = d => days[d] ||= { cash: 0, card: 0, rcash: 0, rcard: 0, reports: 0 }, sales = {};
      for (const p of all("SELECT method, cents, done FROM payments WHERE status = 'paid'")) {
        const d = houseDay(p.done); sales[d.slice(0, 7)] = (sales[d.slice(0, 7)] || 0) + p.cents;
        if (d >= from && d <= to) on(d)[p.method === "cash" ? "cash" : "card"] += p.cents;
      }
      // a daily report can be written the day after, so look a little wider and go by the date in the report
      for (const r of all("SELECT * FROM reports WHERE kind = 'daily' AND created >= ? AND created < ?", Date.parse(from) - 2 * DAY, Date.parse(to) + 9 * DAY)) {
        const d = JSON.parse(this.withEdits(r).data), c = v => Math.round((Number(v) || 0) * 100);
        if (d.date >= from && d.date <= to) { const x = on(d.date); x.rcash += c(d.cash); x.rcard += c(d.card); x.reports++; }
      }
      return { days, sales, counts: all("SELECT * FROM counts WHERE day BETWEEN ? AND ?", from, to), rows: all("SELECT * FROM ledger WHERE day BETWEEN ? AND ? ORDER BY day DESC, created DESC", from, to),
        sums: all("SELECT substr(day, 1, 7) AS m, kind, cat, sub, SUM(cents) AS cents FROM ledger GROUP BY 1, 2, 3, 4"), incomePaid: all("SELECT COALESCE(period, substr(day, 1, 4)) AS y, SUM(cents) AS cents FROM ledger WHERE sub = 'Income tax' GROUP BY 1"),
        payroll: all("SELECT * FROM payroll WHERE day BETWEEN ? AND ? OR paid IS NULL ORDER BY day DESC, created DESC", from, to), owed: one("SELECT COALESCE(SUM(income + theirs + ours + jobless), 0) AS n FROM payroll WHERE paid IS NULL").n,
        moves: all("SELECT * FROM reserve ORDER BY day DESC, created DESC LIMIT 100"), saved: one("SELECT COALESCE(SUM(cents), 0) AS n FROM reserve").n,
        files: all("SELECT id, owner, name, type, size FROM files WHERE owner IN (SELECT id FROM ledger WHERE day BETWEEN ? AND ?) OR owner IN (SELECT id FROM payroll WHERE day BETWEEN ? AND ? OR paid IS NULL) ORDER BY created", from, to, from, to) };
    }
    if (a.do === "line") {
      run("INSERT OR IGNORE INTO ledger (id, day, kind, cat, what, cents, by_name, created, sub, period) VALUES (?, ?, 'out', ?, ?, ?, ?, ?, ?, ?)", a.id, a.day, a.cat, a.what, a.cents, a.by, now, a.sub || null, a.period || null);
      if (a.fromReserve) takeOut(a.id, a.day, a.cents, "Paid " + a.sub);
      return { ok: true, what: `Wrote down ${a.sub ? "a tax payment" : "an expense"}: ${a.sub || a.cat}, ${a.what}, ${dollars(a.cents)}` };
    }
    if (a.do === "cat") {
      const l = one("SELECT * FROM ledger WHERE id = ? AND kind = 'out' AND cat NOT IN ('Taxes', 'Payroll tax') AND instr(id, ':') = 0", a.id); if (!l) return { error: "The kind of this one cannot be changed." };
      run("UPDATE ledger SET cat = ? WHERE id = ?", a.cat, a.id); return { ok: true, what: `Moved ${l.what} from ${l.cat} to ${a.cat}` };
    }
    if (a.do === "remove") {
      const l = one("SELECT * FROM ledger WHERE id = ?", a.id); this.dropLine(a.id); run("DELETE FROM ledger WHERE id = ?", a.id);
      return { ok: true, what: l && `Removed from the books: ${l.day}, ${l.sub || l.cat}, ${l.what}, ${dollars(l.cents)}` };
    }
    if (a.do === "fileRemove") { const f = one("SELECT * FROM files WHERE id = ?", a.id); run("DELETE FROM file_parts WHERE file = ?", a.id); run("DELETE FROM files WHERE id = ?", a.id); return { ok: true, what: f && "Removed the receipt " + f.name }; }
    if (a.do === "payroll") {
      if (one("SELECT id FROM payroll WHERE id = ?", a.id)) return { ok: true };
      run("INSERT INTO payroll (id, day, start, stop, gross, income, theirs, ours, jobless, by_name, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", a.id, a.day, a.start, a.stop, a.gross, a.income, a.theirs, a.ours, a.jobless, a.by, now);
      const add = (end, cat, what, cents) => cents && run("INSERT OR IGNORE INTO ledger (id, day, kind, cat, what, cents, by_name, created) VALUES (?, ?, 'out', ?, ?, ?, ?, ?)", a.id + end, a.day, cat, what, cents, a.by, now);
      add(":w", "Staff pay", `Wages ${a.start} to ${a.stop}`, a.gross); add(":t", "Payroll tax", `Payroll taxes ${a.start} to ${a.stop}`, a.ours + a.jobless);
      return { ok: true, what: `Added a payroll record: ${a.start} to ${a.stop}, wages ${dollars(a.gross)}` };
    }
    if (a.do === "payrollPaid" || a.do === "payrollRemove") {
      const p = one("SELECT * FROM payroll WHERE id = ?", a.id); if (!p) return { error: "That payroll record is no longer there." };
      const tax = p.income + p.theirs + p.ours + p.jobless, name = `the payroll record ${p.start} to ${p.stop}`;
      if (a.do === "payrollRemove") { this.dropLine(a.id); run("DELETE FROM payroll WHERE id = ?", a.id); run("DELETE FROM ledger WHERE id IN (?, ?)", a.id + ":w", a.id + ":t"); return { ok: true, what: "Removed " + name }; }
      if (a.day && a.day < p.day) return { error: "That day is before the payday." };
      run("DELETE FROM reserve WHERE id = ?", a.id + ":r"); run("UPDATE payroll SET paid = ? WHERE id = ?", a.day || null, a.id);
      if (a.day && a.fromReserve) takeOut(a.id, a.day, tax, "Paid payroll taxes");
      return { ok: true, what: a.day ? `Wrote down that the taxes of ${name} were paid: ${dollars(tax)}` : `The taxes of ${name} are not paid yet after all` };
    }
    if (a.do === "move") { run("INSERT OR IGNORE INTO reserve (id, day, cents, what, by_name, created) VALUES (?, ?, ?, ?, ?, ?)", a.id, a.day, a.cents, a.cents > 0 ? "Set aside" : "Taken out", a.by, now); return { ok: true, what: `${a.cents > 0 ? "Set aside for taxes" : "Took from the tax reserve"}: ${dollars(Math.abs(a.cents))}` }; }
    if (a.do === "count") {
      run("INSERT INTO counts (day, cents, note, by_name, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT (day) DO UPDATE SET cents = excluded.cents, note = excluded.note, by_name = excluded.by_name, created = excluded.created", a.day, a.cents, a.note, a.by, now);
      return { ok: true, what: `Counted the cash of ${a.day}: ${dollars(a.cents)}` };
    }
    return { error: "unknown action" };
  }
  // a receipt comes in and goes out as it is, not as text
  keepFile(a, data) {
    const one = (q, ...x) => this.sql.exec(q, ...x).toArray()[0];
    if (one("SELECT id FROM files WHERE id = ?", a.id)) return { ok: true };
    if (!one("SELECT id FROM ledger WHERE id = ? UNION SELECT id FROM payroll WHERE id = ?", a.owner, a.owner)) return { error: "The record this belongs to is no longer there." };
    if (one("SELECT COUNT(*) AS n FROM files WHERE owner = ?", a.owner).n >= 10) return { error: "There can be 10 files with one record." };
    if (one("SELECT COALESCE(SUM(size), 0) AS n FROM files").n + data.byteLength > 3e9) return { error: "The room for receipts is full." };
    for (let n = 0; n * 1500000 < data.byteLength; n++) this.sql.exec("INSERT INTO file_parts (file, n, data) VALUES (?, ?, ?)", a.id, n, data.slice(n * 1500000, (n + 1) * 1500000));
    this.sql.exec("INSERT INTO files (id, owner, name, type, size, by_name, created) VALUES (?, ?, ?, ?, ?, ?, ?)", a.id, a.owner, a.name, a.type, data.byteLength, a.by, Date.now());
    return { ok: true, what: "Added the receipt " + a.name };
  }
  // the donors' page. what goes in the log comes back as {what}
  donor(a) {
    const all = (q, ...x) => this.sql.exec(q, ...x).toArray(), one = (q, ...x) => all(q, ...x)[0], run = (q, ...x) => { this.sql.exec(q, ...x); };
    if (a.do === "desk") return { donors: all("SELECT id, name, email, created, mailed, last, visits, role FROM donors ORDER BY role DESC, name"), ledger: all("SELECT * FROM ledger ORDER BY day DESC, created DESC LIMIT 200"), repairs: all("SELECT * FROM repairs ORDER BY state = 'done', urgent DESC, created"), updates: all("SELECT * FROM updates ORDER BY day DESC, created DESC LIMIT 100") };
    if (a.do === "find") return a.id ? one("SELECT * FROM donors WHERE id = ?", a.id) || null : one("SELECT * FROM donors WHERE email = ?", a.email) || null;
    if (a.do === "seen") { run("UPDATE donors SET last = ?, visits = visits + 1 WHERE id = ?", Date.now(), a.id); return { ok: true }; }
    if (a.do === "mailed") { run("UPDATE donors SET mailed = ? WHERE id = ?", Date.now(), a.id); return { ok: true }; }
    if (a.do === "told") { run("UPDATE updates SET mailed = ? WHERE id = ?", Date.now(), a.id); return { ok: true }; }
    if (a.do === "stats") {
      const stays = all("SELECT started, ended FROM stays"), night = s => Math.max(1, Math.round(((s.ended || Date.now()) - s.started) / DAY)), first = Math.min(...stays.map(s => s.started));
      return { bunks: one("SELECT COUNT(*) AS n FROM bunks WHERE state != 'out'").n, tonight: one("SELECT COUNT(*) AS n FROM bunks WHERE state = 'taken'").n,
        men: one("SELECT COUNT(DISTINCT name COLLATE NOCASE) AS n FROM stays").n, nights: stays.reduce((t, s) => t + night(s), 0), since: stays.length ? first : null,
        paid: all("SELECT cents, done FROM payments WHERE status = 'paid' AND done >= ?", a.from), ledger: all("SELECT day, kind, cat, what, cents FROM ledger WHERE day >= ? ORDER BY day DESC, created DESC", a.day),
        repairs: all("SELECT title, about, cost, have, urgent, state, done FROM repairs ORDER BY state = 'done', urgent DESC, created"), updates: all("SELECT day, title, text FROM updates ORDER BY day DESC, created DESC LIMIT 12"),
        late: one("SELECT COUNT(*) AS n FROM bunks b JOIN guests g ON g.id = b.guest WHERE b.staff_since IS NOT b.since AND (g.paid_until IS NULL OR g.paid_until <= ?)", localDay()).n, fines: one("SELECT COALESCE(SUM(f.cents), 0) AS n FROM fines f JOIN bunks b ON b.guest = f.guest WHERE f.state = 'open'").n,
        incidents: one("SELECT COUNT(*) AS n FROM reports WHERE kind = 'incident' AND created >= ?", Date.now() - 30 * DAY).n };
    }
    if (a.do === "add") {
      if (one("SELECT id FROM donors WHERE email = ?", a.email)) return { error: "Someone with that email already has a login. Press Send a new login next to their name." };
      run("INSERT INTO donors (id, name, email, salt, hash, created, role) VALUES (?, ?, ?, ?, ?, ?, ?)", a.id, a.name, a.email, a.salt, a.hash, Date.now(), a.role);
      return { ok: true, what: `Gave ${a.role === "owner" ? "an owner" : "a donor"} login to ${a.name}` };
    }
    if (a.do === "ledgerAdd") { run("INSERT OR IGNORE INTO ledger (id, day, kind, cat, what, cents, by_name, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", a.id, a.day, a.kind, a.cat, a.what, a.cents, a.by, Date.now()); return { ok: true, what: `Wrote down ${a.kind === "in" ? "money in" : "an expense"}: ${a.cat}, ${a.what}, ${dollars(a.cents)}` }; }
    if (a.do === "repairSave") {
      run("INSERT INTO repairs (id, title, about, cost, have, urgent, state, created, done) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET title = excluded.title, about = excluded.about, cost = excluded.cost, have = excluded.have, urgent = excluded.urgent, done = CASE WHEN excluded.state = 'done' THEN COALESCE(done, excluded.done) END, state = excluded.state",
        a.id, a.title, a.about, a.cost, a.have, a.urgent, a.state, Date.now(), a.state === "done" ? Date.now() : null);
      return { ok: true, what: `Saved the repair ${a.title} for the donors' page` };
    }
    if (a.do === "updateSave") { run("INSERT INTO updates (id, day, title, text, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET day = excluded.day, title = excluded.title, text = excluded.text", a.id, a.day, a.title, a.text, Date.now()); return { ok: true, what: "Saved an update for donors: " + a.title }; }
    if (a.do === "pass") { const d = one("SELECT name FROM donors WHERE id = ?", a.id); if (!d) return { error: "That donor is no longer on the list." }; run("UPDATE donors SET salt = ?, hash = ? WHERE id = ?", a.salt, a.hash, a.id); return { ok: true, what: "Made a new donor passcode for " + d.name }; }
    const table = { donorRemove: "donors", ledgerRemove: "ledger", repairRemove: "repairs", updateRemove: "updates" }[a.do];
    if (!table) return { error: "unknown action" };
    if (table === "ledger") this.dropLine(a.id);
    const old = one(`SELECT * FROM ${table} WHERE id = ?`, a.id); run(`DELETE FROM ${table} WHERE id = ?`, a.id);
    return { ok: true, what: old && `Removed from the donors' page: ${old.name || old.title || old.what}` };
  }
  // what is on the reorder list now, with how many are left
  reorders() {
    return this.sql.exec(`SELECT r.*, i.have FROM reorders r LEFT JOIN items i ON i.id = r.item
      WHERE r.status IN ('open', 'ordered') ORDER BY r.list_name COLLATE NOCASE, r.item_name COLLATE NOCASE`).toArray();
  }
  // one change to the inventories; answers {ok, what} (what goes in the log) or {error}
  stock(a) {
    const one = (q, ...x) => this.sql.exec(q, ...x).toArray()[0];
    const list = a.list ? one("SELECT * FROM inventories WHERE id = ?", a.list) : null;
    const item = a.item ? one("SELECT i.*, l.name AS list_name FROM items i JOIN inventories l ON l.id = i.list WHERE i.id = ?", a.item) : null;
    const on = item && one("SELECT * FROM reorders WHERE item = ? AND status IN ('open', 'ordered')", item.id);
    if (a.action === "listAdd" || a.action === "listSave") {
      if (a.action === "listSave" && !list) return { error: "That inventory is no longer there." };
      if (one("SELECT id FROM inventories WHERE name = ? AND id != ?", a.name, a.list || "")) return { error: "There is already an inventory with that name." };
      if (list) {
        this.sql.exec("UPDATE inventories SET name = ? WHERE id = ?", a.name, list.id);
        this.sql.exec("UPDATE reorders SET list_name = ? WHERE status IN ('open', 'ordered') AND item IN (SELECT id FROM items WHERE list = ?)", a.name, list.id);
        return { ok: true, what: `Renamed the inventory ${list.name} to ${a.name}` };
      }
      this.sql.exec("INSERT INTO inventories (id, name, created) VALUES (?, ?, ?)", a.id, a.name, Date.now());
      return { ok: true, id: a.id, what: "Added the inventory " + a.name };
    }
    if (a.action === "listRemove") {
      if (!list) return { ok: true };
      if (one("SELECT id FROM reorders WHERE status IN ('open', 'ordered') AND item IN (SELECT id FROM items WHERE list = ?)", list.id)) return { error: "Something in this inventory is still on the reorder list. Finish that first." };
      this.sql.exec("DELETE FROM items WHERE list = ?", list.id);
      this.sql.exec("DELETE FROM inventories WHERE id = ?", list.id);
      return { ok: true, what: "Removed the inventory " + list.name };
    }
    if (a.action === "itemAdd") {
      if (!list) return { error: "That inventory is no longer there." };
      if (one("SELECT COUNT(*) AS n FROM items WHERE list = ?", list.id).n >= 1000) return { error: "This inventory is full. Start another one." };
      if (one("SELECT id FROM items WHERE list = ? AND name = ?", list.id, a.name)) return { error: `“${a.name}” is already in this inventory.` };
      this.sql.exec("INSERT INTO items (id, list, name, have, created) VALUES (?, ?, ?, ?, ?)", a.id, list.id, a.name, a.have, Date.now());
      return { ok: true, what: `Added ${a.name} to ${list.name}` };
    }
    if (!item) return { error: "That item is no longer in the inventory." };
    if (a.action === "itemSave") {
      if (one("SELECT id FROM items WHERE list = ? AND name = ? AND id != ?", item.list, a.name, item.id)) return { error: `“${a.name}” is already in this inventory.` };
      this.sql.exec("UPDATE items SET name = ? WHERE id = ?", a.name, item.id);
      if (on) this.sql.exec("UPDATE reorders SET item_name = ? WHERE id = ?", a.name, on.id);
      return { ok: true, what: `Renamed ${item.name} to ${a.name} in ${item.list_name}` };
    }
    if (a.action === "itemRemove") {
      if (on) return { error: "This item is still on the reorder list. Finish that first." };
      this.sql.exec("DELETE FROM items WHERE id = ?", item.id);
      return { ok: true, what: `Removed ${item.name} from ${item.list_name}` };
    }
    if (a.action === "count") { this.sql.exec("UPDATE items SET have = ? WHERE id = ?", a.have, item.id); return { ok: true }; }
    if (a.action === "reorder") {
      if (on && on.status === "ordered") return { error: "This item is already ordered." };
      if (on) { this.sql.exec("UPDATE reorders SET qty = ?, note = ? WHERE id = ?", a.qty, a.note, on.id); return { ok: true }; }
      this.sql.exec("INSERT INTO reorders (id, item, item_name, list_name, qty, note, status, by_name, created) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)",
        a.id, item.id, item.name, item.list_name, a.qty, a.note, a.by, Date.now());
      return { ok: true, what: `Put ${item.name} (${item.list_name}) on the reorder list` };
    }
    if (a.action === "unmark") {
      if (on && on.status === "ordered") return { error: "This item is already ordered." };
      if (!on) return { ok: true };
      this.sql.exec("UPDATE reorders SET status = 'cancelled', ended_by = ?, ended = ? WHERE id = ?", a.by, Date.now(), on.id);
      return { ok: true, what: `Took ${item.name} (${item.list_name}) off the reorder list` };
    }
    return { error: "unknown action" };
  }
  async fetch(request) {
    if (request.headers.has("X-File")) { const data = await request.arrayBuffer(), r = this.keepFile(JSON.parse(decodeURIComponent(request.headers.get("X-File"))), data); return Response.json(r, { status: r.error ? 409 : 200 }); }
    const { op, ...a } = await request.json();
    if (op === "books") { const r = this.books(a); return Response.json(r, { status: r.error ? 409 : 200 }); }
    if (op === "file") {
      const f = this.sql.exec("SELECT name, type FROM files WHERE id = ?", a.id).toArray()[0];
      return f ? new Response(new Blob(this.sql.exec("SELECT data FROM file_parts WHERE file = ? ORDER BY n", a.id).toArray().map(p => p.data)), { headers: { "Content-Type": f.type } }) : Response.json({ error: "That receipt is no longer there." }, { status: 404 });
    }
    if (op === "failed") { this.failed(a.key, a.area, a.text); return Response.json({ ok: true }); }
    if (op === "failures") {
      if (a.seen) this.sql.exec("UPDATE failures SET seen = ? WHERE seen IS NULL", Date.now());
      if (a.done) this.sql.exec("UPDATE failures SET fixed = ? WHERE key = ? AND fixed IS NULL", Date.now(), a.done);
      if (a.tell) { const l = this.sql.exec("SELECT area, text FROM failures WHERE fixed IS NULL AND told IS NULL").toArray(); this.sql.exec("UPDATE failures SET told = ? WHERE told IS NULL", Date.now()); return Response.json(l); }
      if (a.count) return Response.json(this.sql.exec("SELECT COUNT(*) AS n FROM failures WHERE fixed IS NULL").one());
      return Response.json({ open: this.sql.exec("SELECT * FROM failures WHERE fixed IS NULL ORDER BY last DESC LIMIT 200").toArray(), fixed: this.sql.exec("SELECT * FROM failures WHERE fixed IS NOT NULL ORDER BY fixed DESC LIMIT 50").toArray() });
    }
    // only one at a time may do this job; it frees itself when the time is over
    if (op === "lease") { const free = (this.leases.get(a.k) || 0) < Date.now(); if (free) this.leases.set(a.k, Date.now() + a.ms); return Response.json({ free }); }
    if (op === "release") { this.leases.delete(a.k); return Response.json({ ok: true }); }
    if (op === "linkInfo") { this.sql.exec("UPDATE links SET info = ? WHERE id = ?", a.info, a.id); return Response.json({ ok: true }); }
    if (op === "adjust") { const r = this.adjust(a); return Response.json(r, { status: r.error ? 409 : 200 }); }
    if (op === "adjusts") return Response.json({ bunks: this.sql.exec("SELECT b.id, b.number, b.place, b.name, b.state, b.since, b.guest, (b.staff_since = b.since) AS staff, g.paid_until FROM bunks b LEFT JOIN guests g ON g.id = b.guest WHERE b.state != 'out' ORDER BY b.place, b.number").toArray(), past: this.sql.exec("SELECT * FROM adjusts ORDER BY created DESC LIMIT 100").toArray() });
    if (op === "known") return Response.json(this.known(a.number, a.name, a.email));
    if (op === "doorList") return Response.json({ guests: this.sql.exec("SELECT g.*, b.id AS has, b.since, (b.staff_since = b.since) AS staff FROM guests g LEFT JOIN bunks b ON b.guest = g.id WHERE (g.door IS NOT NULL OR g.brivo IS NOT NULL)" + (a.guest ? " AND g.id = ?" : ""), ...(a.guest ? [a.guest] : [])).toArray(), gone: a.guest ? [] : this.sql.exec("SELECT * FROM door_gone LIMIT 5").toArray(), waiting: a.guest ? [] : this.sql.exec("SELECT id FROM payments WHERE status = 'waiting' AND method != 'online' ORDER BY created LIMIT 20").toArray().concat(this.sql.exec("SELECT id FROM payments WHERE status = 'waiting' AND method = 'online' ORDER BY RANDOM() LIMIT 8").toArray()) });
    if (op === "doorSave") {
      const cols = ["brivo", "door_sent", "door_group", "door_invited", "door_again", "door_problem", "door_tried"].filter(c => c in a.set);
      this.sql.exec(`UPDATE guests SET ${cols.map(c => c + " = ?").join(", ")} WHERE id = ?`, ...cols.map(c => a.set[c]), a.id); return Response.json({ ok: true });
    }
    if (op === "doorGone") { this.sql.exec("DELETE FROM door_gone WHERE brivo = ?", a.brivo); return Response.json({ ok: true }); }
    if (op === "link") return Response.json(this.sql.exec("SELECT * FROM links WHERE id = ?", a.id).toArray()[0] || null);
    if (op === "linkSave") {
      this.sql.exec("INSERT INTO links (id, keys, info, problem, checked) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET keys = excluded.keys, info = COALESCE(excluded.info, info), problem = excluded.problem, checked = excluded.checked", a.id, a.keys, a.info ?? null, a.problem || null, Date.now());
      const area = { square: "Square", team: "Employees from Square", flow: "Sales from Square", brivo: "Brivo doors", brevo: "Brevo emails" }[a.id]; if (area) this.failed("link:" + a.id, area, a.problem || "");
      return Response.json({ ok: true });
    }
    if (op === "linkRemove") { this.failed("link:" + a.id, "", ""); this.sql.exec("DELETE FROM links WHERE id = ?", a.id); return Response.json({ ok: true }); }
    if (op === "linkTake") { // read it and take it away in one step, so it works only once
      const l = this.sql.exec("SELECT * FROM links WHERE id = ?", a.id).toArray()[0];
      this.sql.exec("DELETE FROM links WHERE id = ?", a.id);
      return Response.json(l || null);
    }
    if (op === "cameras") return Response.json(this.sql.exec("SELECT id, name, place, url FROM cameras ORDER BY place COLLATE NOCASE, name COLLATE NOCASE").toArray());
    if (op === "cameraSave") {
      if (!this.sql.exec("SELECT id FROM cameras WHERE id = ?", a.id).toArray().length && this.sql.exec("SELECT COUNT(*) AS n FROM cameras").one().n >= 500) return Response.json({ error: "There is room for 500 cameras." }, { status: 400 });
      this.sql.exec("INSERT INTO cameras (id, name, place, url, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, place = excluded.place, url = excluded.url", a.id, a.name, a.place, a.url, Date.now());
      return Response.json({ ok: true });
    }
    if (op === "cameraRemove") { this.sql.exec("DELETE FROM cameras WHERE id = ?", a.id); return Response.json({ ok: true }); }
    if (op === "team") return Response.json(this.team(a.list, a.titles, a.complete));
    if (op === "msgSend") { this.sql.exec("INSERT OR IGNORE INTO messages (id, text, grp, grp_name, by_name, created) VALUES (?, ?, ?, ?, ?, ?)", a.id, a.text, a.grp, a.grp_name, a.by, Date.now()); return Response.json({ ok: true }); }
    if (op === "msgDrop") { this.sql.exec("UPDATE messages SET dropped = ? WHERE id = ? AND dropped IS NULL", Date.now(), a.id); return Response.json({ ok: true }); }
    // a message pops up for a week, and not for someone who came later than the message
    if (op === "msgFor") return Response.json(this.sql.exec(`SELECT m.id, m.text, m.by_name, m.created FROM messages m JOIN people p ON p.id = ? WHERE m.dropped IS NULL AND m.created > ? AND m.created >= p.created
      AND (m.grp IS NULL OR m.grp = p.grp) AND NOT EXISTS (SELECT 1 FROM reads r WHERE r.message = m.id AND r.who = p.id) ORDER BY m.created`, a.who, Date.now() - 7 * DAY).toArray());
    if (op === "msgSeen") {
      if (this.sql.exec("SELECT id FROM messages WHERE id = ?", a.id).toArray().length) this.sql.exec("INSERT OR IGNORE INTO reads (message, who, name, t) VALUES (?, ?, ?, ?)", a.id, a.who, a.name, Date.now());
      return Response.json({ ok: true });
    }
    if (op === "msgList") {
      const people = this.sql.exec("SELECT id, name, grp, created FROM people WHERE id != 'manager' AND off = 0 ORDER BY name").toArray();
      return Response.json(this.sql.exec("SELECT * FROM messages WHERE dropped IS NULL AND created > ? ORDER BY created DESC LIMIT 20", Date.now() - 7 * DAY).toArray().map(m => {
        const read = this.sql.exec("SELECT who, name, t FROM reads WHERE message = ? ORDER BY t", m.id).toArray();
        return { id: m.id, text: m.text, to: m.grp ? m.grp_name : "", created: m.created, read: read.map(r => r.name), unread: people.filter(p => p.created <= m.created && (!m.grp || m.grp === p.grp) && !read.some(r => r.who === p.id)).map(p => p.name) };
      }));
    }
    if (op === "todayDesk") return Response.json({
      // someone is new on the day of their first payment
      fresh: this.sql.exec("SELECT p.guest, p.name, p.plan, p.by_name, MIN(p.done) AS done, b.number, b.place FROM payments p LEFT JOIN bunks b ON b.guest = p.guest WHERE p.status = 'paid' AND p.plan NOT IN ('fines', 'gift') GROUP BY p.guest HAVING MIN(p.done) >= ? ORDER BY done DESC", a.week).toArray(),
      paid: this.sql.exec("SELECT method, cents, done FROM payments WHERE status = 'paid' AND done >= ?", a.week).toArray(),
      bunks: this.sql.exec("SELECT COUNT(*) AS n FROM bunks").one().n, free: this.sql.exec("SELECT COUNT(*) AS n FROM bunks WHERE state = 'free'").one().n });
    if (op === "teamNames") return Response.json(this.sql.exec("SELECT square, name, job FROM people WHERE square IS NOT NULL" + (a.on ? " AND off = 0 ORDER BY name" : "")).toArray());
    if (op === "desk") { const r = this.desk(a); return Response.json(r, { status: r.error ? 409 : 200 }); }
    if (op === "deskOne") return Response.json(this.guest(a.guest));
    if (op === "deskAll") {
      const cols = "g.id, g.name, g.phone, g.paid_until, g.seen, g.banned, b.number, b.place, (b.staff_since = b.since) AS staff", like = "(instr(lower(g.name), lower(?)) > 0 OR (? != '' AND instr(g.phone, ?) > 0))", digits = a.q.replace(/\D/g, "");
      const fits = a.q ? [a.q, digits, digits] : [];
      return Response.json({
        staying: this.sql.exec(`SELECT ${cols}, (SELECT COUNT(*) FROM payments p WHERE p.guest = g.id AND p.status = 'waiting') AS waiting, (SELECT p.plan FROM payments p WHERE p.guest = g.id AND p.status = 'paid' AND p.plan != 'fines' ORDER BY p.done DESC LIMIT 1) AS plan, (SELECT COALESCE(SUM(f.cents), 0) FROM fines f WHERE f.guest = g.id AND f.state = 'open') AS owes FROM guests g JOIN bunks b ON b.guest = g.id ${a.q ? "WHERE " + like : ""} ORDER BY g.name`, ...fits).toArray(),
        left: this.sql.exec(`SELECT ${cols} FROM guests g LEFT JOIN bunks b ON b.guest = g.id WHERE b.id IS NULL ${a.q ? "AND " + like : ""} ORDER BY g.seen DESC LIMIT 50`, ...fits).toArray(),
        free: this.sql.exec("SELECT id, place, number FROM bunks WHERE state = 'free' ORDER BY place, number").toArray()
      });
    }
    // reminders: remind_soon and remind_last hold the paid day they were sent for, so each goes out once per paid time
    if (op === "remindList") return Response.json(this.sql.exec("SELECT g.id, g.name, g.email, g.paid_until, g.paid_time, g.door, g.remind_soon, g.remind_last, g.remind_tried, b.number, b.place, (SELECT MAX(p.done) FROM payments p WHERE p.guest = g.id AND p.status = 'paid' AND p.plan != 'fines') AS paid FROM guests g JOIN bunks b ON b.guest = g.id WHERE g.email != '' AND g.paid_until BETWEEN ? AND ? AND b.staff_since IS NOT b.since AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.guest = g.id AND p.status = 'waiting')", localDay(), localDay(-3)).toArray());
    if (op === "reminded") {
      if (a.sent) this.sql.exec(`UPDATE guests SET ${a.kind === "last" ? "remind_last" : "remind_soon"} = ?, remind_at = ?, remind_tried = NULL WHERE id = ?`, a.day, Date.now(), a.guest);
      else this.sql.exec("UPDATE guests SET remind_tried = ? WHERE id = ?", Date.now(), a.guest);
      return Response.json({ ok: true });
    }
    if (op === "mailed") { this.sql.exec("UPDATE guests SET mailed = ?, mailed_by = ? WHERE id = ?", Date.now(), a.by, a.guest); return Response.json({ ok: true }); }
    if (op === "giftAdd") {
      const old = this.sql.exec("SELECT id FROM payments WHERE id = ?", a.id).toArray()[0];
      if (!old) this.sql.exec("INSERT INTO payments (id, guest, name, plan, cents, method, status, device, team, by_name, created, email, contact) VALUES (?, ?, ?, 'gift', ?, ?, 'waiting', ?, ?, ?, ?, ?, ?)", a.id, "gift:" + a.id, a.name, a.cents, a.method, a.device, a.team || null, a.by, Date.now(), a.email || null, a.contact || null);
      return Response.json({ ok: true, again: !!old });
    }
    if (op === "gifts") return Response.json({ list: this.sql.exec("SELECT id, name, email, cents, method, status, problem, by_name, created, done, thanked, device FROM payments WHERE plan = 'gift' AND (method != 'online' OR status = 'paid') ORDER BY created DESC LIMIT 100").toArray(), month: this.sql.exec("SELECT COUNT(*) AS n, COALESCE(SUM(cents), 0) AS cents FROM payments WHERE plan = 'gift' AND status = 'paid' AND done >= ?", a.from).one() });
    if (op === "giftThanks") return Response.json(this.sql.exec("SELECT * FROM payments WHERE plan = 'gift' AND status = 'paid' AND email != '' AND thanked IS NULL AND done > ? LIMIT 10", Date.now() - 3 * DAY).toArray());
    if (op === "giftThanked") { const free = this.sql.exec("SELECT id FROM payments WHERE id = ? AND thanked IS NULL", a.id).toArray().length > 0; if (free) this.sql.exec("UPDATE payments SET thanked = ? WHERE id = ?", Date.now(), a.id); return Response.json({ free }); }
    if (op === "giftLink") { this.sql.exec("UPDATE payments SET checkout = ?, link = ? WHERE id = ?", a.order, a.link, a.id); return Response.json({ ok: true }); }
    if (op === "giftTo") { this.sql.exec("UPDATE payments SET email = ?, name = ?, thanked = ? WHERE id = ? AND plan = 'gift'", a.email, a.name, Date.now(), a.id); return Response.json({ ok: true }); }
    if (op === "receiptUsed") return Response.json({ used: this.sql.exec("SELECT id FROM payments WHERE receipt = ? AND id != ?", a.receipt, a.id).toArray().length > 0 });
    if (op === "payment") return Response.json(this.sql.exec("SELECT * FROM payments WHERE id = ?", a.id).toArray()[0] || null);
    if (op === "paySent") { this.sql.exec("UPDATE payments SET checkout = ? WHERE id = ?", a.checkout, a.id); return Response.json({ ok: true }); }
    if (op === "paySettle") return Response.json({ ok: this.settle(a.id, a.status, a.receipt, a.problem) });
    if (op === "bunks") return Response.json({ bunks: this.sql.exec("SELECT b.*, (b.staff_since = b.since) AS staff, g.paid_until, g.email, g.mailed, g.mailed_by, (SELECT p.plan FROM payments p WHERE p.guest = g.id AND p.status = 'paid' AND p.plan != 'fines' ORDER BY p.done DESC LIMIT 1) AS plan, (SELECT COALESCE(SUM(f.cents), 0) FROM fines f WHERE f.guest = g.id AND f.state = 'open') AS owes FROM bunks b LEFT JOIN guests g ON g.id = b.guest ORDER BY b.place, b.number").toArray(),
      ...(a.past && { fines: this.sql.exec("SELECT * FROM fine_types ORDER BY name").toArray(), given: this.sql.exec("SELECT f.id, f.guest, f.what, f.cents, f.by_name, f.created FROM fines f JOIN bunks b ON b.guest = f.guest WHERE f.state = 'open' ORDER BY f.created").toArray(), past: this.sql.exec("SELECT place, number, name, started, ended, by_name, ended_by FROM stays WHERE ended IS NOT NULL ORDER BY ended DESC LIMIT 50").toArray() }) });
    if (op === "residents") return Response.json({ bunks: this.sql.exec("SELECT b.id, b.number, b.place, b.state, b.name, b.since, b.guest IS NOT NULL AS known, g.phone, (SELECT COALESCE(SUM(f.cents), 0) FROM fines f WHERE f.guest = g.id AND f.state = 'open') AS owes FROM bunks b LEFT JOIN guests g ON g.id = b.guest ORDER BY b.place, b.number").toArray(), fines: this.sql.exec("SELECT * FROM fine_types ORDER BY name").toArray() });
    if (op === "donor") { const r = this.donor(a); return Response.json(r, { status: r?.error ? 409 : 200 }); }
    if (op === "fine") { const r = this.fine(a); return Response.json(r, { status: r.error ? 409 : 200 }); }
    if (op === "bunk") { const r = this.bunk(a); return Response.json(r, { status: r.error ? 409 : 200 }); }
    if (op === "inventory") {
      const on = Object.fromEntries(this.reorders().map(r => [r.item, { status: r.status, qty: r.qty, note: r.note, by: r.by_name, created: r.created }]));
      const items = this.sql.exec("SELECT id, list, name, have FROM items ORDER BY name").toArray();
      return Response.json(this.sql.exec("SELECT id, name FROM inventories ORDER BY name").toArray()
        .map(l => ({ ...l, items: items.filter(i => i.list === l.id).map(({ list, ...i }) => ({ ...i, order: on[i.id] || null })) })));
    }
    if (op === "stock") { const r = this.stock(a); return Response.json(r, { status: r.error ? 409 : 200 }); }
    if (op === "reorders") return Response.json({ now: this.reorders(), past: this.sql.exec("SELECT * FROM reorders WHERE status IN ('done', 'cancelled') ORDER BY ended DESC LIMIT 50").toArray() });
    if (op === "reorderSet") { // each step only from the state before it, so two people cannot do it twice
      const r = this.sql.exec("SELECT * FROM reorders WHERE id = ?", a.id).toArray()[0], from = { ordered: ["open"], back: ["ordered"], done: ["open", "ordered"], cancel: ["open", "ordered"] }[a.action];
      if (!r || !from.includes(r.status)) return Response.json({ error: "Someone else just changed this one. The list is up to date again now." }, { status: 409 });
      if (a.action === "ordered") this.sql.exec("UPDATE reorders SET status = 'ordered', ordered_by = ?, ordered = ? WHERE id = ?", a.by, Date.now(), r.id);
      else if (a.action === "back") this.sql.exec("UPDATE reorders SET status = 'open', ordered_by = NULL, ordered = NULL WHERE id = ?", r.id);
      else this.sql.exec("UPDATE reorders SET status = ?, ended_by = ?, ended = ? WHERE id = ?", a.action === "done" ? "done" : "cancelled", a.by, Date.now(), r.id);
      return Response.json({ ok: true, name: `${r.item_name} (${r.list_name})` });
    }
    if (op === "limit") return Response.json({ limited: this.limited(a.k, a.max, a.ms, a.peek) });
    if (op === "log") {
      this.sql.exec("INSERT INTO log (t, who, what) VALUES (?, ?, ?)", Date.now(), a.who, a.what);
      this.sql.exec("DELETE FROM log WHERE rowid NOT IN (SELECT rowid FROM log ORDER BY rowid DESC LIMIT 500)");
      return Response.json({ ok: true });
    }
    if (op === "logs") return Response.json(this.sql.exec("SELECT t, who, what FROM log ORDER BY rowid DESC LIMIT 100").toArray());
    if (op === "sessionStart") {
      this.sql.exec("DELETE FROM sessions WHERE seen < ? OR created < ?", Date.now() - IDLE, Date.now() - LONGEST);
      this.sql.exec("INSERT INTO sessions (sid, who, created, seen) VALUES (?, ?, ?, ?)", a.sid, a.who, Date.now(), Date.now());
      return Response.json({ ok: true });
    }
    if (op === "session") { // still open? then note that it was used
      const s = this.sql.exec("SELECT seen FROM sessions WHERE sid = ? AND who = ?", a.sid, a.who).toArray()[0];
      if (!s || s.seen < Date.now() - IDLE) return Response.json({ open: false });
      this.sql.exec("UPDATE sessions SET seen = ? WHERE sid = ?", Date.now(), a.sid);
      return Response.json({ open: true });
    }
    if (op === "sessionEnd") { this.sql.exec("DELETE FROM sessions WHERE sid = ?", a.sid); return Response.json({ ok: true }); }
    if (op === "sessionEndAll") { this.sql.exec("DELETE FROM sessions"); return Response.json({ ok: true }); }
    if (op === "public") return Response.json(this.rows("WHERE status = 'approved' AND (until IS NULL OR until >= ?)", "", today()));
    if (op === "all") return Response.json(this.rows(a.removed ? "" : "WHERE status != 'removed'", ", decided_by"));
    if (op === "add") {
      const waiting = this.sql.exec("SELECT COUNT(*) AS n FROM jobs WHERE status = 'pending'").one().n;
      if (waiting >= 200) return Response.json({ error: "full" }, { status: 429 });
      const j = a.job;
      this.sql.exec("INSERT INTO jobs (id, status, type, biz, title, phone, pay, place, details, posted, until, created) VALUES (?, 'pending', ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)",
        j.id, j.type, j.biz, j.title, j.phone, j.pay, j.where, j.details, Date.now());
      return Response.json({ ok: true });
    }
    if (op === "jobNew") {
      const j = a.job;
      this.sql.exec("INSERT INTO jobs (id, status, type, biz, title, phone, pay, place, details, posted, until, created, decided_by) VALUES (?, 'approved', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        j.id, j.type, j.biz, j.title, j.phone, j.pay, j.where, j.details, today(), a.until || addDays(j.type === "day" ? 3 : 30), Date.now(), a.by);
      return Response.json({ ok: true });
    }
    if (op === "jobEdit") {
      if (!this.sql.exec("SELECT id FROM jobs WHERE id = ?", a.id).toArray().length) return Response.json({ error: "That job is no longer there." }, { status: 404 });
      const j = a.job;
      this.sql.exec("UPDATE jobs SET type = ?, biz = ?, title = ?, phone = ?, pay = ?, place = ?, details = ?, until = COALESCE(?, until) WHERE id = ?", j.type, j.biz, j.title, j.phone, j.pay, j.where, j.details, a.until, a.id);
      return Response.json({ ok: true });
    }
    if (op === "set") {
      const found = this.sql.exec("SELECT type FROM jobs WHERE id = ?", a.id).toArray()[0];
      if (!found) return Response.json({ error: "not found" }, { status: 404 });
      if (a.action === "approve") {
        const until = /^\d{4}-\d{2}-\d{2}$/.test(a.until || "") ? a.until : addDays(found.type === "day" ? 3 : 30);
        this.sql.exec("UPDATE jobs SET status = 'approved', posted = ?, until = ? WHERE id = ?", today(), until, a.id);
      } else if (a.action === "reject") this.sql.exec("UPDATE jobs SET status = 'rejected' WHERE id = ?", a.id);
      else if (a.action === "remove") this.sql.exec("UPDATE jobs SET status = 'removed' WHERE id = ?", a.id);
      else return Response.json({ error: "unknown action" }, { status: 400 });
      this.sql.exec("UPDATE jobs SET decided_by = ? WHERE id = ?", a.by || null, a.id);
      // forget turned-down and removed jobs after 30 days
      this.sql.exec("DELETE FROM jobs WHERE status IN ('rejected', 'removed') AND created < ?", Date.now() - 30 * DAY);
      return Response.json({ ok: true });
    }
    if (op === "reportAdd") { // the page picks the id, so sending the same report twice keeps one copy
      this.sql.exec("INSERT OR IGNORE INTO reports (id, kind, by_id, by_name, data, created) VALUES (?, ?, ?, ?, ?, ?)", a.id, a.kind, a.byId, a.byName, a.data, Date.now());
      return Response.json(this.sql.exec("SELECT * FROM reports WHERE id = ?", a.id).one());
    }
    if (op === "report") return Response.json(this.withEdits(this.sql.exec("SELECT * FROM reports WHERE id = ?", a.id).toArray()[0]));
    if (op === "reportChange") { // "seen" is how many changes the manager saw, so two people cannot overwrite each other
      const n = this.sql.exec("SELECT COUNT(*) AS n FROM report_edits WHERE report = ?", a.id).one().n;
      if (n !== a.seen) return Response.json({ error: "This report was just changed by someone else. Open it again first." }, { status: 409 });
      this.sql.exec("INSERT INTO report_edits (report, by_name, why, data, created) VALUES (?, ?, ?, ?, ?)", a.id, a.by, a.why, a.data, Date.now());
      return Response.json({ ok: true });
    }
    if (op === "reportEmailed") { this.sql.exec("UPDATE reports SET emailed = ? WHERE id = ?", Date.now(), a.id); return Response.json({ ok: true }); }
    if (op === "reports") return Response.json(this.sql.exec(`SELECT * FROM reports WHERE (? = '' OR kind = ?) AND created >= ? AND created < ?
      AND (? = '' OR instr(lower(by_name || ' ' || data), lower(?)) > 0 OR id IN (SELECT report FROM report_edits WHERE instr(lower(data), lower(?)) > 0))
      ORDER BY created DESC LIMIT 51`, a.kind, a.kind, a.from, a.to, a.q, a.q, a.q).toArray().map(r => this.withEdits(r)));
    // employees: only a scrambled form of each password is kept
    if (op === "admin") {
      const n = (q, ...x) => this.sql.exec(q, ...x).one().n;
      return Response.json({
        people: this.sql.exec("SELECT id, name, created, last, phone, email, grp, hash != '' AS ready, login, square, job, off FROM people WHERE id != 'manager' ORDER BY name").toArray(),
        groups: this.sql.exec("SELECT id, name, pages, tasks, square, chosen FROM groups ORDER BY name").toArray().map(g => ({ ...g, pages: JSON.parse(g.pages), tasks: JSON.parse(g.tasks) })),
        visits: this.sql.exec("SELECT day, page, views, visits FROM visits WHERE day >= ? ORDER BY day", a.since).toArray(),
        online: n("SELECT COUNT(DISTINCT who) AS n FROM sessions WHERE seen > ?", Date.now() - 15 * 60000),
        waiting: n("SELECT COUNT(*) AS n FROM jobs WHERE status = 'pending'"),
        live: n("SELECT COUNT(*) AS n FROM jobs WHERE status = 'approved' AND (until IS NULL OR until >= ?)", today()),
        reports: n("SELECT COUNT(*) AS n FROM reports WHERE created > ?", Date.now() - 7 * DAY),
        bunks: n("SELECT COUNT(*) AS n FROM bunks"),
        bunksFree: n("SELECT COUNT(*) AS n FROM bunks WHERE state = 'free'"),
        reorder: this.reorders(),
        notEmailed: n("SELECT COUNT(*) AS n FROM reports WHERE emailed IS NULL")
      });
    }
    if (op === "visit") {
      this.sql.exec("INSERT INTO visits (day, page, views, visits) VALUES (?, ?, 1, ?) ON CONFLICT (day, page) DO UPDATE SET views = views + 1, visits = visits + excluded.visits", a.day, a.page, a.first ? 1 : 0);
      return Response.json({ ok: true });
    }
    if (op === "locks") return Response.json(this.sql.exec("SELECT * FROM locks").toArray());
    if (op === "locksSeen") {
      for (const [file, code] of Object.entries(a.codes)) {
        this.sql.exec("INSERT INTO locks (file, seen, checked) VALUES (?, ?, ?) ON CONFLICT (file) DO UPDATE SET seen = excluded.seen, checked = excluded.checked", file, code, Date.now());
        if (a.lock) this.sql.exec("UPDATE locks SET code = seen, locked = ? WHERE file = ? AND length(seen) = 64", Date.now(), file);
      }
      return Response.json({ ok: true });
    }
    if (op === "groupSave") {
      if (this.sql.exec("SELECT id FROM groups WHERE name = ? AND id != ?", a.name, a.id).toArray().length) return Response.json({ error: "There is already a position with that name." }, { status: 409 });
      this.sql.exec("INSERT INTO groups (id, name, pages) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, pages = excluded.pages, chosen = 1", a.id, a.name, JSON.stringify(a.pages));
      if (a.square) this.sql.exec("UPDATE people SET grp = ? WHERE square IS NOT NULL AND job = ? COLLATE NOCASE", a.id, a.name); // everyone with this job title in Square
      return Response.json({ ok: true });
    }
    if (op === "stays") {
      // someone who moved to another bunk ended one stay and began the next at the same moment: that is one visit with two bunks
      const visits = [], last = new Map();
      for (const s of this.sql.exec("SELECT place, number, name, started, by_name, ended, ended_by FROM stays ORDER BY started, rowid").toArray()) {
        const k = s.name.toLowerCase(), v = last.get(k), bunk = { place: s.place, number: s.number };
        if (v && v.out && s.started >= v.out && s.started - v.out < 2000) { v.bunks.push(bunk); v.out = s.ended; v.out_by = s.ended_by; continue; }
        const now = { name: s.name, bunks: [bunk], in: s.started, in_by: s.by_name, out: s.ended, out_by: s.ended_by }; visits.push(now); last.set(k, now);
      }
      const inside = t => !!t && t >= a.from && t < a.to, today = t => !!t && houseDay(t) === localDay(), q = a.q.toLowerCase(), latest = v => Math.max(v.in, v.out || 0);
      const list = visits.filter(v => (!q || v.name.toLowerCase().includes(q) || v.bunks.some(b => String(b.number) === q)) && (a.show === "in" ? inside(v.in) : a.show === "out" ? inside(v.out) : a.show === "here" ? !v.out : inside(v.in) || inside(v.out)))
        .sort((x, y) => a.show === "in" || a.show === "here" ? y.in - x.in : a.show === "out" ? y.out - x.out : latest(y) - latest(x));
      return Response.json({ count: list.length, list: a.all ? list : list.slice(a.skip, a.skip + 100), in: visits.filter(v => today(v.in)).length, out: visits.filter(v => today(v.out)).length, here: visits.filter(v => !v.out).length });
    }
    if (op === "groupPage") { // one page on or off for one position, so two quick ticks never undo each other
      const g = this.sql.exec("SELECT name, pages, square FROM groups WHERE id = ?", a.id).toArray()[0];
      if (!g) return Response.json({ error: "That position is no longer on the list." }, { status: 404 });
      const pages = JSON.parse(g.pages).filter(k => k !== a.page); if (a.on) pages.push(a.page);
      this.sql.exec("UPDATE groups SET pages = ?, chosen = 1 WHERE id = ?", JSON.stringify(pages), a.id);
      if (g.square) this.sql.exec("UPDATE people SET grp = ? WHERE square IS NOT NULL AND job = ? COLLATE NOCASE", a.id, g.name); // everyone with this job title in Square
      return Response.json({ ok: true, pages });
    }
    if (op === "groupTask") { // add {id, text} or take away the one with id "remove"
      const g = this.sql.exec("SELECT tasks FROM groups WHERE id = ?", a.id).toArray()[0];
      if (!g) return Response.json({ error: "That position is no longer on the list." }, { status: 404 });
      let tasks = JSON.parse(g.tasks);
      if (a.add) {
        if (tasks.length >= 30) return Response.json({ error: "A position can have 30 assignments. Remove one first." }, { status: 400 });
        if (tasks.some(t => t.text.toLowerCase() === a.add.text.toLowerCase())) return Response.json({ error: "This position already has that assignment." }, { status: 409 });
        tasks.push(a.add);
      } else tasks = tasks.filter(t => t.id !== a.remove);
      this.sql.exec("UPDATE groups SET tasks = ? WHERE id = ?", JSON.stringify(tasks), a.id);
      return Response.json({ ok: true, tasks });
    }
    if (op === "groupRemove") {
      this.sql.exec("UPDATE people SET grp = NULL WHERE grp = ?", a.id); // they keep their login, but open only Schedule and Settings until they get another position
      this.sql.exec("DELETE FROM groups WHERE id = ?", a.id);
      return Response.json({ ok: true });
    }
    if (op === "personSave") {
      if (a.grp && !this.sql.exec("SELECT id FROM groups WHERE id = ?", a.grp).toArray().length) return Response.json({ error: "Please choose a position." }, { status: 400 });
      this.sql.exec("UPDATE people SET grp = ? WHERE id = ?", a.grp, a.id);
      return Response.json({ ok: true });
    }
    if (op === "invited") return Response.json(this.sql.exec("SELECT id, name FROM people WHERE invite = ? AND invite_until > ?", a.invite, Date.now()).toArray()[0] || null);
    if (op === "setUp") { // works once: the link is used up in the same step
      const p = this.sql.exec("SELECT id, name, login FROM people WHERE invite = ? AND invite_until > ?", a.invite, Date.now()).toArray()[0];
      if (p) this.sql.exec("UPDATE people SET salt = ?, hash = ?, invite = NULL, invite_until = NULL WHERE id = ?", a.salt, a.hash, p.id);
      return Response.json(p || null);
    }
    if (op === "personByName") return Response.json(this.sql.exec("SELECT id, name, salt FROM people WHERE login = ?", a.login).toArray()[0] || null);
    if (op === "verify") {
      const p = this.sql.exec("SELECT salt, hash FROM people WHERE id = ?", a.id).toArray()[0];
      return Response.json({ ok: !!p && !!p.hash && same(p.hash.startsWith("own:") ? await slow(p.salt, a.password) : await scramble(p.salt, a.password), p.hash) });
    }
    if (op === "account") { // someone changes their own account
      if (this.sql.exec("SELECT id FROM people WHERE id != ? AND (login = ? OR lower(name) = ?)", a.id, a.login, a.login).toArray().length) return Response.json({ error: "That username is taken. Please choose another one." }, { status: 409 });
      if (a.password) {
        const salt = b64(crypto.getRandomValues(new Uint8Array(18))), hash = await slow(salt, a.password);
        this.sql.exec("UPDATE people SET salt = ?, hash = ?, invite = NULL, invite_until = NULL WHERE id = ?", salt, hash, a.id);
        this.sql.exec("DELETE FROM sessions WHERE who = ?", a.id); // every other phone or computer is logged out
      }
      this.sql.exec("UPDATE people SET login = ? WHERE id = ?", a.login, a.id);
      return Response.json({ ok: true });
    }
    if (op === "contact") { this.sql.exec("UPDATE people SET name = ?, phone = ?, email = ? WHERE id = ?", a.name, a.phone, a.email, a.id); return Response.json({ ok: true }); }
    if (op === "personById") return Response.json(this.sql.exec("SELECT p.id, p.name, p.login, p.hash LIKE 'own:%' AS own, p.salt, p.phone, p.email, p.grp, p.square, p.off, g.pages, g.tasks FROM people p LEFT JOIN groups g ON g.id = p.grp WHERE p.id = ?", a.id).toArray()[0] || null);
    if (op === "personSeen") { this.sql.exec("UPDATE people SET last = ? WHERE id = ?", Date.now(), a.id); return Response.json({ ok: true }); }
    if (op === "personPassword" || op === "personRemove") {
      if (!this.sql.exec("SELECT id FROM people WHERE id = ?", a.id).toArray().length) return Response.json({ error: "That person is no longer on the list." }, { status: 404 });
      if (op === "personPassword") {
        this.sql.exec("UPDATE people SET salt = ?, hash = ?, invite = NULL, invite_until = NULL WHERE id = ?", a.salt, a.hash, a.id);
        this.sql.exec("DELETE FROM sessions WHERE who = ?", a.id);
      } else this.sql.exec("DELETE FROM people WHERE id = ?", a.id);
      return Response.json({ ok: true });
    }
    return Response.json({ error: "unknown op" }, { status: 400 });
  }
}

const store = (env, body) => env.JOBS.get(env.JOBS.idFromName("board")).fetch("https://store/", { method: "POST", body: JSON.stringify(body) });

// ---- staff sign-in: a signed ticket that ends after 12 hours (changing the password ends all tickets)
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function key(env) {
  return crypto.subtle.importKey("raw", enc.encode("workhouse-staff:" + env.STAFF_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
async function sign(env, text) { return b64(await crypto.subtle.sign("HMAC", await key(env), enc.encode(text))); }
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
// The ticket is "<who>.<end time>.<session>.<signature>", and the session must still be open in the store. An employee's salt is part of what is signed, so a new
// password or a removal ends that person's tickets at once.
async function ticket(env, id, salt) {
  const exp = Date.now() + LONGEST, sid = crypto.randomUUID();
  await store(env, { op: "sessionStart", sid, who: id });
  return { token: `${id}.${exp}.${sid}.${await sign(env, `${id}.${exp}.${sid}.${salt}`)}`, until: exp };
}
// the pages a person may open: the manager all of them, others what their position has ticked
function allowed(manager, ticked) {
  const keys = JSON.parse(ticked || "[]");
  return PAGES.filter(p => manager || p.everyone || (!p.manager && keys.includes(p.key))).map(({ key, file, name }) => ({ key, file, name }));
}
// the menu: for the manager, jobs are in the Admin page, so the employees' job page is left out (it still opens). The same goes for bunks
const menuOf = (manager, pages) => manager ? pages.filter(p => p.key !== "jobs" && p.key !== "bunks") : pages;
// who is asking: {id, name, manager, sid}, or null when not logged in
async function whoIs(env, request) {
  if (!env.STAFF_PASSWORD) return null;
  const [id, exp, sid, sig] = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").split(".");
  if (!id || !exp || !sid || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return null;
  const manager = id === "manager";
  const p = await (await store(env, { op: "personById", id })).json();
  if (!p || p.off || !same(sig, await sign(env, `${id}.${exp}.${sid}.${p.salt}`))) return null;
  if (!(await (await store(env, { op: "session", sid, who: id })).json()).open) return null;
  const pages = allowed(manager, p.pages);
  return { id, name: p.name, login: p.login, phone: p.phone, email: p.email, own: !!p.own, square: p.square, grp: p.grp, manager, sid, pages, tasks: JSON.parse(p.tasks || "[]"), can: k => pages.some(x => x.key === k) };
}
// Employee passwords are made here, 12 random letters and numbers (no look-alikes such as 0/o and 1/l),
// so they cannot be guessed. Capitals, spaces and dashes don't matter when typing one.
function newPassword() {
  const set = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  while (out.length < 12) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && out.length < 12) out += set[b % 31];
  return out.match(/.{4}/g).join("-");
}
async function scramble(salt, password) {
  const k = await crypto.subtle.importKey("raw", enc.encode(salt), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", k, enc.encode(password.toLowerCase().replace(/[^a-z0-9]/g, ""))));
}
// A password someone picks themselves is easier to guess, so it is scrambled 100,000 times over. It counts exactly as
// typed. This runs in the store, which is allowed the computing time.
async function slow(salt, password) {
  const k = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return "own:" + b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, k, 256));
}
// what is wrong with a picked password, or ""
function weak(password, names, manager) { // employees may pick anything of 6 characters or more; the manager's rules are stricter
  const least = manager ? 10 : 6;
  const p = password.toLowerCase(), plain = p.replace(/[^a-z0-9]/g, "");
  if (password.length < least) return `The new password needs at least ${least} characters.`;
  if (password.length > 200) return "The new password is too long.";
  if (!manager) return "";
  if (new Set(p).size < 5 || /^(0?12345|654321|qwerty|abcdef|password)/.test(plain) || /^(password|workhouse|theworkhouse|sanantonio)\d*$/.test(plain)) return "That password is too easy to guess. Please choose another one.";
  if (names.some(n => n && n.length > 2 && plain.replace(/\d/g, "") === n.toLowerCase().replace(/[^a-z]/g, ""))) return "The password cannot be your name.";
  return "";
}
const emergency = async (env, password) => same(await sign(env, "check:" + password.trim()), await sign(env, "check:" + env.STAFF_PASSWORD.trim()));
async function freshPassword() {
  const password = newPassword(), salt = b64(crypto.getRandomValues(new Uint8Array(18)));
  return { password, salt, hash: await scramble(salt, password) };
}
// for the Notifications page. Without text: it works again. This never stops what was going on
const alarm = async (env, key, area, text) => { try { await store(env, { op: "failed", key, area, text: text ? clean(text, 500) : "" }); } catch (e) { console.log("alarm", e.message); } };
const note = (env, who, what) => store(env, { op: "log", who, what });
const dayOf = v => /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : null;
const personName = v => clean(v, 60).replace(/\s+/g, " ");

// ---- the page check. Each page has a code worked out from everything in it and in the files it uses, so changing
// even one letter gives another code. The manager locks the codes; after that the service itself fetches the
// pages from our own address and compares. A page whose code does not fit its lock is not opened for staff.
const hex = async data => [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map(b => b.toString(16).padStart(2, "0")).join("");
async function readCodes(env) {
  const one = async f => {
    const r = await fetch(env.SITE + f + "?check=" + Date.now(), { redirect: "manual", cf: { cacheTtl: 0 } });
    if (!r.ok) throw new Error(f + " " + r.status);
    return f + ":" + await hex(await r.arrayBuffer());
  };
  const shared = (await Promise.all(SHARED.map(one))).join("|");
  return Object.fromEntries(await Promise.all(FILES.map(async f => [f, await hex(enc.encode((await Promise.all([f, ...(ALSO[f] || [])].map(one))).join("|") + "|" + shared))])));
}
const short = code => code ? (code.slice(0, 4) + "-" + code.slice(4, 8)).toUpperCase() : "";
async function checkPages(env, { now, lock, by } = {}) {
  const read = async () => Object.fromEntries((await (await store(env, { op: "locks" })).json()).map(l => [l.file, l]));
  const judge = l => !l || !l.seen ? "unknown" : !l.code ? "new" : l.code === l.seen ? "ok" : "changed";
  let locks = await read(), problem = "";
  const oldest = Math.min(...FILES.map(f => locks[f]?.checked || 0));
  if (now || lock || oldest < Date.now() - 5 * 60000) {
    try {
      const before = locks;
      await store(env, { op: "locksSeen", codes: await readCodes(env), lock: !!lock });
      locks = await read();
      if (lock) await note(env, by, "Locked the pages");
      const broke = FILES.filter(f => judge(locks[f]) === "changed" && judge(before[f]) !== "changed");
      if (broke.length) {
        await note(env, "Page check", "Wrong code: " + broke.join(", "));
        await sendText(env, env.ALERT_TO, "Work House: staff pages changed and are closed until you check them. " + env.SITE + "staff-admin.html");
      }
    } catch (e) {
      console.log("page check failed", e.message);
      problem = "The pages could not be read just now.";
      if (oldest < Date.now() - DAY) for (const f of FILES) if (locks[f]) locks[f].seen = null; // too old to trust
    }
  }
  return { problem, files: FILES.map(f => ({ file: f, state: judge(locks[f]), code: short(locks[f]?.seen), lock: short(locks[f]?.code), checked: locks[f]?.checked || 0, locked: locks[f]?.locked || 0 })) };
}

// The same for the pages visitors see. These are never closed, but the manager gets a warning and a text message.
// seen can also be "moved" (our address sends people somewhere else) or "gone"; those can never be locked
const OPEN = { "donate.html": ["official.css", "api.js", "app.js"], "index.html": ["official.css", "app.js"], "help.html": ["official.css", "app.js", "updates.js"], "jobs.html": ["official.css", "api.js", "app.js", "jobs.js"], "post-job.html": ["official.css", "api.js", "app.js"],
  "involved.html": ["official.css", "app.js"], "policies.html": ["official.css", "app.js"], "donors.html": ["house.css", "api.js", "house.js"], "owner.html": ["house.css", "api.js", "house.js"] };
async function checkOpen(env, { now, lock, by } = {}) {
  const read = async () => Object.fromEntries((await (await store(env, { op: "locks" })).json()).map(l => [l.file, l])), names = Object.keys(OPEN);
  const judge = l => !l || !l.seen || l.checked < Date.now() - DAY ? "unknown" : ["moved", "gone"].includes(l.seen) ? l.seen : !l.code ? "new" : l.code === l.seen ? "ok" : "changed";
  let locks = await read(), problem = "";
  if (now || lock || Math.min(...names.map(f => locks[f]?.checked || 0)) < Date.now() - 5 * 60000) {
    const got = {}, look = f => got[f] ||= (async () => {
      let r; try { r = await fetch(env.SITE + f + "?check=" + Date.now(), { redirect: "manual", cf: { cacheTtl: 0 } }); } catch (e) { return ""; }
      return r.ok ? hex(await r.arrayBuffer()) : r.status >= 300 && r.status < 400 ? "moved" : r.status === 404 ? "gone" : ""; // "": no clear answer, so nothing is decided
    })();
    const before = locks, codes = {};
    await Promise.all(names.map(async f => {
      const parts = await Promise.all([f, ...OPEN[f]].map(look));
      if (f === "index.html") { const plain = await look(""); if (plain !== parts[0]) parts.push(plain && parts[0].length === 64 ? "moved" : plain); } // our address without a page name must show the home page too
      codes[f] = parts.includes("") ? "" : parts.includes("moved") ? "moved" : parts.includes("gone") ? "gone" : await hex(enc.encode(f + "|" + parts.join("|")));
    }));
    if (names.some(f => !codes[f])) problem = "Some pages could not be read just now.";
    await store(env, { op: "locksSeen", codes: Object.fromEntries(Object.entries(codes).filter(([, c]) => c)), lock: !!lock });
    locks = await read();
    if (lock) await note(env, by, "Locked the pages visitors see");
    const bad = ["changed", "moved", "gone"], broke = names.filter(f => before[f]?.code && bad.includes(judge(locks[f])) && judge(before[f]) !== judge(locks[f]));
    if (broke.length) {
      const moved = broke.some(f => judge(locks[f]) === "moved");
      await note(env, "Page check", (moved ? "Visitors are sent to another place: " : "Pages for visitors changed: ") + broke.join(", "));
      await sendText(env, env.ALERT_TO, `Work House: ${moved ? "your website sends visitors to another place" : "pages that visitors see changed or are gone"}. If you did not have the site updated, look now: ${env.SITE}staff-admin.html`);
    }
  }
  return { problem, files: names.map(f => ({ file: f, state: judge(locks[f]), code: locks[f]?.seen?.length === 64 ? short(locks[f].seen) : "", lock: short(locks[f]?.code), checked: locks[f]?.checked || 0 })) };
}
const checkAll = async (env, o) => {
  const [staff, open] = await Promise.all([checkPages(env, o), checkOpen(env, o)]), bad = (l, x) => l.filter(f => x.includes(f.state)).map(f => f.file).join(", "), a = bad(staff.files, ["changed"]), b = bad(open.files, ["changed", "moved", "gone"]);
  await alarm(env, "pages:staff", "Website", a && "Staff pages do not fit their lock and are closed for staff: " + a + ". Look at Security."); await alarm(env, "pages:open", "Website", b && "Pages that visitors see changed, moved or are gone: " + b + ". Look at Security.");
  await alarm(env, "pages:read", "Website", staff.problem || open.problem); return { ...staff, open };
};

// ---- the first password of an employee: shown to the manager once, only its scrambled form is kept. The employee can
// change it on the Settings page. Making a new one stops the old one and logs the person out everywhere
async function firstPassword(env, person) {
  const f = await freshPassword();
  const r = await store(env, { op: "personPassword", id: person.id, salt: f.salt, hash: f.hash });
  if (!r.ok) return null;
  // someone who picked another username must log in with that one
  const username = !person.login || person.login === person.name.toLowerCase() ? person.name : person.login;
  return { name: person.name, username, password: f.password, link: env.SITE + "staff.html" };
}
// US numbers as +1..., "" when empty, null when it is not a phone number
function phoneOf(v) {
  const d = String(v ?? "").replace(/\D/g, "");
  if (!d) return "";
  return d.length === 10 ? "+1" + d : d.length === 11 && d[0] === "1" ? "+" + d : null;
}

// "" when empty, null when it is not an email address
function emailOf(v) {
  const e = clean(v, 120);
  return !e ? "" : /^[^\s@<>,;?&"]+@[^\s@<>,;?&"]+\.[a-z]{2,}$/i.test(e) ? e : null;
}

// ---- other services: Square (card payments), Brivo (doors) and Brevo (emails to guests). Their keys are scrambled with a key made from
// STAFF_PASSWORD before they are stored, and are never sent to a page. After STAFF_PASSWORD changes they must be typed again.
async function boxKey(env) {
  return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode("workhouse-links:" + env.STAFF_PASSWORD)), "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function lockUp(env, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return b64(iv) + "." + b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await boxKey(env), enc.encode(JSON.stringify(data))));
}
async function unlock(env, text) {
  const raw = t => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  try { const [iv, body] = text.split("."); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw(iv) }, await boxKey(env), raw(body)))); } catch (e) { return null; }
}
const AGAIN = "The keys can no longer be read because the staff password in Cloudflare was changed. Please connect again.";
async function ask(name, url, init) {
  let r;
  try { r = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(10000) }); } catch (e) { throw new Error(name + " did not answer. Please try again in a moment."); }
  return { status: r.status, ok: r.ok, data: await r.json().catch(() => ({})) };
}
const square = (env, token, path, body, method = "POST") => ask("Square", (env.SQUARE_API || "https://connect.squareup.com") + path, { ...((body || method === "DELETE") && { method }), ...(body && { body: JSON.stringify(body) }),
  headers: { Authorization: "Bearer " + token, "Square-Version": "2026-12-16", ...(body && { "Content-Type": "application/json" }) } });
const squareSaid = r => clean(r.data.errors?.[0]?.detail, 200) || "Square answered with error " + r.status + ".";
// what this Square token can see: the business locations and the Square Terminals
async function readSquare(env, token) {
  const get = path => square(env, token, path);
  const [l, d] = await Promise.all([get("/v2/locations"), get("/v2/devices").catch(() => ({ ok: false }))]);
  if (l.status === 401 || l.status === 403) throw new Error("Square did not accept this access token. Copy the Production access token, not the Sandbox one.");
  if (!l.ok) throw new Error("Square could not check the token just now. Please try again in a moment.");
  return { places: (l.data.locations || []).map(x => ({ id: x.id, name: clean(x.name, 80), active: x.status === "ACTIVE", zone: x.timezone || "America/Chicago" })),
    devices: d.ok ? (d.data.devices || []).map(x => clean(x.attributes?.name || x.attributes?.model || "Square device", 80)) : null };
}
const brevo = async (env, key, path, body) => {
  let r; try { r = await brevoAsk(env, key, path, body); } catch (e) { if (path.includes("smtp")) await alarm(env, "mail", "Emails", "An email may not have gone out: " + e.message); throw e; }
  if (path.includes("smtp")) await alarm(env, "mail", "Emails", r.ok ? "" : "An email did not go out. " + brevoNo(r));
  return r;
};
const brevoAsk = (env, key, path, body) => ask("Brevo", (env.BREVO_API || "https://api.brevo.com") + path, { ...(body && { method: "POST", body: JSON.stringify(body) }), headers: { "api-key": key, Accept: "application/json", ...(body && { "Content-Type": "application/json" }) } });
function brevoNo(r) {
  const said = clean(r.data.message, 200);
  if (/ip address/i.test(said)) return "Brevo blocks our service because its internet address changes. In Brevo, open Security, then Authorized IPs, and turn off blocking for API keys.";
  return r.status === 401 ? "Brevo did not accept this API key." : r.status >= 500 ? "Brevo could not answer just now. Please try again in a moment." : "Brevo said no: " + (said || "error " + r.status);
}
// the addresses this Brevo account may send from
async function readBrevo(env, key) {
  const r = await brevo(env, key, "/v3/senders");
  if (!r.ok) throw new Error(brevoNo(r));
  return { senders: (r.data.senders || []).filter(s => s.active && s.email).map(s => ({ email: clean(s.email, 120), name: clean(s.name, 80) })) };
}
// the update for someone in a bunk, in English and Spanish
function updateMail(b) {
  const day = lang => new Date(b.paid_until + "T12:00:00Z").toLocaleDateString(lang, { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const bunk = b.number + (b.place ? ", " + b.place : ""), late = b.paid_until && b.paid_until < localDay();
  const parts = [`Hello ${b.name},`, `Your bunk at The Work House is number ${bunk}.`, b.staff ? "There is no rent to pay for this bunk." : !b.paid_until ? "We do not have a payment for your stay yet. Please see the front desk." : late ? `Your paid time ended on ${day("en-US")}. Please see the front desk.` : `You are paid until ${day("en-US")}.`, "Questions? Call (210) 836-7736.",
    `Hola ${b.name}:`, `Su litera en The Work House es la número ${bunk}.`, b.staff ? "No tiene que pagar renta por esta litera." : !b.paid_until ? "Todavía no tenemos un pago por su estancia. Por favor pase a la recepción." : late ? `Su tiempo pagado terminó el ${day("es-US")}. Por favor pase a la recepción.` : `Su estancia está pagada hasta el ${day("es-US")}.`, "¿Preguntas? Llame al (210) 836-7736."];
  const safe = t => t.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  return { subject: "The Work House: your bunk and paid day", textContent: parts.join("\n\n"), htmlContent: "<html><body>" + parts.map((p, i) => (i === 4 ? "<hr>" : "") + "<p>" + safe(p) + "</p>").join("") + "</body></html>" };
}
// ---- the donors' page
const LEDGER = { out: ["Building", "Repairs", "Utilities", "Supplies", "Food", "Staff pay", "Insurance", "Taxes", "Other costs"], in: ["Donation", "Other income"] };
const html = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const letter = (parts, link, button) => ({ textContent: parts.join("\n\n") + `\n\n${button}: ${link}\n\nThe Work House of San Antonio, 1000 Fredericksburg Rd, San Antonio, TX 78201, (210) 836-7736`,
  htmlContent: `<html><body style="margin:0;background:#f0f0f0;padding:24px;font-family:Arial,sans-serif;color:#1b1b1b"><div style="max-width:560px;margin:0 auto;background:#fff;border-top:8px solid #ffbe2e;padding:32px"><p style="margin:0 0 20px;font-size:20px;font-weight:bold;color:#162e51">The Work House of San Antonio</p>${parts.map(p => `<p style="font-size:16px;line-height:1.5;white-space:pre-line">${html(p)}</p>`).join("")}<p style="margin:28px 0"><a href="${html(link)}" style="background:#005ea2;color:#fff;text-decoration:none;font-weight:bold;padding:14px 24px;border-radius:6px;display:inline-block">${html(button)}</a></p><p style="font-size:13px;color:#565c65">1000 Fredericksburg Rd, San Antonio, TX 78201. (210) 836-7736</p></div></body></html>` });
// sends one letter, each person their own copy, so nobody sees who else gets it. Answers "" or what went wrong
async function mailDonors(env, to, mail) {
  const l = await link(env, "brevo"), k = l && await unlock(env, l.keys), from = k && JSON.parse(l.info || "{}").senders?.find(s => s.email === k.sender);
  if (!from) return !l ? "Brevo is not connected yet, so no email was sent. Connect it on the Connections page." : !k ? AGAIN : "First choose the sending address on the Connections page.";
  const who = to.map(d => ({ email: d.email, name: d.name }));
  let r; try { r = await brevo(env, k.key, "/v3/smtp/email", { sender: { name: from.name || "The Work House", email: from.email }, ...(who.length === 1 ? { to: who } : { messageVersions: who.map(x => ({ to: [x] })) }), ...mail }); }
  catch (e) { return "Brevo did not answer, so we do not know if the email went out."; }
  return r.ok ? "" : brevoNo(r);
}
// a donor's ticket is "<id>.<end time>.<signature>". Staff tickets have four parts and other signed words, so one never works as the other.
// "preview" is the manager looking at the page
const donorSign = (env, id, exp, salt) => sign(env, `donor|${id}|${exp}|${salt}`);
async function donorTicket(env, id, salt, ms) { const exp = Date.now() + ms; return { token: `${id}.${exp}.${await donorSign(env, id, exp, salt)}`, until: exp }; }
async function donorIs(env, request) {
  const [id, exp, sig, more] = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").split(".");
  if (!env.STAFF_PASSWORD || !sig || more !== undefined || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return null;
  const d = ["preview", "preview-owner"].includes(id) ? { id, name: "", salt: "preview", role: id === "preview" ? "donor" : "owner" } : await (await store(env, { op: "donor", do: "find", id })).json();
  return d && same(sig, await donorSign(env, id, exp, d.salt)) ? d : null;
}
// the last 12 months, oldest first, like 2026-12
const lastMonths = () => { const [y, m] = localDay().split("-").map(Number); return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(y, m - 12 + i, 1)).toISOString().slice(0, 7)); };
// What Square took in per month and per day, refunds taken off. For the Accounting page also book: per day [cash, card, cash given back,
// card given back, Square's fees], and tax: per day the tax inside the sales, with taxes: per name of the tax. Months stay kept here. A month that is over is asked once more in the month after it and then kept.
// One look asks Square at most about 30 times; months not counted yet are missing here and follow at the next look
async function squareMonths(env, fresh) {
  const [l, old] = await Promise.all([link(env, "square"), link(env, "flow")]);
  if (!l) return null;
  const had = JSON.parse(old?.info || "null") || { months: {} }, list = lastMonths();
  if (old && old.checked > Date.now() - (had.missing || fresh ? 60000 : 1800000)) return had;
  const k = await unlock(env, l.keys), places = (JSON.parse(l.info || "{}").places || []).map(p => p.id), months = { ...had.months }; let asked = 0, problem = "", taxNo = "";
  const next = m => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 1)).toISOString().slice(0, 7);
  try {
    if (!k) throw new Error(AGAIN);
    for (const m of [...list].reverse()) {
      if (months[m] && months[m].tax && months[m].at > moment(next(next(m)) + "-01", "00:00") - 27 * DAY) continue; // counted when it was well over
      if (asked > 24) break;
      const q = "?limit=100&begin_time=" + encodeURIComponent(new Date(moment(m + "-01", "00:00")).toISOString()) + "&end_time=" + encodeURIComponent(new Date(moment(next(m) + "-01", "00:00")).toISOString());
      let sum = 0, tax = {}; const days = {}, book = {}, taxes = {}, on = d => book[d] ||= [0, 0, 0, 0, 0];
      for (const [path, key, sign] of [["/v2/refunds" + q, "refunds", -1], ...places.map(p => ["/v2/payments" + q + "&location_id=" + encodeURIComponent(p), "payments", 1])]) {
        let cursor;
        do {
          if (++asked > 36) throw new Error("There is a lot to count in Square. It goes on at the next look.");
          const r = await square(env, k.token, path + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""));
          if (!r.ok) throw new Error("Square did not give the months: " + squareSaid(r));
          for (const p of r.data[key] || []) if (p.status === "COMPLETED" || (sign < 0 && p.status === "PENDING")) { const c = sign * ((sign < 0 ? p.amount_money : p.total_money)?.amount || 0), d = houseDay(p.created_at); sum += c; days[d] = (days[d] || 0) + c;
            if (sign < 0) on(d)[p.destination_type === "CASH" ? 2 : 3] -= c; else { on(d)[p.source_type === "CASH" ? 0 : 1] += c; on(d)[4] += (p.processing_fee || []).reduce((t, f) => t + (f.amount_money?.amount || 0), 0); } }
          cursor = r.data.cursor;
        } while (cursor);
      }
      // the tax is in the orders, not in the payments. Square takes 10 locations at a time
      for (let i = 0; i < places.length && tax; i += 10) {
        let cursor;
        do {
          if (++asked > 36) throw new Error("There is a lot to count in Square. It goes on at the next look.");
          const r = await square(env, k.token, "/v2/orders/search", { location_ids: places.slice(i, i + 10), limit: 500, ...(cursor && { cursor }), query: { filter: { state_filter: { states: ["COMPLETED"] }, date_time_filter: { closed_at: { start_at: new Date(moment(m + "-01", "00:00")).toISOString(), end_at: new Date(moment(next(m) + "-01", "00:00")).toISOString() } } }, sort: { sort_field: "CLOSED_AT", sort_order: "ASC" } } });
          if (!r.ok) { taxNo = "Square did not give the tax: " + squareSaid(r); tax = null; break; } // the money still counts, and the tax is asked again next time
          for (const o of r.data.orders || []) {
            const c = (o.net_amounts?.tax_money || o.total_tax_money)?.amount || 0, d = houseDay(o.closed_at || o.created_at); if (c) tax[d] = (tax[d] || 0) + c;
            for (const [l, s] of [[o.taxes, 1], ...(o.returns || []).map(x => [x.return_taxes, -1])]) for (const t of l || []) { const n = clean(t.name, 60) || "Tax"; taxes[n] = (taxes[n] || 0) + s * (t.applied_money?.amount || 0); }
          }
          cursor = r.data.cursor;
        } while (cursor);
      }
      months[m] = { cents: sum, days, book, tax, taxes, at: Date.now() };
    }
  } catch (e) { problem = e.message; }
  const now = { months, missing: list.some(m => !months[m]), problem, taxNo, at: Math.max(0, ...Object.values(months).map(x => x.at)) };
  await store(env, { op: "linkSave", id: "flow", keys: "-", info: JSON.stringify(now), problem });
  return now;
}
// ---- the Accounting page
// pass: collected from guests and handed on. cost: the house pays it itself. profit: a part of the profit
const TAXES = { pass: ["Sales tax", "Hotel tax"], cost: ["Property tax", "Franchise tax", "License or permit", "Other tax"], profit: ["Income tax"] };
async function bookStats(env, year, fresh) {
  const [s, sq, set] = await Promise.all([store(env, { op: "books", do: "all", year }).then(r => r.json()), squareMonths(env, fresh), link(env, "books")]);
  const sum = o => Object.values(o || {}).reduce((t, c) => t + c, 0), col = (b, i) => Object.values(b || {}).reduce((t, d) => t + d[i], 0), months = {}, now = localDay().slice(0, 7);
  const collected = sq ? Object.values(sq.months).reduce((t, m) => t + sum(m.tax), 0) : 0, first = [now, year + "-01", ...s.sums.map(x => x.m), ...Object.keys(s.sales), ...Object.keys(sq?.months || {}).filter(m => sq.months[m].cents)].sort()[0];
  // every month apart: what came in, what went out, and what is left before and after income tax
  for (let m = first; m <= now; m = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 1)).toISOString().slice(0, 7)) {
    const q = sq && sq.months[m], x = months[m] = { known: !sq || !!q, taxKnown: !sq || !!q?.tax, sales: q ? col(q.book, 0) + col(q.book, 1) : sq ? 0 : s.sales[m] || 0, back: q ? col(q.book, 2) + col(q.book, 3) : 0, tax: q ? sum(q.tax) : 0, taxes: q?.taxes || {}, fees: q ? col(q.book, 4) : 0, gifts: 0, other: 0, costs: {}, handed: 0, income: 0 };
    for (const r of s.sums) if (r.m === m) {
      if (r.kind === "in") x[r.cat === "Donation" ? "gifts" : "other"] += r.cents;
      else if (r.sub === "Income tax") x.income += r.cents;
      else if (collected > 0 && TAXES.pass.includes(r.sub)) x.handed += r.cents; // was never counted as income, so handing it on is no cost
      else x.costs[r.cat] = (x.costs[r.cat] || 0) + r.cents;
    }
    x.profit = x.sales - x.back - x.tax + x.gifts + x.other - x.fees - sum(x.costs); x.left = x.profit - x.income;
  }
  const percent = JSON.parse(set?.info || "{}").percent ?? null, y = Number(localDay().slice(0, 4)), handed = Object.values(months).reduce((t, m) => t + m.handed, 0);
  // last year's income tax is still due until the end of April
  const incomeTax = [...(localDay().slice(5) <= "04-30" ? [y - 1] : []), y].map(y => ({ year: String(y), profit: Object.entries(months).filter(([m]) => m.startsWith(y + "-")).reduce((t, [, x]) => t + x.profit, 0), paid: s.incomePaid.find(x => x.y === String(y))?.cents || 0 }))
    .filter(x => x.year === String(y) || x.profit || x.paid).map(x => ({ ...x, need: percent === null ? null : Math.max(0, Math.round(x.profit * percent / 100) - x.paid) }));
  const reserve = { percent, collected, handed, pass: Math.max(0, collected - handed), payroll: s.owed, incomeTax, saved: s.saved, moves: s.moves };
  reserve.need = reserve.pass + reserve.payroll + incomeTax.reduce((t, x) => t + (x.need || 0), 0);
  const days = s.days; // Square's part of each day of this year
  if (sq) for (const [m, x] of Object.entries(sq.months)) if (m.startsWith(year)) { for (const [d, b] of Object.entries(x.book || {})) (days[d] ||= {}).sq = b; for (const [d, c] of Object.entries(x.tax || {})) (days[d] ||= {}).tax = c; }
  return { today: localDay(), year, square: !!sq, at: sq?.at || 0, problem: sq?.problem || "", taxNo: sq?.taxNo || "", missing: !!sq?.missing, months, days, counts: s.counts, rows: s.rows, files: s.files, payroll: s.payroll, reserve,
    kinds: LEDGER.out.filter(c => c !== "Taxes"), taxes: TAXES };
}
// the hours people worked, from Square's time cards, times their pay per hour
async function squareHours(env, from, to) {
  const l = await link(env, "square"), k = l && await unlock(env, l.keys), people = {}; let cursor, n = 0;
  if (!k) throw new Error(l ? AGAIN : "Connect Square first, on the Connections page.");
  do {
    if (++n > 20) throw new Error("That is too much to count at once. Choose fewer days.");
    const r = await square(env, k.token, "/v2/labor/timecards/search", { limit: 200, ...(cursor && { cursor }), query: { filter: { status: "CLOSED", start: { start_at: new Date(moment(from, "00:00")).toISOString(), end_at: new Date(moment(to, "00:00") + DAY - 1).toISOString() } } } });
    if (!r.ok) throw new Error("Square did not give the hours: " + squareSaid(r));
    for (const t of r.data.timecards || []) {
      const rest = (t.breaks || []).filter(b => !b.is_paid && b.end_at).reduce((s, b) => s + Date.parse(b.end_at) - Date.parse(b.start_at), 0), ms = Date.parse(t.end_at) - Date.parse(t.start_at) - rest, p = people[t.team_member_id] ||= { ms: 0, cents: 0, noRate: false };
      p.ms += ms; if (t.wage?.hourly_rate?.amount) p.cents += ms / 3600000 * t.wage.hourly_rate.amount; else p.noRate = true;
    }
    cursor = r.data.cursor;
  } while (cursor);
  const names = await (await store(env, { op: "teamNames" })).json();
  return Object.entries(people).map(([id, p]) => ({ name: names.find(x => x.square === id)?.name || "Someone who is not on the list", hours: Math.round(p.ms / 36000) / 100, cents: Math.round(p.cents), noRate: p.noRate })).sort((a, b) => a.name < b.name ? -1 : 1);
}
// what is done on the Accounting page
async function bookDesk(env, b, who, json) {
  const uuid = /^[0-9a-f-]{36}$/, id = uuid.test(b.id || "") ? b.id : "", bad = t => json({ error: t }, 400), cents = v => /^\d{1,8}(\.\d{1,2})?$/.test(String(v ?? "").trim()) ? Math.round(Number(v) * 100) : -1;
  const real = v => dayOf(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v), past = v => real(v) && v <= localDay() && v >= "2000-01-01";
  const save = async x => { const r = await store(env, { op: "books", by: who.name, ...x }), { what, ...d } = await r.json(); if (r.ok && what) await note(env, who.name, what); return json(d, r.status); };
  if (b.action === "percent") {
    const p = String(b.percent ?? "").trim() === "" ? null : Number(b.percent); if (p !== null && !(p >= 0 && p <= 60)) return bad("Please type a percent from 0 to 60.");
    await store(env, { op: "linkSave", id: "books", keys: "-", info: JSON.stringify({ percent: p }) }); await note(env, who.name, p === null ? "Stopped setting aside income tax" : `Sets aside ${p}% of the profit for income tax`); return json({ ok: true });
  }
  if (b.action === "count") {
    const c = cents(b.amount); if (!past(b.day)) return bad("Please check the day."); if (c < 0) return bad("Please check the cash you counted.");
    return save({ do: "count", day: b.day, cents: c, note: clean(b.note, 300) });
  }
  if (!id) return bad("unknown action");
  const c = cents(b.amount);
  if (["expense", "tax", "move"].includes(b.action)) { if (!past(b.day)) return bad("Please check the day. It cannot be in the future."); if (c < 1) return bad("Please check the amount in dollars."); }
  if (b.action === "expense") {
    const what = clean(b.what, 100); if (!what) return bad("Please type where or what it was for."); if (!LEDGER.out.includes(b.cat) || b.cat === "Taxes") return bad("Please choose a category.");
    return save({ do: "line", id, day: b.day, cat: b.cat, what, cents: c });
  }
  if (b.action === "tax") {
    if (!Object.values(TAXES).flat().includes(b.kind)) return bad("Please choose which tax it was.");
    const income = b.kind === "Income tax"; if (income && !/^20\d\d$/.test(b.period || "")) return bad("Please choose which year it was for.");
    return save({ do: "line", id, day: b.day, cat: "Taxes", sub: b.kind, period: income ? b.period : null, what: clean(b.what, 100) || b.kind, cents: c, fromReserve: !!b.fromReserve });
  }
  if (b.action === "move") return save({ do: "move", id, day: b.day, cents: b.way === "out" ? -c : c });
  if (b.action === "cat") return LEDGER.out.includes(b.cat) && b.cat !== "Taxes" ? save({ do: "cat", id, cat: b.cat }) : bad("Please choose a category.");
  if (b.action === "payroll") {
    const [gross, income, theirs, ours, jobless] = ["gross", "income", "theirs", "ours", "jobless"].map(k => cents(b[k] === "" && k !== "gross" ? "0" : b[k]));
    if (![b.day, b.start, b.stop].every(real) || b.start > b.stop || !past(b.day)) return bad("Please check the days. The payday cannot be in the future.");
    if (gross < 1 || [income, theirs, ours, jobless].some(x => x < 0)) return bad("Please check the amounts in dollars."); if (income + theirs > gross) return bad("More was kept back than the wages. Please check the amounts.");
    return save({ do: "payroll", id, day: b.day, start: b.start, stop: b.stop, gross, income, theirs, ours, jobless });
  }
  if (b.action === "payrollPaid") return b.day && !past(b.day) ? bad("Please check the day.") : save({ do: "payrollPaid", id, day: b.day || null, fromReserve: !!b.fromReserve });
  if (["remove", "fileRemove", "payrollRemove"].includes(b.action)) return save({ do: b.action, id });
  return bad("unknown action");
}
// a receipt: a picture or a PDF. What it is comes from its first bytes, not from its name
async function bookFile(env, request, url, who, json, cors) {
  const id = url.searchParams.get(request.method === "GET" ? "id" : "for") || "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: "not found" }, 404);
  if (request.method === "GET") {
    const r = await store(env, { op: "file", id }); if (!r.ok) return json(await r.json(), r.status);
    return new Response(r.body, { headers: { ...cors, "Content-Type": r.headers.get("Content-Type"), "Content-Disposition": "attachment", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" } });
  }
  const big = () => json({ error: "This file is too big. It can be 8 MB." }, 413);
  if (Number(request.headers.get("Content-Length")) > 8e6) return big();
  const data = await request.arrayBuffer(), h = [...new Uint8Array(data.slice(0, 12))], text = String.fromCharCode(...h);
  if (data.byteLength > 8e6) return big();
  const type = h[0] === 0xff && h[1] === 0xd8 ? "image/jpeg" : text.startsWith("\x89PNG") ? "image/png" : text.startsWith("RIFF") && text.endsWith("WEBP") ? "image/webp" : text.startsWith("%PDF") ? "application/pdf" : "";
  if (!type) return json({ error: "Please choose a photo or a PDF." }, 400);
  const r = await env.JOBS.get(env.JOBS.idFromName("board")).fetch("https://store/", { method: "POST", body: data, headers: { "X-File": encodeURIComponent(JSON.stringify({ id: crypto.randomUUID(), owner: id, name: clean(url.searchParams.get("name"), 100) || "Receipt", type, by: who.name })) } });
  const { what, ...d } = await r.json(); if (what) await note(env, who.name, what); return json(d, r.status);
}
const houseClock = t => new Date(t).toLocaleTimeString("en-GB", { timeZone: "America/Chicago", hour: "2-digit", minute: "2-digit" });
const houseDay = t => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
// the last 12 weeks, Monday to Sunday, oldest first. Only weeks whose months are counted
function weekly(byDay, known) {
  const now = new Date(localDay() + "T00:00:00Z"), monday = now.getTime() - (now.getUTCDay() + 6) % 7 * DAY, iso = t => new Date(t).toISOString().slice(0, 10);
  const weeks = Array.from({ length: 12 }, (_, i) => { const days = Array.from({ length: 7 }, (_, n) => iso(monday - (11 - i) * 7 * DAY + n * DAY)); return { from: days[0], to: days[6], ok: days.every(d => d > localDay() || known(d.slice(0, 7))), cents: days.reduce((t, d) => t + (byDay[d] || 0), 0) }; }).filter(w => w.ok);
  while (weeks.length > 1 && !weeks[0].cents) weeks.shift();
  return weeks.map(({ from, to, cents }) => ({ from, to, cents }));
}
// what only the owner sees on top of the donors' numbers: today, revenue by week, and the reports of the employees in full
async function ownerStats(env, s, sq) {
  const reports = async kind => (await (await store(env, { op: "reports", kind, from: 0, to: Date.now() + DAY, q: "" })).json()).slice(0, 10).map(r => ({ by: r.by_name, at: r.created, changed: r.edits.length > 0, lines: lines(r) }));
  const [o, daily, incidents] = await Promise.all([overview(env), reports("daily"), reports("incident")]), byDay = {};
  if (sq) for (const m of Object.values(sq.months)) for (const [d, c] of Object.entries(m.days)) byDay[d] = (byDay[d] || 0) + c;
  else for (const p of s.paid) byDay[houseDay(p.done)] = (byDay[houseDay(p.done)] || 0) + p.cents;
  return { today: o.money ? o.money.today : null, weeks: weekly(byDay, m => !sq || !!sq.months[m]), problem: o.moneyNo, working: o.working && o.working.map(({ name, job, since }) => ({ name, job, since })), square: o.square,
    late: s.late, fines: s.fines, incidents30: s.incidents, daily, incidents };
}
async function donorStats(env, d) {
  const list = lastMonths(), from = list[0] + "-01", [s, sq] = await Promise.all([(async () => (await store(env, { op: "donor", do: "stats", from: moment(from, "00:00"), day: from })).json())(), squareMonths(env)]);
  const month = t => houseDay(t).slice(0, 7), owner = d.role === "owner", sum = (l, m, kind) => l.filter(x => x.kind === kind && x.day.startsWith(m)).reduce((t, x) => t + x.cents, 0);
  const months = list.map(m => { const own = sq ? sq.months[m]?.cents : s.paid.filter(p => month(p.done) === m).reduce((t, p) => t + p.cents, 0); return { m, in: own === undefined ? null : own + sum(s.ledger, m, "in"), out: sum(s.ledger, m, "out") }; });
  while (months.length > 1 && !months[0].in && !months[0].out) months.shift(); // nothing before we started
  const out = s.ledger.filter(x => x.kind === "out"), cats = [...LEDGER.out, "Payroll tax"].map(name => ({ name, cents: out.filter(x => x.cat === name).reduce((t, x) => t + x.cents, 0) })).filter(c => c.cents).sort((a, b) => b.cents - a.cents);
  return { name: d.name, preview: d.id.startsWith("preview"), ...(owner && { owner: await ownerStats(env, s, sq) }), months, counting: !!sq?.missing, square: !!sq, at: sq ? sq.at : Date.now(), gifts: s.ledger.filter(x => x.kind === "in" && x.cat === "Donation").reduce((t, x) => t + x.cents, 0), cats,
    recent: out.filter(x => owner || !["Staff pay", "Payroll tax", "Taxes"].includes(x.cat)).slice(0, 8).map(({ day, cat, what, cents }) => ({ day, cat, what, cents })), bunks: s.bunks, tonight: s.tonight, men: s.men, nights: s.nights, since: s.since, repairs: s.repairs, updates: s.updates };
}
// what the manager does on the Donors page
async function donorDesk(env, b, who, json) {
  const id = /^[0-9a-f-]{36}$/.test(b.id || "") ? b.id : "", bad = t => json({ error: t }, 400), cents = v => /^\d{1,7}(\.\d{1,2})?$/.test(String(v ?? "").trim()) ? Math.round(Number(v) * 100) : -1;
  const save = async x => { const r = await store(env, { op: "donor", by: who.name, ...x }), { what, ...d } = await r.json(); if (r.ok && what) await note(env, who.name, what); return r.ok ? null : json(d, r.status); };
  const pageOf = d => env.SITE + (d.role === "owner" ? "owner.html" : "donors.html"), done = () => json({ ok: true });
  if (b.action === "add" || b.action === "newLogin") {
    let d; const f = await freshPassword();
    if (b.action === "add") {
      const name = personName(b.name), email = emailOf(b.email);
      if (!name) return bad("Please type the name.");
      if (!email) return bad("Please check the email address.");
      d = { id: crypto.randomUUID(), name, email, role: b.role === "owner" ? "owner" : "donor" }; const no = await save({ do: "add", ...d, salt: f.salt, hash: f.hash }); if (no) return no;
    } else {
      d = await (await store(env, { op: "donor", do: "find", id })).json(); if (!d) return json({ error: "That donor is no longer on the list." }, 404);
      const no = await save({ do: "pass", id, salt: f.salt, hash: f.hash }); if (no) return no;
    }
    const page = pageOf(d), problem = await mailDonors(env, [d], d.role === "owner" ? { subject: "Your Work House dashboard", ...letter([`Hello ${d.name},`, "Your dashboard shows the house right now: revenue by week, money in and out, bunks, daily reports, incidents and repairs.", `User name: ${d.email}\nPasscode: ${f.password}`, "It shows full reports with names, so please keep this login to yourself."], page, "Open my dashboard") } : { subject: "Your private look inside The Work House", ...letter([`Hello ${d.name},`, "Thank you for standing with The Work House. We made a private page for you, with our real numbers: how many men sleep here tonight, the money that comes in and goes out, what the building costs and which repairs it still needs.", `User name: ${d.email}\nPasscode: ${f.password}`, "Please keep this login to yourself."], page, "Open my page") });
    if (!problem) await store(env, { op: "donor", do: "mailed", id: d.id });
    return json({ ok: true, name: d.name, email: d.email, problem, ...(problem && { passcode: f.password, link: page }) });
  }
  if (b.action === "taxSave") {
    const legal = clean(b.legal, 100), n = String(b.ein || "").replace(/\D/g, ""), ok = !!b.ok; if (!legal) return bad("Please type the legal name.");
    if ((ok || b.ein) && n.length !== 9) return bad("Please check the tax ID (EIN). It has 9 digits, like 12-3456789.");
    await store(env, { op: "linkSave", id: "taxinfo", keys: "-", info: JSON.stringify({ legal, ein: n && n.slice(0, 2) + "-" + n.slice(2), ok }), problem: "" }); await note(env, who.name, ok ? `Receipts for donations now say 501(c)(3), EIN ${n.slice(0, 2)}-${n.slice(2)}` : "Receipts for donations say nothing about taxes"); return done();
  }
  if (b.action === "ledgerAdd") {
    const kind = b.kind === "in" ? "in" : "out", c = cents(b.amount), what = clean(b.what, 100);
    if (!id || !LEDGER[kind].includes(b.cat)) return bad("Please choose what kind of money this is.");
    if (!dayOf(b.day) || b.day > localDay()) return bad("Please check the day.");
    if (!what) return bad("Please type what it was for.");
    if (c < 1) return bad("Please check the amount in dollars.");
    return await save({ do: "ledgerAdd", id, kind, cat: b.cat, day: b.day, what, cents: c }) || done();
  }
  if (b.action === "repairSave") {
    const title = clean(b.title, 80), cost = cents(b.cost), have = cents(b.have || "0");
    if (!id || !title) return bad("Please type what needs repair.");
    if (cost < 100) return bad("Please type what it costs in dollars, about.");
    if (have < 0) return bad("Please check the amount you already have for it.");
    return await save({ do: "repairSave", id, title, about: clean(b.about, 600), cost, have, urgent: b.urgent ? 1 : 0, state: ["working", "done"].includes(b.state) ? b.state : "needed" }) || done();
  }
  if (b.action === "updateSave") {
    const title = clean(b.title, 100), text = clean(b.text, 3000);
    if (!id || !title || !text) return bad("Please type a title and the update.");
    return await save({ do: "updateSave", id, day: dayOf(b.day) || localDay(), title, text }) || done();
  }
  if (b.action === "tell") { // email all donors that there is an update
    const d = await (await store(env, { op: "donor", do: "desk" })).json(), u = d.updates.find(u => u.id === id);
    if (!u) return json({ error: "That update is no longer there." }, 404);
    d.donors = d.donors.filter(x => x.role === "donor");
    if (!d.donors.length) return bad("There are no donors to email yet.");
    if (u.mailed) return json({ error: "This update was already emailed." }, 409);
    const problem = await mailDonors(env, d.donors, { subject: "The Work House: " + u.title, ...letter([u.title, u.text], env.SITE + "donors.html", "See the numbers on my page") });
    if (problem) return json({ error: problem }, 502);
    await store(env, { op: "donor", do: "told", id }); await note(env, who.name, `Emailed the update ${u.title} to ${d.donors.length} donors`);
    return json({ ok: true, count: d.donors.length });
  }
  if (["donorRemove", "ledgerRemove", "repairRemove", "updateRemove"].includes(b.action) && id) return await save({ do: b.action, id }) || done();
  return bad("unknown action");
}
const brivoAuth = env => env.BRIVO_AUTH || "https://auth.brivo.com";
async function brivoToken(env, k, form) {
  const r = await ask("Brivo", brivoAuth(env) + "/oauth/token", { method: "POST", body: new URLSearchParams(form),
    headers: { Authorization: "Basic " + btoa(k.client + ":" + k.secret), "api-key": k.key, "Content-Type": "application/x-www-form-urlencoded" } });
  if (!r.ok || !r.data.access_token) throw new Error(r.status >= 500 ? "Brivo could not answer just now. Please try again in a moment." : "Brivo did not accept the login. Please connect again and check the three keys.");
  return r.data;
}
async function readBrivo(env, k, access) {
  const r = await ask("Brivo", (env.BRIVO_API || "https://api.brivo.com") + "/v1/api/access-points?pageSize=100", { headers: { Authorization: "bearer " + access, "api-key": k.key } });
  if (r.status === 403) throw new Error("Brivo refused. Check the API key, and that your Brivo account has API access turned on.");
  if (!r.ok) throw new Error("Brivo could not list the doors just now. Please try again in a moment.");
  const doors = (r.data.data || []).map(x => ({ name: clean(x.name, 80), site: clean(x.siteName, 80) }));
  // the groups in Brivo decide which doors open. Not every login may list them; then the number is typed
  const g = await ask("Brivo", (env.BRIVO_API || "https://api.brivo.com") + "/v1/api/groups?pageSize=100", { headers: { Authorization: "bearer " + access, "api-key": k.key } }).catch(() => ({ ok: false }));
  return { doors, count: Number(r.data.count) || doors.length, groups: g.ok ? (g.data.data || []).map(x => ({ id: String(x.id), name: clean(x.name, 80) })) : null };
}
const link = async (env, id) => (await store(env, { op: "link", id })).json();
// ---- the doors. A login at Brivo works for 5 minutes and each renewal can only be used once, so one request at a time renews it
async function brivoAccess(env) {
  for (let i = 0; i < 12; i++) {
    const l = await link(env, "brivo"), k = l && await unlock(env, l.keys);
    if (!k) throw new Error(l ? AGAIN : "Brivo is not connected.");
    if (k.access && k.accessUntil > Date.now() + 30000) return k.access;
    if ((await (await store(env, { op: "lease", k: "brivo", ms: 25000 })).json()).free) {
      try {
        const t = await brivoToken(env, k, { grant_type: "refresh_token", refresh_token: k.refresh });
        await store(env, { op: "linkSave", id: "brivo", keys: await lockUp(env, { ...k, refresh: t.refresh_token || k.refresh, access: t.access_token, accessUntil: Date.now() + (Number(t.expires_in) || 300) * 1000 }) });
        return t.access_token;
      } catch (e) { await alarm(env, "link:brivo", "Brivo doors", e.message); throw e; } finally { await store(env, { op: "release", k: "brivo" }); }
    }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error("Brivo is busy. It is tried again in a few minutes.");
}
async function brivoCall(env, method, path, body) {
  const access = await brivoAccess(env), k = await unlock(env, (await link(env, "brivo")).keys);
  return ask("Brivo", (env.BRIVO_API || "https://api.brivo.com") + "/v1/api" + path, { method, headers: { Authorization: "bearer " + access, "api-key": k.key, ...(body && { "Content-Type": "application/json" }) }, ...(body && { body: JSON.stringify(body) }) });
}
const brivoNo = (r, what) => new Error(`Brivo did not ${what}: ` + (clean(r.data.message, 200) || "error " + r.status));
// Brivo's group for residents and the closing time, or null while the manager has not chosen a group
async function doorSet(env) { const i = JSON.parse((await link(env, "brivo"))?.info || "{}"); return i.group ? { group: i.group, close: i.close || "" } : null; }
// until when the paid time runs: the last paid day, at the time of day they paid or the fixed time of the house
const doorEnd = (g, set) => g.staff ? moment(Number(localDay().slice(0, 4)) + 1 + "-12-31", "23:59") : g.paid_until ? moment(g.paid_until, set?.close || g.paid_time || "23:59") : 0;
// what the door should be for this person now
function doorWant(g, set) {
  const to = doorEnd(g, set), on = !!g.has && g.door === "want" && to > Date.now();
  return on ? { on, to, from: Math.floor(g.since / 1000) * 1000, name: g.name, email: g.email || "", group: set.group } : { on, rest: !!g.door_invited && Date.now() - g.seen > 30 * DAY && Date.now() - (g.since || to || 0) > 30 * DAY };
}
// tells Brivo about one person. Who is new there is made shut off, and only opened after Brivo repeats the right end time
async function doorTell(env, g, w) {
  const save = set => store(env, { op: "doorSave", id: g.id, set }), stamp = t => new Date(t).toISOString().slice(0, 19) + "Z", same = (x, t) => Math.abs(Date.parse(x) - t) < 1000;
  const shut = async on => {
    const r = await brivoCall(env, "PUT", `/users/${g.brivo}/suspended`, { suspended: on });
    if (r.status === 404 && on) { g.brivo = null; await save({ brivo: null, door_group: null, door_invited: null }); return; }
    if (!r.ok) throw brivoNo(r, on ? "shut off the access" : "open the access");
    let is = r.data.suspended; if (typeof is !== "boolean") is = (await brivoCall(env, "GET", `/users/${g.brivo}/suspended`)).data.suspended;
    if (is !== on) throw new Error(on ? "Brivo still shows this person as active. Shut them off in Brivo Access now." : "Brivo still shows this person as shut off.");
  };
  if (!w.on) {
    if (!g.brivo) return;
    await shut(true);
    if (w.rest && g.brivo) { // away for 30 days: give the phone pass back, so somebody else can use it
      const r = await brivoCall(env, "POST", `/users/${g.brivo}/revoke-credentials`); if (!r.ok) throw brivoNo(r, "take back the phone pass"); await save({ door_invited: null });
    }
    return;
  }
  if (!w.email) throw new Error("There is no email address, so the door pass cannot be sent.");
  const [first, ...rest] = w.name.split(" "), body = { firstName: first, lastName: rest.join(" ") || first, externalId: g.id, emails: [{ address: w.email, type: "home" }], effectiveFrom: stamp(w.from), effectiveTo: stamp(w.to) };
  if (!g.brivo) {
    let r = await brivoCall(env, "GET", `/users/${g.id}/external`), id = r.ok && r.data.id; // made earlier, when the answer got lost
    if (!r.ok && r.status !== 404) throw brivoNo(r, "look up this person");
    if (!id) { r = await brivoCall(env, "POST", "/users", { ...body, suspended: true }); if (!r.ok || !r.data.id) throw brivoNo(r, "add this person"); id = r.data.id; }
    g.brivo = String(id); await save({ brivo: g.brivo });
  }
  const r = await brivoCall(env, "PATCH", "/users/" + g.brivo, body);
  if (r.status === 404) { await save({ brivo: null, door_group: null, door_invited: null }); throw new Error("This person was deleted in Brivo. They are added again at the next try."); }
  if (!r.ok) throw brivoNo(r, "save the time");
  const u = await brivoCall(env, "GET", "/users/" + g.brivo);
  if (!u.ok || !same(u.data.effectiveTo, w.to)) { await shut(true); throw new Error("Brivo did not keep the end time, so the access stays shut off."); }
  if (!(u.data.emails || []).some(e => (e.address || "").toLowerCase() === w.email.toLowerCase())) { await shut(true); throw new Error("Brivo did not keep the email address, so the pass cannot be sent. Add it in Brivo Access, then press Try again."); }
  if (g.door_group !== w.group) {
    if (g.door_group) { const o = await brivoCall(env, "DELETE", `/groups/${g.door_group}/users/${g.brivo}`); if (!o.ok && o.status !== 404 && o.status !== 400) throw brivoNo(o, "take them out of the old group"); }
    const p = await brivoCall(env, "PUT", `/groups/${encodeURIComponent(w.group)}/users/${g.brivo}`); if (!p.ok) throw brivoNo(p, "add them to the group for residents"); await save({ door_group: w.group });
  }
  await shut(false);
  if (g.door_invited !== w.email || g.door_again) {
    const path = `/users/${g.brivo}/credentials/digital-invitations`; if (g.door_again || g.door_invited) await brivoCall(env, "DELETE", path);
    const i = await brivoCall(env, "POST", path + "?sendInvitationEmail=true&nfcEnabled=false&language=en");
    if (i.status === 412) throw new Error("There are no phone passes left in Brivo, so no pass was emailed. Buy more, or take back old ones in Brivo Access.");
    if (!i.ok && i.status !== 409) throw brivoNo(i, "email the door pass"); await save({ door_invited: w.email, door_again: null });
  }
}
// brings Brivo in line with who has a bunk and paid. Runs after every change and every 5 minutes; what failed is tried again
async function doorSync(env, only) {
  const set = await doorSet(env); if (!set) return;
  const { guests, gone } = await (await store(env, { op: "doorList", guest: only })).json(); let done = 0;
  for (const g of guests) {
    const w = doorWant(g, set), sent = JSON.stringify(w);
    if ((sent === g.door_sent && !g.door_problem) || (g.door_problem && sent === g.door_sent && g.door_tried > Date.now() - 4 * 60000)) continue;
    if (++done > 4) break; // the rest follows in 5 minutes
    if (!(await (await store(env, { op: "lease", k: "door:" + g.id, ms: 60000 })).json()).free) continue;
    let problem = "", last;
    try {
      for (let i = 0; i < 2; i++) { // it may have changed while Brivo was answering
        const now = (await (await store(env, { op: "doorList", guest: g.id })).json()).guests[0]; if (!now) break;
        const want = doorWant(now, set), text = JSON.stringify(want); if (text === last) break; last = text;
        await doorTell(env, now, want); if (text !== now.door_sent && (want.on || (now.brivo && /"on":true/.test(now.door_sent || "")))) await note(env, "Doors", want.on ? `${now.name} can open the door until ${houseDay(want.to)} ${houseClock(want.to)}` : `${now.name} can no longer open the door`);
      }
    } catch (e) { problem = e.message; }
    await store(env, { op: "doorSave", id: g.id, set: { door_sent: last ?? sent, door_problem: problem || null, door_tried: Date.now() } });
    await alarm(env, "door:" + g.id, "Doors", problem && `${g.name}: ${problem}`); await store(env, { op: "release", k: "door:" + g.id });
  }
  for (const x of gone) { let r; try { r = await brivoCall(env, "DELETE", "/users/" + x.brivo); } catch (e) { r = { ok: false, status: 0, data: { message: e.message } }; }
    if (r.ok || r.status === 404) await store(env, { op: "doorGone", brivo: x.brivo }); await alarm(env, "doorgone:" + x.brivo, "Doors", r.ok || r.status === 404 ? "" : `${x.name} was deleted here but not in Brivo yet: ${brivoNo(r, "delete them").message}`); }
}
// which reminder this person should get now: "soon" 3 days before the paid time ends (2 if it could not go out), "last" on the
// last day, or the evening before when it ends early in the morning. Only by day, and "soon" not right after paying
function remindKind(g, set) {
  const now = Date.now(), hour = Number(houseClock(now).slice(0, 2)), left = Math.round((Date.parse(g.paid_until) - Date.parse(localDay())) / DAY), end = doorEnd(g, set);
  if (hour < 8 || hour >= 20 || end <= now) return "";
  if (g.remind_last !== g.paid_until && (left === 0 || (left === 1 && hour >= 17 && houseClock(end) < "10:00"))) return "last";
  return g.remind_soon !== g.paid_until && (left === 3 || left === 2) && !(g.paid > now - 20 * 3600000) ? "soon" : "";
}
function remindMail(g, kind, set) {
  const end = doorEnd(g, set), timed = !!(set?.close || g.paid_time), door = timed && set && g.door === "want", today = houseDay(end) === localDay();
  const day = lang => new Date(g.paid_until + "T12:00:00Z").toLocaleDateString(lang, { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }), clock = lang => new Date(end).toLocaleTimeString(lang, { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" });
  const bunk = g.number + (g.place ? ", " + g.place : ""), en = kind === "last" ? (today ? "today, " : "tomorrow, ") : "on ", es = kind === "last" ? (today ? "hoy, " : "mañana, ") : "el ";
  const parts = [`Hello ${g.name},`, `Your paid time at The Work House, bunk ${bunk}, ends ${en}${day("en-US")}${timed ? ` at ${clock("en-US")}` : ""}.`, "To stay longer, please pay at the front desk before then." + (door ? " If it is not paid, your phone stops opening the door at that time." : ""), "Already paid, or a question? Call (210) 836-7736.",
    `Hola ${g.name}:`, `Su tiempo pagado en The Work House, litera ${bunk}, termina ${es}${day("es-US")}${timed ? `, hora: ${clock("es-US")}` : ""}.`.replace("..", "."), "Para quedarse más tiempo, por favor pague en la recepción antes de que termine." + (door ? " Si no se paga, su teléfono deja de abrir la puerta a esa hora." : ""), "¿Ya pagó o tiene preguntas? Llame al (210) 836-7736."];
  const safe = t => t.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  return { subject: kind === "last" ? `The Work House: your paid time ends ${today ? "today" : "tomorrow"}` : `The Work House: your paid time ends ${day("en-US")}`, textContent: parts.join("\n\n"), htmlContent: "<html><body>" + parts.map((p, i) => (i === 4 ? "<hr>" : "") + "<p>" + safe(p) + "</p>").join("") + "</body></html>" };
}
async function remind(env) {
  const set = await doorSet(env), list = (await (await store(env, { op: "remindList" })).json()).map(g => ({ ...g, kind: remindKind(g, set) })).filter(g => g.kind && !(g.remind_tried > Date.now() - 3600000));
  if (!list.length) return;
  const l = await link(env, "brevo"), info = JSON.parse(l?.info || "{}"); if (info.quiet) return alarm(env, "reminders", "Reminders", "");
  const k = l && await unlock(env, l.keys), from = k && info.senders?.find(s => s.email === k.sender);
  await alarm(env, "reminders", "Reminders", from ? "" : "Reminders to residents cannot be sent. " + (!l ? "Connect Brevo on the Connections page." : !k ? AGAIN : "Choose the sending address on the Connections page, under Brevo.")); if (!from) return;
  if (!(await (await store(env, { op: "lease", k: "remind", ms: 240000 })).json()).free) return;
  try {
    for (const g of list.slice(0, 15)) { // the rest follows in 5 minutes
      const save = sent => store(env, { op: "reminded", guest: g.id, kind: g.kind, day: g.paid_until, sent });
      let r; try { r = await brevo(env, k.key, "/v3/smtp/email", { sender: { name: from.name || "The Work House", email: from.email }, to: [{ email: g.email, name: g.name }], ...remindMail(g, g.kind, set) }); }
      catch (e) { await save(true); continue; } // no answer: it may have gone out, so it is not sent twice. It is on the Notifications page
      await save(r.ok); if (r.ok) await note(env, "Reminders", `Emailed ${g.name}: paid time ends ${g.paid_until}`);
      else if (r.status === 401 || r.status === 429) break; // the same for everyone; again in an hour
    }
  } finally { await store(env, { op: "release", k: "remind" }); }
}
// every 5 minutes: payments nobody is watching any more, the doors, and one text message about what is new on the Notifications page
async function watch(env) {
  const { waiting } = await (await store(env, { op: "doorList" })).json();
  for (const p of waiting) try { await runPayment(env, p.id); } catch (e) { /* it is on the Notifications page */ }
  try { await doorSync(env); } catch (e) { await alarm(env, "doors", "Doors", e.message); }
  try { await thankGifts(env); } catch (e) { await alarm(env, "gifts", "Donations", e.message); }
  try { await remind(env); } catch (e) { await alarm(env, "reminders", "Reminders", "Reminders to residents failed: " + e.message); }
  const l = await (await store(env, { op: "failures", tell: true })).json(), news = l.filter(f => f.area !== "Text messages");
  if (news.length) await sendText(env, env.ALERT_TO, `Work House: ${news.length === 1 ? "something failed" : news.length + " things failed"}. ${news[0].area}: ${news[0].text.slice(0, 200)} See ${env.SITE}staff-alerts.html`);
}
async function linksFor(env) {
  const one = async id => { const l = await link(env, id); return l ? { saved: true, info: JSON.parse(l.info || "null"), problem: l.problem, checked: l.checked } : { saved: false }; };
  return { square: await one("square"), brivo: await one("brivo"), brevo: await one("brevo") };
}
// look again with the keys we have, and remember what went wrong if it did
async function checkLink(env, id) {
  const l = await link(env, id);
  if (!l) return;
  const k = await unlock(env, l.keys);
  let keys = l.keys, info = null, problem = "";
  try {
    if (!k) throw new Error(AGAIN);
    if (id === "square") info = { ...await readSquare(env, k.token), terminals: k.terminals || [], app: k.app || "" };
    else if (id === "brevo") { info = await readBrevo(env, k.key); info.sender = info.senders.some(s => s.email === k.sender) ? k.sender : ""; info.quiet = !!JSON.parse(l.info || "{}").quiet; }
    else {
      const old = JSON.parse(l.info || "{}"), access = await brivoAccess(env); keys = (await link(env, "brivo")).keys; // the login may just have been renewed
      info = { ...await readBrivo(env, k, access), group: old.group || "", close: old.close || "" };
    }
  } catch (e) { problem = e.message; }
  await store(env, { op: "linkSave", id, keys, info: info && JSON.stringify(info), problem });
}
// The employees are kept in Square. Read them all, now or when the last time was 10 minutes ago. When Square does not
// answer nothing changes here: nobody is added or shut out because of a bad connection
async function syncTeam(env, now) {
  const [l, t] = await Promise.all([link(env, "square"), link(env, "team")]);
  if (!l || (!now && t && t.checked > Date.now() - 10 * 60000)) return "";
  let problem = "";
  try {
    const k = await unlock(env, l.keys), list = [];
    if (!k) throw new Error(AGAIN);
    let cursor;
    do {
      const r = await square(env, k.token, "/v2/team-members/search", { limit: 100, ...(cursor && { cursor }) });
      if (!r.ok) throw new Error("Square did not give the list of employees: " + squareSaid(r));
      list.push(...(r.data.team_members || [])); cursor = r.data.cursor;
    } while (cursor && list.length < 5000);
    if (!list.length || cursor) throw new Error("Square gave no complete list of employees, so nothing was changed here.");
    // the owner is the manager here, with the manager's own login
    const team = list.filter(m => !m.is_owner).map(m => ({ square: m.id, active: m.status === "ACTIVE", name: personName([m.given_name, m.family_name].filter(Boolean).join(" ")) || "No name", phone: phoneOf(m.phone_number) || "", email: emailOf(m.email_address) || "", job: clean(m.wage_setting?.job_assignments?.[0]?.job_title, 60), jobId: m.wage_setting?.job_assignments?.[0]?.job_id || "" }));
    // every job title there is; when Square does not give that list, the titles the employees have
    let titles = [], complete = true;
    try { titles = await squareJobs(env, k.token); } catch (e) { complete = false; }
    for (const t of team) if (t.active && t.job && t.jobId && !titles.some(x => x.id === t.jobId)) titles.push({ id: t.jobId, title: t.job });
    const d = await (await store(env, { op: "team", list: team, titles: titles.filter(t => t.title), complete })).json();
    if (d.added.length) await note(env, "Square", "New employees: " + d.added.join(", ").slice(0, 400));
    if (d.off.length) await note(env, "Square", "No longer active, login closed: " + d.off.join(", ").slice(0, 400));
  } catch (e) { problem = e.message; }
  await store(env, { op: "linkSave", id: "team", keys: "-", problem });
  return problem;
}
// the moment a clock in this time zone shows this day and time
function moment(day, time, zone = "America/Chicago") {
  const want = Date.parse(`${day}T${time}:00Z`);
  const shows = t => Date.parse(new Date(t).toLocaleString("sv-SE", { timeZone: zone }).replace(" ", "T") + "Z");
  let t = want;
  for (let i = 0; i < 2; i++) t += want - shows(t); // twice, for the days the clock changes
  return t;
}
// Square wants the time of the house with its distance to world time, like 2026-12-28T08:00:00-06:00
function houseTime(day, time, zone) {
  const off = Math.round((Date.parse(`${day}T${time}:00Z`) - moment(day, time, zone)) / 60000), n = Math.abs(off), two = x => String(x).padStart(2, "0");
  return `${day}T${time}:00${off < 0 ? "-" : "+"}${two(Math.floor(n / 60))}:${two(n % 60)}`;
}
// What Square knows about today, at most a minute old: the money of the last 7 days and who is clocked in.
// Each part keeps its last numbers, with their time, when Square does not answer
async function squareToday(env) {
  const [l, old] = await Promise.all([link(env, "square"), link(env, "today")]);
  if (!l) return null;
  const had = old && JSON.parse(old.info || "null"), was = had && had.day === localDay() ? had : { day: localDay() };
  if (was.money !== undefined && old.checked > Date.now() - 60000) return was;
  const k = await unlock(env, l.keys), places = (JSON.parse(l.info || "{}").places || []).filter(p => p.active);
  const all = async (path, key, what, body) => {
    const list = []; let cursor, n = 0;
    do {
      const r = await square(env, k.token, body ? path : path + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""), body && { ...body, ...(cursor && { cursor }) });
      if (!r.ok) throw new Error(`Square did not give ${what}: ` + squareSaid(r));
      list.push(...(r.data[key] || [])); cursor = r.data.cursor;
    } while (cursor && ++n < 20);
    if (cursor) throw new Error(`Square has too much to count for ${what}. Look in Square.`);
    return list;
  };
  const day = t => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/Chicago" }), since = new Date(moment(localDay(6), "00:00")).toISOString();
  const money = async () => {
    // Square lists the payments of one location at a time, the refunds of all of them together
    const q = "?limit=100&begin_time=" + encodeURIComponent(since);
    const [refunds, ...pays] = await Promise.all([all("/v2/refunds" + q, "refunds", "the refunds"), ...places.map(p => all("/v2/payments" + q + "&location_id=" + encodeURIComponent(p.id), "payments", "the sales"))]);
    const sum = { today: 0, week: 0, cash: 0, card: 0, back: 0, count: 0 };
    const add = (t, cents) => { sum.week += cents; if (day(t) !== localDay()) return false; sum.today += cents; return true; };
    for (const p of pays.flat()) if (p.status === "COMPLETED") { const c = p.total_money?.amount || 0; if (add(p.created_at, c)) { sum.count++; sum[p.source_type === "CASH" ? "cash" : "card"] += c; } }
    for (const r of refunds) if (["COMPLETED", "PENDING"].includes(r.status)) { const c = r.amount_money?.amount || 0; if (add(r.created_at, -c)) sum.back += c; }
    return sum;
  };
  const working = async () => (await all("/v2/labor/timecards/search", "timecards", "who is clocked in", { limit: 200, query: { filter: { status: "OPEN" } } }))
    .map(t => ({ square: t.team_member_id || "", since: Date.parse(t.start_at), rest: (t.breaks || []).some(b => !b.end_at), job: clean(t.wage?.title, 60) })).sort((a, b) => a.since - b.since);
  const part = async (name, fn) => { try { if (!k) throw new Error(AGAIN); return { [name]: await fn(), [name + "At"]: Date.now(), [name + "No"]: "" }; } catch (e) { return { [name]: was[name] ?? null, [name + "At"]: was[name + "At"] || 0, [name + "No"]: e.message }; } };
  const now = { day: localDay(), ...Object.assign({}, ...await Promise.all([part("money", money), part("working", working)])) };
  await store(env, { op: "linkSave", id: "today", keys: "-", info: JSON.stringify(now) });
  return now;
}
async function overview(env) {
  const start = moment(localDay(), "00:00"), [sq, plan, names, desk] = await Promise.all([squareToday(env), schedule(env), ...[{ op: "teamNames" }, { op: "todayDesk", week: moment(localDay(6), "00:00") }].map(async o => (await store(env, o)).json())]);
  let money = sq && sq.money;
  if (!sq) { // without Square only the payments written down at check-in are known
    const day = desk.paid.filter(p => p.done >= start), add = l => l.reduce((t, p) => t + p.cents, 0);
    money = { today: add(day), week: add(desk.paid), cash: add(day.filter(p => p.method === "cash")), card: add(day.filter(p => p.method !== "cash")), back: 0, count: day.length };
  }
  const working = ((sq && sq.working) || []).map(({ square, job, ...w }) => { const p = names.find(p => p.square === square); return { ...w, square, name: p?.name || "Someone who is not on the list", job: job || p?.job || "" }; });
  return { square: !!sq, money, moneyAt: sq?.moneyAt, moneyNo: sq?.moneyNo || "", working: sq && !sq.working ? null : working.map(({ square, ...w }) => w), workingAt: sq?.workingAt, workingNo: sq?.workingNo || "",
    shifts: plan.shifts.filter(s => s.start.startsWith(localDay())).map(({ square, ...s }) => ({ ...s, here: !!square && working.some(w => w.square === square) })), shiftsNo: sq ? plan.problem : "",
    fresh: desk.fresh.map(({ guest, ...f }) => ({ ...f, today: f.done >= start })), bunks: desk.bunks, free: desk.free };
}
// the published shifts from today, at most 5 minutes old
async function schedule(env) {
  const [l, old] = await Promise.all([link(env, "square"), link(env, "shifts")]);
  if (!l) return { shifts: [], problem: "Square is not connected yet. The manager can connect it on the Connections page." };
  let info = old && JSON.parse(old.info || "null"), problem = "", checked = old?.checked;
  if (!old || old.checked < Date.now() - 5 * 60000) {
    try {
      const k = await unlock(env, l.keys), shifts = [];
      if (!k) throw new Error(AGAIN);
      let cursor, n = 0;
      do {
        const r = await square(env, k.token, "/v2/labor/scheduled-shifts/search", { limit: 50, query: { filter: { start: { start_at: new Date(Date.now() - DAY).toISOString(), end_at: new Date(Date.now() + (WEEKS + 1) * DAY).toISOString() } }, sort: { field: "START_AT", order: "ASC" } }, ...(cursor && { cursor }) });
        if (!r.ok) throw new Error("Square did not give the schedule: " + squareSaid(r));
        for (const { id, published_shift_details: s } of r.data.scheduled_shifts || []) if (s && !s.is_deleted) shifts.push({ id, who: s.team_member_id || "", place: s.location_id || "", start: clean(s.start_at, 16), end: clean(s.end_at, 16), notes: clean(s.notes, 300) });
        cursor = r.data.cursor;
      } while (cursor && ++n < 20);
      info = { shifts, all: !cursor }; checked = Date.now();
      await store(env, { op: "linkSave", id: "shifts", keys: "-", info: JSON.stringify(info) });
    } catch (e) { problem = e.message; }
  }
  const names = Object.fromEntries((await (await store(env, { op: "teamNames" })).json()).map(p => [p.square, p])), places = JSON.parse(l.info || "{}").places || [], last = localDay(1 - WEEKS),
    now = new Date().toLocaleString("sv-SE", { timeZone: "America/Chicago" }).replace(" ", "T").slice(0, 16); // a night shift from yesterday stays until it ends
  return { problem, checked, shifts: (info?.shifts || []).filter(s => (s.start.slice(0, 10) >= localDay() || s.end > now) && s.start.slice(0, 10) <= last)
    .map(({ who, place, ...s }) => ({ ...s, square: who, name: who ? names[who]?.name || "Someone" : "Open shift", job: names[who]?.job || "", place: places.length > 1 ? places.find(p => p.id === place)?.name || "" : "" })) };
}

// The manager's changes go into Square first; Square emails the employee about it. The list here gets the same
// change, because Square's own search can be a few seconds behind
async function changeShift(env, b) {
  const l = await link(env, "square"), k = l && await unlock(env, l.keys);
  if (!k) throw new Error(l ? AGAIN : "Connect Square first, on the Connections page.");
  await schedule(env);
  const go = async (path, body, method) => { const r = await square(env, k.token, "/v2/labor/scheduled-shifts" + path, body, method); if (!r.ok) throw new Error("Square did not save the shift: " + squareSaid(r)); return r.data.scheduled_shift || {}; };
  const publish = (id, key) => go(`/${encodeURIComponent(id)}/publish`, { idempotency_key: key, scheduled_shift_notification_audience: "AFFECTED" });
  let id = b.shift, add = null;
  if (b.action === "remove") {
    await go("/" + encodeURIComponent(id), { scheduled_shift: { draft_shift_details: { is_deleted: true } } }, "PUT");
    await publish(id, crypto.randomUUID());
  } else {
    // an end that is not later than the start is on the next day (a night shift)
    const next = new Date(Date.parse(b.day + "T12:00:00Z") + (b.end <= b.start ? DAY : 0)).toISOString().slice(0, 10);
    const d = { location_id: b.place.id, job_id: b.job, start_at: houseTime(b.day, b.start, b.place.zone), end_at: houseTime(next, b.end, b.place.zone), notes: b.notes || undefined, team_member_id: b.who || undefined };
    id = (await go("", { idempotency_key: b.id, scheduled_shift: { draft_shift_details: d } })).id;
    await publish(id, b.id + "-p");
    add = { id, who: b.who, place: b.place.id, start: d.start_at.slice(0, 16), end: d.end_at.slice(0, 16), notes: b.notes };
  }
  const c = await link(env, "shifts"), info = JSON.parse(c?.info || "null");
  if (info) await store(env, { op: "linkSave", id: "shifts", keys: "-", info: JSON.stringify({ ...info, shifts: [...info.shifts.filter(s => s.id !== id), ...(add ? [add] : [])].sort((x, y) => x.start < y.start ? -1 : 1) }) });
}
// the job titles in Square
async function squareJobs(env, token) {
  const jobs = []; let cursor;
  do {
    const r = await square(env, token, "/v2/team-members/jobs" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""));
    if (!r.ok) throw new Error(squareSaid(r));
    jobs.push(...(r.data.jobs || []).map(j => ({ id: j.id, title: clean(j.title, 60) }))); cursor = r.data.cursor;
  } while (cursor && jobs.length < 1000);
  return jobs;
}
// what the form for a new shift needs. Square wants a job with every shift
async function shiftForm(env) {
  const l = await link(env, "square"), k = l && await unlock(env, l.keys);
  if (!k) return null;
  let jobs;
  try { jobs = await squareJobs(env, k.token); } catch (e) { return { problem: "Square did not give the list of jobs: " + e.message }; }
  return { jobs, people: (await (await store(env, { op: "teamNames", on: true })).json()).map(p => ({ id: p.square, name: p.name, job: p.job })), places: (JSON.parse(l.info || "{}").places || []).filter(p => p.active) };
}

// The small Square Reader only works inside the Square app, so our page opens that app on the same phone or tablet with the amount
// filled in. Square names the sale in its answer; without an answer we look for the code in the note. Paid is only what Square itself confirms
const giftCode = id => "WH-" + id.slice(0, 8).toUpperCase();
function readerLinks(p, app, back) {
  const note = `Donation, The Work House ${giftCode(p.id)}`, e = encodeURIComponent, pos = "com.squareup.pos.";
  return { ios: "square-commerce-v1://payment/create?data=" + e(JSON.stringify({ amount_money: { amount: String(p.cents), currency_code: "USD" }, callback_url: back, client_id: app, version: "1.3", notes: note, state: p.id, location_id: p.device, options: { supported_tender_types: ["CREDIT_CARD"], clear_default_fees: true, auto_return: true } })),
    android: "intent:#Intent;" + ["action=com.squareup.pos.action.CHARGE", "package=com.squareup", `S.${pos}WEB_CALLBACK_URI=${e(back)}`, `S.${pos}CLIENT_ID=${e(app)}`, `S.${pos}API_VERSION=v2.0`, `i.${pos}TOTAL_AMOUNT=${p.cents}`, `S.${pos}CURRENCY_CODE=USD`, `S.${pos}TENDER_TYPES=${pos}TENDER_CARD`, `S.${pos}LOCATION_ID=${e(p.device)}`, `l.${pos}AUTO_RETURN_TIMEOUT_MS=4000`, `S.${pos}NOTE=${e(note)}`, `S.${pos}REQUEST_METADATA=${p.id}`].join(";") + ";end" };
}
async function readerPaid(env, token, p, cancel) {
  const code = giftCode(p.id), get = path => square(env, token, path), again = r => { if (!r.ok && r.status !== 404) throw new Error("Square did not answer clearly: " + squareSaid(r)); return r; };
  if (p.method === "online" && !p.checkout) return (cancel || p.created < Date.now() - 3600000) && await store(env, { op: "paySettle", id: p.id, status: "cancelled", problem: "Not paid." }), (await store(env, { op: "payment", id: p.id })).json();
  let o = p.checkout && again(await get("/v2/orders/" + encodeURIComponent(p.checkout))).data.order;
  if (!o) {
    const r = again(await square(env, token, "/v2/orders/search", { location_ids: [p.device], limit: 200, query: { filter: { date_time_filter: { created_at: { start_at: new Date(p.created - 60000).toISOString(), end_at: new Date(Date.now() + 60000).toISOString() } } }, sort: { sort_field: "CREATED_AT", sort_order: "ASC" } } }));
    o = (r.data.orders || []).find(o => o.state !== "CANCELED" && JSON.stringify(o).includes(code));
  }
  const t = o?.tenders?.[0], pid = t && (t.payment_id || t.id), pay = pid && again(await get("/v2/payments/" + encodeURIComponent(pid))).data.payment;
  if (pay?.status === "COMPLETED") {
    if (o.location_id !== p.device || Date.parse(o.created_at) < p.created - 5 * 60000 || (await (await store(env, { op: "receiptUsed", id: p.id, receipt: pid })).json()).used) throw new Error("The sale the Square app named is not this donation. Please look in Square.");
    if ((o.total_money?.amount || 0) - (o.total_tip_money?.amount || 0) !== p.cents) throw new Error("Square reports a different amount. Please look at it in Square before you go on.");
    if ((await (await store(env, { op: "paySettle", id: p.id, status: "paid", receipt: pid })).json()).ok) await note(env, p.by_name, `${p.name} gave ${dollars(p.cents)} ${p.method === "online" ? "on the website" : "by card on the Square Reader"}`);
  } else if (!pay && p.method === "online") { // the payment page closes after a day, so it can never be paid unseen
    if (p.created < Date.now() - 26 * 3600000) { const r = await square(env, token, "/v2/online-checkout/payment-links/" + encodeURIComponent(p.link), null, "DELETE"); again(r); await store(env, { op: "paySettle", id: p.id, status: "cancelled", problem: "Not paid." }); }
  } else if (!pay && (cancel || p.created < Date.now() - 26 * 3600000)) await store(env, { op: "paySettle", id: p.id, status: "cancelled", problem: cancel ? "Cancelled." : "Square never reported this one as paid." });
  return (await store(env, { op: "payment", id: p.id })).json();
}
// The receipt. It only speaks of taxes when the manager has filled in the tax ID and confirmed that the house is a 501(c)(3)
const taxInfo = async env => { const t = JSON.parse((await link(env, "taxinfo"))?.info || "{}"); return { legal: t.legal || "The Work House of San Antonio", ein: t.ein || "", ok: !!(t.ok && t.ein) }; };
async function receiptOf(env, p) {
  const t = await taxInfo(env);
  return { no: houseDay(p.done).slice(0, 4) + "-" + p.id.slice(0, 8).toUpperCase(), name: p.name, contact: p.contact || "", cents: p.cents, day: houseDay(p.done), how: { online: "Card, on our website", reader: "Card", terminal: "Card", cash: "Cash" }[p.method] || "Card", ...t, address: "1000 Fredericksburg Rd, San Antonio, TX 78201" };
}
async function sendReceipt(env, p) {
  const r = await receiptOf(env, p), on = lang => new Date(p.done).toLocaleDateString(lang, { timeZone: "America/Chicago", month: "long", day: "numeric", year: "numeric" });
  return mailDonors(env, [{ email: p.email, name: p.contact || p.name }], { subject: `${r.ok ? "Your donation receipt for taxes" : "Your donation receipt"}, The Work House`, ...letter([`Dear ${p.contact || p.name},`, `Thank you for your gift. It helps keep the beds safe, clean and affordable for working men in San Antonio.`,
    `DONATION RECEIPT\nReceipt number: ${r.no}\nReceived from: ${r.name}\nAmount: ${dollars(r.cents)}\nDate received: ${on("en-US")}\nPaid by: ${r.how}\nReceived by: ${r.legal}, ${r.address}${r.ein ? `\nTax ID (EIN): ${r.ein}` : ""}`,
    r.ok ? `${r.legal} is a tax-exempt organization under section 501(c)(3) of the Internal Revenue Code. No goods or services were provided in exchange for this gift. Please keep this receipt for your tax records.` : "This receipt shows what you gave. It does not say that the gift can be deducted from your taxes.",
    `Gracias por su donación de ${dollars(r.cents)}, recibida el ${on("es-US")}.${r.ok ? " Guarde este recibo para sus impuestos." : ""}`], env.SITE + "donate.html?receipt=" + p.id, "See and print the receipt") });
}
// a receipt by email for every paid donation with an address, once
async function thankGifts(env) {
  const list = await (await store(env, { op: "giftThanks" })).json(); if (!list.length || !JSON.parse((await link(env, "brevo"))?.info || "{}").sender) return;
  for (const g of list) {
    if (!(await (await store(env, { op: "giftThanked", id: g.id })).json()).free) continue;
    const no = await sendReceipt(env, g);
    await alarm(env, "thanks:" + g.id, "Donations", no && `The receipt for ${g.name} may not have gone out: ${no}`);
  }
}
// Card payments on a Square Terminal, and cash, which Square also keeps the books of. The payment's own id goes along, so asking Square twice never charges twice.
// Square says when it is paid; until then the payment stays "waiting", also when Square or the internet is down.
async function runPayment(env, id, cancel) {
  try { const p = await askPayment(env, id, cancel); if (p) await alarm(env, "pay:" + id, "Payments", ""); return p; }
  catch (e) { const p = await (await store(env, { op: "payment", id })).json(); if (p) await alarm(env, "pay:" + id, "Payments", `The payment of ${p.name}, ${dollars(p.cents)}, is not settled: ${e.message}`); throw e; }
}
async function askPayment(env, id, cancel) {
  const p = await (await store(env, { op: "payment", id })).json();
  if (!p || p.status !== "waiting") return p;
  const l = await link(env, "square"), k = l && await unlock(env, l.keys);
  if (!l && cancel) { await store(env, { op: "paySettle", id, status: "cancelled", problem: "Square was disconnected. Look in Square whether this was paid." }); return (await store(env, { op: "payment", id })).json(); }
  if (!k) throw new Error(l ? AGAIN : "Square is not connected. The manager can connect it on the Connections page.");
  if (p.method === "reader" || p.method === "online") return readerPaid(env, k.token, p, cancel);
  const about = p.plan === "gift" ? "Donation, The Work House" : "The Work House, " + (p.plan === "fines" ? "fines" : (PRICES[p.plan]?.name || "stay") + (p.fines ? " and fines" : "")), money = { amount: p.cents, currency: "USD" };
  if (p.method === "cash") {
    const r = await square(env, k.token, "/v2/payments", { source_id: "CASH", idempotency_key: p.id, amount_money: money, cash_details: { buyer_supplied_money: money }, location_id: p.device, reference_id: p.id, note: about, ...(p.team && { team_member_id: p.team }) });
    if (r.ok && r.data.payment?.status === "COMPLETED") {
      if ((await (await store(env, { op: "paySettle", id, status: "paid", receipt: r.data.payment.id })).json()).ok) await note(env, p.by_name, `Took ${dollars(p.cents)} from ${p.name}, cash, recorded in Square`);
    } else if (r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 408) await store(env, { op: "paySettle", id, status: "cancelled", problem: "Square did not record this cash: " + squareSaid(r) });
    else throw new Error("Square has not confirmed the cash yet. This page keeps trying. It is never counted twice.");
    return (await store(env, { op: "payment", id })).json();
  }
  let r = p.checkout ? await square(env, k.token, "/v2/terminals/checkouts/" + encodeURIComponent(p.checkout))
    : await square(env, k.token, "/v2/terminals/checkouts", { idempotency_key: p.id, checkout: { amount_money: money, reference_id: p.id, note: about, ...(p.team && { team_member_id: p.team }), device_options: { device_id: p.device } } });
  if (!r.ok) {
    // a clear no to a new request means nothing was charged; anything else stays waiting and can be asked again
    if (!p.checkout && r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 408) await store(env, { op: "paySettle", id, status: "cancelled", problem: squareSaid(r) });
    else throw new Error("Square did not answer clearly: " + squareSaid(r) + " Look at the terminal, then press Check again.");
    return (await store(env, { op: "payment", id })).json();
  }
  if (!p.checkout) await store(env, { op: "paySent", id, checkout: r.data.checkout.id });
  if (cancel && ["PENDING", "IN_PROGRESS"].includes(r.data.checkout.status)) {
    const c = await square(env, k.token, "/v2/terminals/checkouts/" + encodeURIComponent(r.data.checkout.id) + "/cancel", {});
    if (!c.ok) throw new Error("Square could not cancel it: " + squareSaid(c) + " Look at the terminal.");
    r = c;
  }
  const c = r.data.checkout;
  if (c.status === "COMPLETED") {
    if (c.amount_money?.amount !== p.cents) throw new Error("Square reports a different amount. Please look at it in Square before you go on.");
    if ((await (await store(env, { op: "paySettle", id, status: "paid", receipt: (c.payment_ids || []).join(", ") })).json()).ok) await note(env, p.by_name, `${p.name} paid ${dollars(p.cents)} by card on the Square Terminal`);
  } else if (c.status === "CANCELED") await store(env, { op: "paySettle", id, status: "cancelled", problem: { BUYER_CANCELED: "Cancelled on the terminal.", SELLER_CANCELED: "Cancelled.", TIMED_OUT: "Nobody paid in time, or the terminal is off." }[c.cancel_reason] || "Not paid." });
  return (await store(env, { op: "payment", id })).json();
}

// Brivo sends the manager back with a code. The state was made by us minutes ago for this one login and works once
async function brivoBack(env, url, back) {
  const l = await (await store(env, { op: "linkTake", id: "brivo-start" })).json(), k = l && await unlock(env, l.keys), state = url.searchParams.get("state") || "", code = url.searchParams.get("code");
  if (!k || l.checked < Date.now() - 10 * 60000 || !same(state, k.state)) return "This Brivo login is too old or was already used. Go back to Connections and press Connect Brivo again.";
  if (!code) return "Brivo did not give permission. Go back to Connections and try again.";
  try {
    const { state: _, ...keep } = k, t = await brivoToken(env, k, { grant_type: "authorization_code", code, redirect_uri: back, client_id: k.client, client_secret: k.secret });
    if (!t.refresh_token) return "Brivo did not allow a lasting connection. The application in Brivo needs the refresh token option.";
    const info = await readBrivo(env, k, t.access_token), was = JSON.parse((await link(env, "brivo"))?.info || "{}"); info.group = was.group || ""; info.close = was.close || "";
    await store(env, { op: "linkSave", id: "brivo", keys: await lockUp(env, { ...keep, refresh: t.refresh_token }), info: JSON.stringify(info) });
    await note(env, "Manager", "Connected Brivo");
    return "";
  } catch (e) { return e.message; }
}

// ---- text messages through Twilio; false when it is not set up or did not work
async function sendText(env, to, body) {
  if (!env.TWILIO_SID || !env.TWILIO_TOKEN || !env.TWILIO_FROM || !to) return false;
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_SID}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(env.TWILIO_SID + ":" + env.TWILIO_TOKEN), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: env.TWILIO_FROM, Body: body.slice(0, 480) })
  }).catch(() => null);
  await alarm(env, "texts", "Text messages", r && r.ok ? "" : "A text message could not be sent" + (r ? " (Twilio error " + r.status + ")." : ", Twilio did not answer."));
  return !!r && r.ok;
}
async function alertStaff(env, job) {
  const kind = job.type === "day" ? "Day work" : "Job hire";
  await sendText(env, env.ALERT_TO, `Work House: new job post waiting for approval. ${kind}: ${job.title} (${job.biz}). Approve: ${env.SITE}staff-jobs.html`);
}

// a job as typed in a form, tidied up, or what is wrong with it
function jobFrom(b) {
  const job = {
    id: crypto.randomUUID(),
    type: b?.type === "hire" ? "hire" : "day",
    biz: clean(b?.biz, MAX.biz), title: clean(b?.title, MAX.title), phone: clean(b?.phone, MAX.phone),
    pay: clean(b?.pay, MAX.pay), where: clean(b?.where, MAX.where), details: clean(b?.details, MAX.details)
  };
  if (!job.biz || !job.title || !job.phone || !job.pay || !job.where) return { error: "Please fill in every field." };
  if (!/\d{3}.*\d{4}/.test(job.phone)) return { error: "Please give a phone number." };
  return { job };
}

// takes only the form's own fields; missing is the label of a field that must be filled in
function fillIn(form, given) {
  const data = {};
  for (const [f, , max] of form.fields) data[f] = clean(given?.[f], max);
  return { data, missing: form.fields.find(([f, , , required]) => required && !data[f])?.[1] };
}

// the answers to the assignments of someone's position. The text is kept in the report, so it still reads the same
// after the manager changes the assignments
function answers(tasks, given) {
  const out = [];
  for (const { id, text } of tasks) {
    const a = given && Object.hasOwn(given, id) ? given[id] : null, done = a?.done === "yes", why = done ? "" : clean(a?.why, 300);
    if (!done && a?.done !== "no") return { error: `Please answer the assignment “${text}”.` };
    if (!done && !why) return { error: `Please write why “${text}” was not done.` };
    out.push({ text, done, why });
  }
  return { out };
}

// ---- reports by email through Cloudflare Email Service
const lines = (r, data = r.data) => { const d = JSON.parse(data); return [...FORMS[r.kind].fields.filter(f => d[f[0]]).map(f => [f[1], d[f[0]]]), ...(d.tasks || []).map(t => ["Assignment: " + t.text, t.done ? "Done" : "Not done. " + t.why])]; };
async function emailReport(env, r, change) {
  const to = (env.REPORT_TO || "").split(",").map(s => s.trim()).filter(Boolean);
  if (!env.EMAIL || !env.REPORT_FROM || !to.length) return false;
  const d = JSON.parse(r.data), about = r.kind === "incident" ? `${d.type}, ${d.when}` : `${d.date}, ${d.shift}`;
  const text = `${FORMS[r.kind].title}\nWritten by ${r.by_name}\n${change ? `Changed by ${change.by}. Reason: ${change.why}\n` : ""}\n` + lines(r).map(([k, v]) => `${k}:\n${v}`).join("\n\n") + "\n\nSent from the Work House staff pages.";
  try {
    await env.EMAIL.send({ to, from: { email: env.REPORT_FROM, name: "The Work House" }, subject: `${change ? "Changed: " : ""}${FORMS[r.kind].title}: ${about}`.replace(/\s+/g, " "), text });
  } catch (e) { console.log("report email failed", e.code, e.message); await alarm(env, "reportmail", "Emails", "A report was saved, but could not be emailed: " + e.message); return false; }
  await alarm(env, "reportmail", "Emails", "");
  await store(env, { op: "reportEmailed", id: r.id });
  return true;
}

export default {
  // see wrangler.jsonc. Every 15 minutes: are all pages still ours, also when nobody is logged in? Every 5 minutes: payments and doors
  async scheduled(event, env, ctx) { ctx.waitUntil(event.cron === "*/5 * * * *" ? watch(env) : checkAll(env, { now: true })); },
  async fetch(request, env, ctx) {
    const r = await app.fetch(request, env, ctx);
    if (request.method === "POST" && ["/staff/checkin", "/staff/residents", "/staff/bunks", "/staff/connect", "/staff/adjust"].includes(new URL(request.url).pathname)) ctx.waitUntil(doorSync(env).catch(e => alarm(env, "doors", "Doors", e.message)));
    if ((request.method === "POST" && new URL(request.url).pathname === "/staff/give") || ["/give/back", "/give/receipt"].includes(new URL(request.url).pathname)) ctx.waitUntil(thankGifts(env).catch(e => alarm(env, "gifts", "Donations", e.message)));
    return r;
  }
};
const app = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const allowedOrigins = [env.SITE, env.SITE_DEV].filter(Boolean).map(s => new URL(s).origin);
    const cors = {
      "Access-Control-Allow-Origin": allowedOrigins.includes(origin) ? origin : allowedOrigins[0] || "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
    const json = (data, status = 200) => Response.json(data, { status, headers: { ...cors, "Cache-Control": "no-store" } });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const limited = async (k, max, ms) => (await (await store(env, { op: "limit", k, max, ms })).json()).limited;

    try {
      if (url.pathname === "/" && request.method === "GET") return json({ ready: true, staff: !!env.STAFF_PASSWORD, texts: !!(env.TWILIO_SID && env.ALERT_TO) });

      if (url.pathname === "/jobs" && request.method === "GET") return json(await (await store(env, { op: "public" })).json());

      if (url.pathname === "/jobs" && request.method === "POST") {
        if (request.headers.get("Content-Type")?.includes("application/json") !== true) return json({ error: "send JSON" }, 415);
        if (origin && !allowedOrigins.includes(origin)) return json({ error: "not allowed" }, 403);
        const b = await request.json().catch(() => ({}));
        if (b.website) return json({ ok: true }); // a hidden field only robots fill in
        const { job, error } = jobFrom(b);
        if (error) return json({ error }, 400);
        if (await limited("post:" + ip, 5, 3600000)) return json({ error: "Too many posts. Please try again later or call us." }, 429);
        const r = await store(env, { op: "add", job });
        if (!r.ok) return json({ error: "The job board is full right now. Please call us." }, 429);
        ctx.waitUntil(alertStaff(env, job));
        return json({ ok: true });
      }

      if (url.pathname === "/login" && request.method === "POST") {
        if (!env.STAFF_PASSWORD) return json({ error: "Staff login is not set up yet." }, 503);
        if (await limited("login:" + ip, 8, 900000)) return json({ error: "Too many tries. Wait 15 minutes." }, 429);
        const { name, password } = (await request.json().catch(() => null)) || {};
        const login = personName(name).toLowerCase();
        if (typeof password !== "string") return json({ error: "Please type your password." }, 400);
        // wrong passwords are also counted per name, so guessing from many places at once is stopped too
        const who = login || "manager", count = { op: "limit", k: "wrong:" + who, max: 30, ms: 3600000 };
        if ((await (await store(env, { ...count, peek: true })).json()).limited) return json({ error: "Too many wrong passwords for this name. Wait an hour." }, 429);
        const wrong = async () => { await store(env, count); await note(env, who, "Wrong name or password"); return json({ error: "Wrong name or password." }, 401); };
        const given = password.slice(0, 200);
        await syncTeam(env); // someone who is no longer in Square cannot log in
        const p = await (await store(env, login ? { op: "personByName", login } : { op: "personById", id: "manager" })).json();
        const own = !!p && (await (await store(env, { op: "verify", id: p.id, password: given })).json()).ok;
        const key = !own && (!login || login === "manager" || p?.id === "manager") && await emergency(env, given);
        if (!own && !key) return wrong();
        const me = await (await store(env, { op: "personById", id: key ? "manager" : p.id })).json(), manager = me.id === "manager";
        if (me.off) return json({ error: "You are not active in Square any more, so this login is closed. Ask the manager." }, 403);
        await note(env, me.name, key ? "Logged in with the password from Cloudflare" : "Logged in");
        await store(env, { op: "personSeen", id: me.id });
        // pick: still the password the manager gave, so the login page asks for an own one first
        return json({ ...await ticket(env, me.id, me.salt), name: me.name, username: me.login, pick: !manager && !me.own, manager, pages: menuOf(manager, allowed(manager, me.pages)) });
      }

      if (url.pathname === "/visit" && request.method === "POST") {
        if (origin && !allowedOrigins.includes(origin)) return json({ error: "not allowed" }, 403);
        const b = JSON.parse(await request.text() || "{}");
        if (PUBLIC.includes(b.page) && !/bot|crawl|spider|preview|headless/i.test(request.headers.get("User-Agent") || "")) await store(env, { op: "visit", day: localDay(), page: b.page, first: !!b.first });
        return json({ ok: true });
      }

      if (url.pathname === "/setup" && request.method === "POST") {
        const b = (await request.json().catch(() => null)) || {};
        if (await limited("setup:" + ip, 20, 3600000)) return json({ error: "Too many tries. Please wait an hour." }, 429);
        const code = await hex(enc.encode(String(b.code || "")));
        const used = json({ error: "This link was already used or is too old. Ask the manager for a new one." }, 410);
        if (b.look) { const p = await (await store(env, { op: "invited", invite: code })).json(); return p ? json({ name: p.name }) : used; }
        const f = await freshPassword();
        const p = await (await store(env, { op: "setUp", invite: code, salt: f.salt, hash: f.hash })).json();
        if (!p) return used;
        await note(env, p.name, "Set up their login");
        // someone who picked another username must log in with that one
        return json({ name: p.login === p.name.toLowerCase() ? p.name : p.login, password: f.password });
      }

      if (url.pathname === "/brivo/callback" && ["GET", "POST"].includes(request.method)) {
        const said = await limited("brivo:" + ip, 20, 3600000) ? "Too many tries. Please wait an hour." : await brivoBack(env, url, url.origin + "/brivo/callback");
        const text = said || "Brivo is connected. You can close this tab and go back to Connections.";
        return new Response(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Brivo · The Work House</title><body style="font: 18px/1.5 system-ui, sans-serif; max-width: 520px; margin: 60px auto; padding: 0 20px"><h1 style="font-size: 26px">${said ? "Not connected" : "Connected"}</h1><p>${text}</p>`,
          { status: said ? 400 : 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
      }

      if (url.pathname === "/give/open" && request.method === "GET") {
        const sq = JSON.parse((await link(env, "square"))?.info || "{}"), t = await taxInfo(env); return json({ open: (sq.places || []).some(p => p.active), tax: t.ok ? { legal: t.legal, ein: t.ein } : null });
      }
      if (url.pathname === "/give/start" && request.method === "POST") {
        const b = (await request.json().catch(() => null)) || {}, firm = b.kind === "company", person = personName(b.name), company = clean(b.company, 80), email = emailOf(b.email), typed = String(b.amount ?? "").trim(), cents = /^\d{1,5}(\.\d{1,2})?$/.test(typed) ? Math.round(Number(typed) * 100) : 0;
        if (cents < 500 || cents > 2500000) return json({ error: "Please choose an amount from $5 to $25,000. For a larger gift, please call us.", say: "amount" }, 400);
        if (!person || (firm && !company)) return json({ error: "Please type the name for the receipt.", say: "name" }, 400);
        if (!email) return json({ error: "Please check the email address. The receipt is sent there.", say: "email" }, 400);
        if (await limited("start:" + ip, 10, 3600000) || await limited("start:all", 400, DAY)) return json({ error: "Too many tries. Please wait a little, or call us.", say: "wait" }, 429);
        const l = await link(env, "square"), k = l && await unlock(env, l.keys), place = JSON.parse(l?.info || "{}").places?.find(p => p.active), id = crypto.randomUUID(), closed = { error: "Giving by card does not work right now. Please try again later, or call us at (210) 836-7736.", say: "closed" };
        if (!k || !place) return json(closed, 503);
        await store(env, { op: "giftAdd", id, name: firm ? company : person, contact: firm ? person : "", email, cents, method: "online", device: place.id, by: "Website" });
        let r, no = ""; try {
          r = await square(env, k.token, "/v2/online-checkout/payment-links", { idempotency_key: id, quick_pay: { name: "Donation to The Work House of San Antonio", price_money: { amount: cents, currency: "USD" }, location_id: place.id }, checkout_options: { redirect_url: env.SITE + "donate.html?receipt=" + id, ask_for_shipping_address: false }, pre_populated_data: { buyer_email: email }, payment_note: "Donation on the website " + giftCode(id) });
          if (!r.ok || !r.data.payment_link?.url) no = squareSaid(r); } catch (e) { no = e.message; }
        await alarm(env, "online", "Donations", no && "Someone could not give on the website: " + no);
        if (no) { await store(env, { op: "paySettle", id, status: "cancelled", problem: "Square gave no payment page." }); return json(closed, 502); }
        await store(env, { op: "giftLink", id, order: r.data.payment_link.order_id, link: r.data.payment_link.id });
        return json({ id, url: r.data.payment_link.long_url || r.data.payment_link.url });
      }
      if (url.pathname === "/give/receipt" && request.method === "GET") {
        const id = url.searchParams.get("id") || ""; if (await limited("receipt:" + ip, 200, 3600000)) return json({ error: "Too many tries. Please wait a little.", say: "wait" }, 429);
        let p = /^[0-9a-f-]{36}$/.test(id) ? await (await store(env, { op: "payment", id })).json() : null; if (!p || p.plan !== "gift") return json({ error: "This receipt was not found.", say: "none" }, 404);
        if (p.status === "waiting" && p.method === "online") try { p = await runPayment(env, id) || p; } catch (e) {}
        return json(p.status === "paid" ? { status: "paid", receipt: await receiptOf(env, p), mailed: !!p.email && !!JSON.parse((await link(env, "brevo"))?.info || "{}").sender } : { status: p.status });
      }
      if (url.pathname === "/give/back" && request.method === "GET") {
        const q = n => url.searchParams.get("com.squareup.pos." + n) || ""; let d = {}; try { d = JSON.parse(url.searchParams.get("data") || "{}") || {}; } catch (e) {}
        const id = String(d.state || q("REQUEST_METADATA")), sale = clean(String(d.transaction_id || q("SERVER_TRANSACTION_ID")), 100), code = clean(String(d.error_code || q("ERROR_CODE")), 80).replace("com.squareup.pos.", "").toLowerCase();
        let head = "Not found", text = "This donation is not known here.", p = /^[0-9a-f-]{36}$/.test(id) && !await limited("give:" + ip, 60, 3600000) ? await (await store(env, { op: "payment", id })).json() : null;
        if (p && p.method === "reader") {
          if (sale && p.status === "waiting" && !p.checkout) await store(env, { op: "paySent", id, checkout: sale });
          try { p = await runPayment(env, id, /cancel/.test(code)); } catch (e) {}
          if (p.status === "waiting") p = await (await store(env, { op: "payment", id })).json();
          [head, text] = p.status === "paid" ? ["Thank you!", `${dollars(p.cents)} was received.`] : p.status === "cancelled" ? ["Not paid", "Nothing was charged for this donation."]
            : code ? ["Not paid yet", ({ not_logged_in: "Log in to the Square app first.", user_not_logged_in: "Log in to the Square app first.", unauthorized_client_id: "The application ID or web address is not set up right in Square. See Connections.", data_invalid: "The application ID or web address is not set up right in Square. See Connections.", user_id_mismatch: "The Square app is logged in to another location or business." })[code] || "The Square app said: " + code.replace(/_/g, " ")] : ["Almost done", "Square has not confirmed it yet. The donation page keeps looking by itself. Do not charge again."];
        }
        return new Response(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>The Work House</title><body style="margin:0;font:18px/1.5 Arial,sans-serif;background:#162e51;color:#fff;display:grid;place-items:center;min-height:100vh;text-align:center"><div style="padding:24px"><h1 style="font-size:40px;margin:0 0 8px">${html(head)}</h1><p>${html(text)}</p><p style="opacity:.8">You can close this tab and go back to the donation page.</p></div></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
      }
      if (url.pathname === "/donors/login" && request.method === "POST") {
        if (origin && !allowedOrigins.includes(origin)) return json({ error: "not allowed" }, 403);
        if (!env.STAFF_PASSWORD) return json({ error: "Logging in is not set up yet." }, 503);
        if (await limited("donor:" + ip, 10, 900000)) return json({ error: "Too many tries. Please wait 15 minutes." }, 429);
        const b = (await request.json().catch(() => null)) || {}, email = clean(b.user, 120).toLowerCase(), count = { op: "limit", k: "donorwrong:" + email, max: 20, ms: 3600000 };
        if ((await (await store(env, { ...count, peek: true })).json()).limited) return json({ error: "Too many wrong passcodes. Please wait an hour." }, 429);
        const d = email ? await (await store(env, { op: "donor", do: "find", email })).json() : null;
        if (!d || typeof b.passcode !== "string" || !same(d.hash, await scramble(d.salt, b.passcode.slice(0, 200)))) { await store(env, count); return json({ error: "That user name and passcode do not go together. Please check the email we sent you." }, 401); }
        await store(env, { op: "donor", do: "seen", id: d.id });
        return json(await donorTicket(env, d.id, d.salt, LONGEST));
      }
      if (url.pathname === "/donors/stats" && request.method === "GET") {
        const d = await donorIs(env, request);
        return d ? json(await donorStats(env, d)) : json({ error: "Please log in again." }, 401);
      }

      if (url.pathname === "/logout" && request.method === "POST") {
        const who = await whoIs(env, request);
        if (who) await store(env, { op: "sessionEnd", sid: who.sid });
        return json({ ok: true });
      }

      if (url.pathname.startsWith("/staff/")) {
        const who = await whoIs(env, request);
        if (!who) return json({ error: "Please log in again." }, 401);
        const no = () => json({ error: "This page is not part of your position." }, 403);
        // with the password the manager gave, nothing opens until the person has chosen an own one
        const pick = !who.manager && !who.own;
        if (url.pathname === "/staff/open") ctx.waitUntil(syncTeam(env));
        if (pick && url.pathname === "/staff/open") return json({ name: who.name, manager: false, pages: [], ok: false, why: "password" });
        if (pick && url.pathname !== "/staff/me") return json({ error: "Please log in again and choose your own password first." }, 403);
        if (url.pathname === "/staff/open" && request.method === "GET") {
          const page = PAGES.find(p => p.key === url.searchParams.get("page"));
          const answer = { name: who.name, manager: who.manager, pages: menuOf(who.manager, who.pages), ...(who.manager && { failures: (await (await store(env, { op: "failures", count: true })).json()).n }) };
          if (!page || !who.can(page.key)) return json({ ...answer, ok: false, why: "position" });
          const c = (await checkPages(env)).files.find(f => f.file === page.file.split("?")[0]);
          // the Admin page opens anyway, because that is where a page is checked and locked
          return json({ ...answer, ok: c.state === "ok" || page.key === "admin", why: "check", state: c.state, code: c.code });
        }
        if (url.pathname === "/staff/me" && request.method === "GET") return json({ name: who.name, username: who.login, phone: who.phone || "", email: who.email || "", manager: who.manager, own: who.own, square: !!who.square, tasks: who.tasks });
        if (url.pathname === "/staff/alerts") {
          if (who.manager) return json({ messages: [] });
          if (request.method === "POST") { const b = (await request.json().catch(() => null)) || {}; await store(env, { op: "msgSeen", id: clean(b.seen, 40), who: who.id, name: who.name }); }
          return json({ messages: await (await store(env, { op: "msgFor", who: who.id })).json() });
        }
        if (["/staff/today", "/staff/messages"].includes(url.pathname) || (url.pathname === "/staff/schedule" && request.method === "POST")) {
          if (!who.manager) return json({ error: "Only the manager can do this." }, 403);
          if (url.pathname === "/staff/today") return json(await overview(env));
          if (url.pathname === "/staff/messages" && request.method === "GET") {
            const [messages, d] = await Promise.all([{ op: "msgList" }, { op: "admin", since: "9" }].map(async o => (await store(env, o)).json()));
            return json({ messages, groups: d.groups.map(({ id, name }) => ({ id, name })) });
          }
          const b = (await request.json().catch(() => null)) || {}, id = clean(b.id, 40);
          if (url.pathname === "/staff/messages") {
            if (b.action === "drop") { await store(env, { op: "msgDrop", id }); await note(env, who.name, "Took a message off the screens"); return json({ ok: true }); }
            const text = clean(b.text, 500), grp = b.group ? (await (await store(env, { op: "admin", since: "9" })).json()).groups.find(g => g.id === b.group) : null;
            if (b.action !== "send" || !/^[0-9a-f-]{36}$/.test(id)) return json({ error: "unknown action" }, 400);
            if (!text) return json({ error: "Please type the message." }, 400);
            if (b.group && !grp) return json({ error: "That position is no longer on the list." }, 400);
            await store(env, { op: "msgSend", id, text, grp: grp?.id || null, grp_name: grp?.name || null, by: who.name });
            await note(env, who.name, `Sent a message to ${grp ? grp.name : "everyone"}: ${text.slice(0, 200)}`);
            return json({ ok: true });
          }
          try {
            if (b.action === "remove" && b.shift) { await changeShift(env, { action: "remove", shift: clean(b.shift, 100) }); await note(env, who.name, "Took a shift off the schedule"); return json({ ok: true }); }
            const f = await shiftForm(env), time = /^([01]\d|2[0-3]):[0-5]\d$/;
            if (!f) return json({ error: "Connect Square first, on the Connections page." }, 400);
            if (f.problem) return json({ error: f.problem }, 502);
            const p = f.people.find(p => p.id === b.who), place = f.places.find(x => x.id === b.place) || (f.places.length === 1 ? f.places[0] : null);
            if (b.action !== "add" || !/^[0-9a-f-]{36}$/.test(id)) return json({ error: "unknown action" }, 400);
            if (b.who && !p) return json({ error: "That employee is not active in Square." }, 400);
            if (!f.jobs.some(j => j.id === b.job)) return json({ error: "Please choose a job." }, 400);
            if (!place) return json({ error: "Please choose a location." }, 400);
            if (!/^\d{4}-\d\d-\d\d$/.test(b.day) || b.day < localDay() || b.day > localDay(1 - WEEKS)) return json({ error: "Please choose a day in the next 4 weeks." }, 400);
            if (!time.test(b.start) || !time.test(b.end) || b.start === b.end) return json({ error: "Please check the start and end time." }, 400);
            await changeShift(env, { action: "add", id, who: p?.id || "", job: b.job, place, day: b.day, start: b.start, end: b.end, notes: clean(b.notes, 300) });
            await note(env, who.name, `Put ${p ? p.name : "an open shift"} on the schedule: ${b.day}, ${b.start} to ${b.end}`);
            return json({ ok: true });
          } catch (e) { return json({ error: e.message }, 502); }
        }
        if (url.pathname === "/staff/schedule" && request.method === "GET") { const d = await schedule(env); return json({ ...d, today: localDay(), last: localDay(1 - WEEKS), form: who.manager ? await shiftForm(env) : null, shifts: d.shifts.map(({ square, ...s }) => ({ ...s, me: !!square && square === who.square })) }); }
        if (url.pathname === "/staff/me" && request.method === "POST") {
          const b = (await request.json().catch(() => null)) || {};
          if (b.action === "contact") {
            if (who.square) return json({ error: "Your name, phone and email come from Square. Change them there." }, 400);
            const phone = phoneOf(b.phone), email = emailOf(b.email);
            // reports carry the name, so employees cannot change theirs; the manager can set the real name
            const name = who.manager ? personName(b.name) : who.name;
            if (!name) return json({ error: "Please type your name." }, 400);
            if (phone === null) return json({ error: "Please check the phone number. It needs 10 digits." }, 400);
            if (email === null) return json({ error: "Please check the email address." }, 400);
            await store(env, { op: "contact", id: who.id, name, phone, email });
            await note(env, name, "Changed their own details");
            return json({ ok: true, name });
          }
          if (b.action === "login") {
            // employees are already logged in, so they are not asked for their old password; the manager is, because
            // that account can open and change everything
            if (who.manager) {
              const count = { op: "limit", k: "wrong:" + who.login, max: 30, ms: 3600000 }, current = String(b.current ?? "").slice(0, 200);
              if ((await (await store(env, { ...count, peek: true })).json()).limited) return json({ error: "Too many wrong passwords. Wait an hour." }, 429);
              if (!(await (await store(env, { op: "verify", id: who.id, password: current })).json()).ok && !await emergency(env, current)) {
                await store(env, count); await note(env, who.name, "Wrong password on the Settings page");
                return json({ error: "Your current password is not right." }, 400);
              }
            }
            const login = personName(b.username).toLowerCase(), password = typeof b.password === "string" ? b.password : "";
            if (!/^[\p{L}\p{N}][\p{L}\p{N} ._@'-]{2,59}$/u.test(login)) return json({ error: "The username needs at least 3 letters or numbers." }, 400);
            if (login === "manager" && !who.manager) return json({ error: "That username is taken. Please choose another one." }, 409);
            if (pick && !password) return json({ error: "Please choose a new password." }, 400);
            if (password && (await (await store(env, { op: "verify", id: who.id, password })).json()).ok) return json({ error: "Please choose a password that is different from the one you have now." }, 400);
            const bad = password && weak(password, [login, who.name], who.manager);
            if (bad) return json({ error: bad }, 400);
            if (password && password !== password.trim()) return json({ error: "The password cannot start or end with a space." }, 400);
            if (!password && login === who.login) return json({ error: "Nothing was changed." }, 400);
            const r = await store(env, { op: "account", id: who.id, login, password });
            if (!r.ok) return json(await r.json(), r.status);
            await note(env, who.name, "Changed their own " + [login !== who.login && "username", password && "password"].filter(Boolean).join(" and "));
            const me = await (await store(env, { op: "personById", id: who.id })).json();
            return json({ ok: true, username: login, ...(password && await ticket(env, who.id, me.salt)) });
          }
          return json({ error: "unknown action" }, 400);
        }
        if (url.pathname.startsWith("/staff/jobs") && !who.can("jobs")) return no();
        if (url.pathname === "/staff/jobs" && request.method === "GET") return json(await (await store(env, { op: "all", removed: who.manager })).json());

        if (url.pathname === "/staff/reports" && request.method === "GET") {
          if (!who.can("reports")) return no();
          const g = k => url.searchParams.get(k) || "", kind = Object.hasOwn(FORMS, g("kind")) ? g("kind") : "";
          const all = await (await store(env, { op: "reports", kind, q: clean(g("q"), 80), from: Number(g("from")) || 0, to: Number(g("to")) || Date.now() + DAY })).json();
          return json(all.map(r => ({ id: r.id, kind: r.kind, title: FORMS[r.kind].title, by: r.by_name, created: r.created, emailed: !!r.emailed, lines: lines(r),
            edits: r.edits.map(e => ({ by: e.by_name, why: e.why, created: e.created })),
            // only the manager gets what is needed to change it, and the original
            ...(who.manager && { fields: FORMS[r.kind].fields.map(([f, label, max, required]) => ({ f, label, max, required: !!required, value: JSON.parse(r.data)[f] || "" })), original: r.edits.length ? lines(r, r.original) : null })
          })));
        }
        if (url.pathname === "/staff/reports" && request.method === "POST") {
          const b = (await request.json().catch(() => null)) || {};
          const form = Object.hasOwn(FORMS, b.kind) ? FORMS[b.kind] : null;
          if (!form || !/^[0-9a-f-]{36}$/.test(b.id || "")) return json({ error: "unknown report" }, 400);
          if (!who.can(b.kind)) return no();
          const { data, missing } = fillIn(form, b.data);
          if (missing) return json({ error: `Please fill in “${missing}”.` }, 400);
          if (b.kind === "daily" && who.tasks.length) {
            const { out, error } = answers(who.tasks, b.tasks);
            if (error) return json({ error }, 400);
            data.tasks = out;
          }
          if (await limited("report:" + who.id, 40, 3600000)) return json({ error: "Too many reports in one hour. Please wait a little." }, 429);
          const r = await (await store(env, { op: "reportAdd", id: b.id, kind: b.kind, byId: who.id, byName: who.name, data: JSON.stringify(data) })).json();
          if (r.by_id !== who.id) return json({ error: "Please try again." }, 409);
          return json({ ok: true, emailed: !!r.emailed || await emailReport(env, r) });
        }
        const rep = url.pathname.match(/^\/staff\/reports\/([0-9a-f-]{36})$/);
        if (rep && request.method === "POST") {
          const r = await (await store(env, { op: "report", id: rep[1] })).json();
          if (!who.can("reports")) return no();
          if (!r) return json({ error: "not found" }, 404);
          const b = (await request.json().catch(() => null)) || {};
          if (b.action === "change") {
            if (!who.manager) return json({ error: "Only the manager can change a report." }, 403);
            const { data, missing } = fillIn(FORMS[r.kind], b.data), why = clean(b.why, 300);
            if (missing) return json({ error: `Please fill in “${missing}”.` }, 400);
            if (!why) return json({ error: "Please write why you are changing it." }, 400);
            const had = JSON.parse(r.data).tasks; if (had) data.tasks = had; // the answers to the assignments stay as they were
            if (JSON.stringify(data) === r.data) return json({ error: "Nothing was changed." }, 400);
            const s = await store(env, { op: "reportChange", id: r.id, by: who.name, why, data: JSON.stringify(data), seen: b.seen });
            if (!s.ok) return json(await s.json(), s.status);
            await note(env, who.name, `Changed a report by ${r.by_name} (${FORMS[r.kind].title}). Reason: ${why}`);
            return json({ ok: true, emailed: await emailReport(env, { ...r, data: JSON.stringify(data) }, { by: who.name, why }) });
          }
          if (b.action !== "email") return json({ error: "unknown action" }, 400);
          if (await limited("report:" + who.id, 40, 3600000)) return json({ error: "Too many tries. Please wait a little." }, 429);
          return json({ emailed: !!r.emailed || await emailReport(env, r) });
        }

        if (url.pathname === "/staff/connect") {
          if (!who.manager) return json({ error: "Only the manager can do this." }, 403);
          const all = async () => json({ ...await linksFor(env), callback: url.origin + "/brivo/callback" });
          if (request.method === "GET") return all();
          if (request.method !== "POST") return json({ error: "not found" }, 404);
          const b = (await request.json().catch(() => null)) || {}, word = v => typeof v === "string" && /^[\x21-\x7e]{8,1000}$/.test(v.trim()) ? v.trim() : "";
          if (await limited("connect:" + who.id, 60, 3600000)) return json({ error: "Too many tries. Please wait a little." }, 429);
          if (b.action === "squareSave") {
            const token = word(b.token);
            if (!token) return json({ error: "Please paste the Square access token." }, 400);
            let info; try { info = await readSquare(env, token); } catch (e) { return json({ error: e.message }, 400); }
            // a new token for the same business keeps the terminals that were signed in
            const old = await link(env, "square"), was = old && await unlock(env, old.keys), places = JSON.parse(old?.info || "{}").places || [];
            const terminals = was && places.some(p => info.places.some(x => x.id === p.id)) ? was.terminals || [] : [];
            const app = was?.app || "";
            await store(env, { op: "linkSave", id: "square", keys: await lockUp(env, { token, terminals, app }), info: JSON.stringify({ ...info, terminals, app }) });
            for (const x of ["shifts", "today", "flow"]) await store(env, { op: "linkRemove", id: x });
            await note(env, who.name, "Connected Square");
            await syncTeam(env, true);
            return all();
          }
          if (b.action === "brevoSave") {
            const key = word(b.key);
            if (!key) return json({ error: "Please paste the Brevo API key." }, 400);
            let info; try { info = await readBrevo(env, key); } catch (e) { return json({ error: e.message }, 400); }
            info.quiet = !!JSON.parse((await link(env, "brevo"))?.info || "{}").quiet;
            const sender = info.senders.length === 1 ? info.senders[0].email : "";
            await store(env, { op: "linkSave", id: "brevo", keys: await lockUp(env, { key, sender }), info: JSON.stringify({ ...info, sender }) });
            await note(env, who.name, "Connected Brevo");
            return all();
          }
          if (b.action === "brevoRemind") {
            const l = await link(env, "brevo"); if (!l) return json({ error: "Connect Brevo first." }, 400);
            await store(env, { op: "linkInfo", id: "brevo", info: JSON.stringify({ ...JSON.parse(l.info || "{}"), quiet: !b.on }) }); await note(env, who.name, (b.on ? "Turned on" : "Turned off") + " the reminders to residents"); return all();
          }
          if (b.action === "brevoSender") {
            const l = await link(env, "brevo"), k = l && await unlock(env, l.keys), info = JSON.parse(l?.info || "{}");
            if (!k) return json({ error: l ? AGAIN : "Connect Brevo first." }, 400);
            if (!(info.senders || []).some(s => s.email === b.sender)) return json({ error: "Please choose one of the addresses." }, 400);
            await store(env, { op: "linkSave", id: "brevo", keys: await lockUp(env, { ...k, sender: b.sender }), info: JSON.stringify({ ...info, sender: b.sender }), problem: l.problem });
            await note(env, who.name, "Emails to guests now come from " + b.sender);
            return all();
          }
          if (b.action === "squareApp") { // the application ID, needed to open the Square app for the small reader
            const l = await link(env, "square"), k = l && await unlock(env, l.keys), app = clean(b.app, 80); if (!k) return json({ error: l ? AGAIN : "Connect Square first." }, 400);
            if (app && !/^sq0idp-[\w-]{10,60}$/.test(app)) return json({ error: "Please copy the Production Application ID. It starts with sq0idp-" }, 400);
            await store(env, { op: "linkSave", id: "square", keys: await lockUp(env, { ...k, app }), info: JSON.stringify({ ...JSON.parse(l.info || "{}"), app }), problem: l.problem }); await note(env, who.name, app ? "Set up the Square Reader for donations" : "Turned off the Square Reader for donations"); return all();
          }
          if (["squarePair", "squarePaired", "terminalRemove"].includes(b.action)) { // signing in a Square Terminal with a code we ask for
            const l = await link(env, "square"), k = l && await unlock(env, l.keys);
            if (!k) return json({ error: l ? AGAIN : "Connect Square first." }, 400);
            const keep = async terminals => store(env, { op: "linkSave", id: "square", keys: await lockUp(env, { ...k, terminals }), info: JSON.stringify({ ...JSON.parse(l.info), terminals }) });
            if (b.action === "terminalRemove") { await keep((k.terminals || []).filter(t => t.id !== b.id)); return all(); }
            let r;
            try {
              r = b.action === "squarePair" ? await square(env, k.token, "/v2/devices/codes", { idempotency_key: crypto.randomUUID(), device_code: { name: personName(b.name) || "Front desk", product_type: "TERMINAL_API", location_id: clean(b.place, 60) } })
                : await square(env, k.token, "/v2/devices/codes/" + encodeURIComponent(clean(b.id, 60)));
            } catch (e) { return json({ error: e.message }, 502); }
            const c = r.data.device_code;
            if (!r.ok || !c) return json({ error: squareSaid(r) }, 400);
            if (b.action === "squarePair") return json({ id: c.id, code: c.code });
            if (c.status !== "PAIRED" || !c.device_id) return json({ error: c.status === "EXPIRED" ? "This code is too old. Ask for a new one." : "The terminal has not signed in with this code yet." }, 409);
            await keep([...(k.terminals || []).filter(t => t.id !== c.device_id), { id: c.device_id, name: clean(c.name, 60) }]);
            await note(env, who.name, "Added a Square Terminal");
            return all();
          }
          if (b.action === "brivoDoors") {
            const l = await link(env, "brivo"), group = clean(b.group, 20), close = clean(b.close, 5); if (!l) return json({ error: "Connect Brivo first." }, 400);
            const info = JSON.parse(l.info || "{}");
            if (group && !(info.groups ? info.groups.some(g => g.id === group) : /^\d+$/.test(group))) return json({ error: "Please choose the group for residents." }, 400);
            if (close && !/^([01]\d|2[0-3]):[0-5]\d$/.test(close)) return json({ error: "Please check the time." }, 400);
            await store(env, { op: "linkInfo", id: "brivo", info: JSON.stringify({ ...info, group, close }) }); await note(env, who.name, group ? "Set up the doors for residents" : "Turned off giving door access"); return all();
          }
          if (b.action === "brivoStart") {
            const k = { key: word(b.key), client: word(b.client), secret: word(b.secret) };
            if (!k.key || !k.client || !k.secret) return json({ error: "Please paste all three Brivo keys." }, 400);
            k.state = b64(crypto.getRandomValues(new Uint8Array(24)));
            await store(env, { op: "linkSave", id: "brivo-start", keys: await lockUp(env, k) });
            return json({ url: brivoAuth(env) + "/oauth/authorize?" + new URLSearchParams({ response_type: "code", client_id: k.client, redirect_uri: url.origin + "/brivo/callback", state: k.state }) });
          }
          const m = /^(square|brivo|brevo)(Check|Remove)$/.exec(b.action || "");
          if (!m) return json({ error: "unknown action" }, 400);
          if (m[2] === "Check") await checkLink(env, m[1]);
          else { for (const x of m[1] === "square" ? ["square", "team", "shifts", "today", "flow"] : [m[1]]) await store(env, { op: "linkRemove", id: x }); await note(env, who.name, "Disconnected " + { square: "Square", brivo: "Brivo", brevo: "Brevo" }[m[1]]); }
          return all();
        }
        if (url.pathname === "/staff/checkin") {
          if (!who.can("checkin")) return no();
          const uuid = v => /^[0-9a-f-]{36}$/.test(v || "") ? v : "";
          const one = async id => { // the ID number stays here, except its last 4
            const g = await (await store(env, { op: "deskOne", guest: id })).json();
            if (!g) return g; const set = await doorSet(env), { brivo, door, door_sent, door_group, door_again, door_tried, door_problem, door_invited, remind_soon, remind_last, remind_tried, ...x } = g, w = set && doorWant({ ...g, has: !!g.bunk, since: g.bunk?.since, staff: g.bunk?.staff }, set);
            return { ...x, paid_end: doorEnd(g, set), access: { set: !!set, asked: door, on: !!w?.on, busy: !!set && !!door && (w.on || !!brivo) && !door_problem && JSON.stringify(w) !== door_sent, problem: door_problem, mailed: door_invited }, id_number: "…" + g.id_number.slice(-4), payments: g.payments.map(({ device, checkout, ...p }) => p) };
          };
          if (request.method === "GET") {
            const id = url.searchParams.get("guest");
            if (id) { const g = await one(uuid(id)); return g ? json(g) : json({ error: "That person is no longer on the list." }, 404); }
            const d = await (await store(env, { op: "deskAll", q: clean(url.searchParams.get("q"), 60) })).json(), sq = await link(env, "square");
            return json({ ...d, prices: PRICES, idTypes: ID_TYPES, today: localDay(), terminals: JSON.parse(sq?.info || "{}").terminals || [], places: (JSON.parse(sq?.info || "{}").places || []).filter(p => p.active).map(({ id, name }) => ({ id, name })) });
          }
          if (request.method !== "POST") return json({ error: "not found" }, 404);
          const b = (await request.json().catch(() => null)) || {}, guest = uuid(b.guest), ask = { op: "desk", action: b.action, guest, bunk: uuid(b.bunk), by: who.name };
          if (b.action === "known") return json({ known: await (await store(env, { op: "known", number: clean(b.id_number, 40), name: personName(b.name), email: emailOf(b.email) || "" })).json() });
          if (b.action === "doorRetry") { await store(env, { op: "doorSave", id: guest, set: { door_tried: null } }); await doorSync(env, guest); const g = await one(guest); return g ? json(g) : json({ error: "That person is no longer on the list." }, 404); }
          ask.doors = !!await doorSet(env);
          if (b.action === "ban") { ask.why = clean(b.why, 200).replace(/([^.!?])$/, "$1."); if (ask.why.length < 4) return json({ error: "Please type the reason." }, 400); }
          if (["payCheck", "payCancel"].includes(b.action)) {
            let p; try { p = await runPayment(env, uuid(b.pay), b.action === "payCancel"); } catch (e) { return json({ error: e.message }, 502); }
            return p ? json(await one(p.guest)) : json({ error: "That payment is not there." }, 404);
          }
          if (!guest || !["checkIn", "save", "pay", "move", "leave", "showId", "forget", "doorGive", "doorStop", "doorMail", "ban", "unban"].includes(b.action)) return json({ error: "unknown action" }, 400);
          if (["showId", "forget", "unban"].includes(b.action) && !who.manager) return json({ error: "Only the manager can do this." }, 403);
          if (b.action === "showId") {
            const g = await (await store(env, { op: "deskOne", guest })).json();
            if (!g) return json({ error: "That person is no longer on the list." }, 404);
            await note(env, who.name, "Looked at the ID number of " + g.name);
            return json({ id_number: g.id_number });
          }
          if (["checkIn", "save"].includes(b.action)) {
            const t = b.details || {}, d = { name: personName(t.name), phone: phoneOf(t.phone), email: emailOf(t.email), id_type: ID_TYPES.includes(t.id_type) ? t.id_type : "", id_number: clean(t.id_number, 40).toUpperCase(), em_name: personName(t.em_name), em_phone: phoneOf(t.em_phone), notes: clean(t.notes, 1000) };
            if (!d.name) return json({ error: "Please type the full name." }, 400);
            if (d.phone === null) return json({ error: "Please check the phone number. It needs 10 digits." }, 400);
            if (d.email === null) return json({ error: "Please check the email address." }, 400);
            if (!d.email && b.action === "checkIn") return json({ error: "Please type the email address. The door pass is sent there." }, 400);
            if (!d.id_type) return json({ error: "Please choose the kind of ID." }, 400);
            if (d.id_number && !/^[A-Z0-9][A-Z0-9 .\/-]{2,39}$/.test(d.id_number)) return json({ error: "Please check the ID number." }, 400);
            if (d.em_phone === null) return json({ error: "Please check the phone number of the emergency contact. It needs 10 digits." }, 400);
            ask.details = d;
            if (b.action === "save" && who.manager && typeof b.paid_until === "string") {
              if (b.paid_until && !dayOf(b.paid_until)) return json({ error: "Please check the paid day." }, 400);
              ask.paid_until = b.paid_until;
            }
          }
          if (["checkIn", "pay"].includes(b.action)) {
            const t = b.pay || {}, plan = t.plan === "other" || (t.plan === "fines" && b.action === "pay") || Object.hasOwn(PRICES, t.plan || "") ? t.plan : "", typed = String(t.amount ?? "").trim();
            if (!plan) return json({ error: "Please choose what to charge for." }, 400);
            if (!uuid(t.id) || !["terminal", "square", "cash"].includes(t.method)) return json({ error: "Please choose how the person pays." }, 400);
            const cents = plan === "other" ? (/^\d{1,5}(\.\d{1,2})?$/.test(typed) ? Math.round(Number(typed) * 100) : 0) : plan === "fines" ? 0 : PRICES[plan].cents, fines = Number.isInteger(t.fines) && t.fines > 0 ? t.fines : 0;
            if (plan !== "fines" && cents < 100) return json({ error: "Please type the amount in dollars, at least 1." }, 400);
            if (plan === "other" && !(dayOf(t.until) >= localDay())) return json({ error: "Please choose the day this pays until." }, 400);
            if (t.method === "terminal" && !(JSON.parse((await link(env, "square"))?.info || "{}").terminals || []).some(x => x.id === t.device)) return json({ error: "Please choose a Square Terminal." }, 400);
            if (t.method === "cash" && !(JSON.parse((await link(env, "square"))?.info || "{}").places || []).some(x => x.active && x.id === t.device)) return json({ error: "Cash is recorded in Square, and Square is not connected. The manager can connect it on the Connections page." }, 400);
            ask.pay = { id: t.id, team: who.square || null, plan, cents, fines, method: t.method, until: plan === "other" ? t.until : null, device: t.method === "square" ? null : t.device, receipt: t.method === "square" ? clean(t.receipt, 60) || null : null };
          }
          const r = await store(env, ask), { what, ...d } = await r.json();
          if (!r.ok) return json(d, r.status);
          if (what) await note(env, who.name, what);
          if (b.action === "forget") return json(d);
          let problem = "";
          if (ask.pay && ask.pay.method !== "square") try { await runPayment(env, ask.pay.id); } catch (e) { problem = e.message; }
          const g = await one(guest);
          if (ask.pay?.method === "square" && !d.again) await note(env, who.name, `Wrote down ${dollars(ask.pay.cents + ask.pay.fines)} from ${g.name}, taken in the Square app`);
          return json({ ...g, problem });
        }
        if (url.pathname === "/staff/donors") {
          if (!who.manager) return json({ error: "Only the manager can do this." }, 403);
          if (request.method === "GET") return json({ ...await (await store(env, { op: "donor", do: "desk" })).json(), kinds: LEDGER, tax: await taxInfo(env), today: localDay(), square: !!await link(env, "square"), brevo: !!await link(env, "brevo"), preview: await donorTicket(env, "preview", "preview", 3600000), previewOwner: await donorTicket(env, "preview-owner", "preview", 3600000) });
          if (request.method !== "POST") return json({ error: "not found" }, 404);
          return donorDesk(env, (await request.json().catch(() => null)) || {}, who, json);
        }
        if (url.pathname === "/staff/notifications") {
          if (!who.manager) return json({ error: "Only the manager can do this." }, 403);
          const b = request.method === "POST" ? (await request.json().catch(() => null)) || {} : {};
          return json(await (await store(env, { op: "failures", seen: b.action === "seen", done: b.action === "done" ? clean(b.key, 200) : "" })).json());
        }
        if (url.pathname === "/staff/give") {
          if (!who.can("give")) return no();
          const sq = JSON.parse((await link(env, "square"))?.info || "{}"), places = (sq.places || []).filter(p => p.active), back = url.origin + "/give/back";
          const list = async problem => { const d = await (await store(env, { op: "gifts", from: moment(localDay().slice(0, 8) + "01", "00:00") })).json(); return { ...d, list: d.list.map(({ device, ...g }) => ({ ...g, ...(g.status === "waiting" && g.method === "reader" && sq.app && { open: readerLinks({ ...g, device }, sq.app, back) }) })), terminals: sq.terminals || [], places: places.map(({ id, name }) => ({ id, name })), reader: !!sq.app, problem: problem || "" }; };
          if (request.method === "GET") return json(await list());
          const b = (await request.json().catch(() => null)) || {}, id = /^[0-9a-f-]{36}$/.test(b.id || "") ? b.id : "", typed = String(b.amount ?? "").trim(), cents = /^\d{1,5}(\.\d{1,2})?$/.test(typed) ? Math.round(Number(typed) * 100) : 0; if (!id) return json({ error: "unknown action" }, 400);
          if (b.action === "add") {
            const email = emailOf(b.email); if (cents < 100) return json({ error: "Please type the amount in dollars, at least 1." }, 400);
            if (email === null) return json({ error: "Please check the email address." }, 400);
            if (!["terminal", "reader", "cash"].includes(b.method)) return json({ error: "Please choose how the person gives." }, 400);
            if (b.method === "reader" && !sq.app) return json({ error: "The Square Reader is not set up yet. The manager can do that on the Connections page." }, 400);
            if (!(b.method === "terminal" ? sq.terminals || [] : places).some(x => x.id === b.device)) return json({ error: "Please choose how the person gives." }, 400);
            await store(env, { op: "giftAdd", id, name: personName(b.name) || "A friend of the house", email, cents, method: b.method, device: b.device, team: who.square, by: who.name }); if (b.method === "reader") return json(await list());
          } else if (b.action === "receipt") {
            const p = await (await store(env, { op: "payment", id })).json(), email = emailOf(b.email); if (!p || p.plan !== "gift" || p.status !== "paid") return json({ error: "That donation is not there." }, 404);
            if (!email) return json({ error: "Please check the email address." }, 400);
            p.name = personName(b.name) || p.name; p.email = email; await store(env, { op: "giftTo", id, email, name: p.name });
            const no = await sendReceipt(env, p); if (!no) await note(env, who.name, `Emailed the receipt for ${dollars(p.cents)} to ${p.name}`); return json(await list(no));
          } else if (!["check", "cancel"].includes(b.action)) return json({ error: "unknown action" }, 400);
          const p = await (await store(env, { op: "payment", id })).json(); if (!p || p.plan !== "gift") return json({ error: "That donation is not there." }, 404);
          let problem = ""; try { await runPayment(env, id, b.action === "cancel"); } catch (e) { problem = e.message; } return json(await list(problem));
        }
        if (url.pathname === "/staff/adjust") {
          if (!who.can("adjust")) return no();
          const list = async () => ({ ...await (await store(env, { op: "adjusts" })).json(), today: localDay() }); if (request.method === "GET") return json(await list());
          const b = (await request.json().catch(() => null)) || {}, id = v => /^[0-9a-f-]{36}$/.test(v || "") ? v : "", n = Number(b.n), why = clean(b.why, 200);
          if (!id(b.id) || !id(b.bunk) || !["time", "excuse", "staffOn", "staffOff", "staffGive"].includes(b.action)) return json({ error: "unknown action" }, 400);
          if (why.length < 3) return json({ error: "Please type the reason." }, 400);
          if (b.action === "time" && (!["day", "month"].includes(b.unit) || !Number.isInteger(n) || !n || Math.abs(n) > (b.unit === "day" ? 366 : 12))) return json({ error: "Please type how many: up to 366 days or 12 months." }, 400);
          const name = personName(b.name); if (b.action === "staffGive" && !name) return json({ error: "Please type the name of the employee." }, 400);
          const r = await store(env, { op: "adjust", action: b.action, id: b.id, bunk: b.bunk, since: b.since, was: String(b.was || ""), n, unit: b.unit, name, why, by: who.name }), d = await r.json(); if (!r.ok) return json(d, r.status);
          if (d.what) await note(env, who.name, d.what); return json(await list());
        }
        if (url.pathname === "/staff/stays" && request.method === "GET") {
          if (!who.can("stays")) return no();
          const g = k => url.searchParams.get(k) || "", from = dayOf(g("from")), to = dayOf(g("to")), next = d => new Date(Date.parse(d) + DAY).toISOString().slice(0, 10);
          if ([from, to].some(d => d && isNaN(Date.parse(d)))) return json({ error: "Please check the days." }, 400);
          return json(await (await store(env, { op: "stays", q: clean(g("q"), 60), show: g("show"), all: !!g("all"), skip: Math.max(0, parseInt(g("skip")) || 0), from: from ? moment(from, "00:00") : 0, to: to ? moment(next(to), "00:00") : 9e15 })).json());
        }
        if (url.pathname.startsWith("/staff/accounting")) {
          if (!who.can("accounting")) return no();
          const part = url.pathname.slice(17), q = k => url.searchParams.get(k) || "";
          if (part === "/file" && ["GET", "POST"].includes(request.method)) return bookFile(env, request, url, who, json, cors);
          if (part === "/hours" && request.method === "GET") {
            if (!dayOf(q("from")) || !dayOf(q("to")) || q("from") > q("to") || Date.parse(q("to")) - Date.parse(q("from")) > 62 * DAY) return json({ error: "Please check the days of this pay period." }, 400);
            try { return json({ people: await squareHours(env, q("from"), q("to")) }); } catch (e) { return json({ error: e.message }, 502); }
          }
          if (part) return json({ error: "not found" }, 404);
          if (request.method === "GET") return json(await bookStats(env, /^20\d\d$/.test(q("year")) ? q("year") : localDay().slice(0, 4), !!q("fresh")));
          if (request.method === "POST") return bookDesk(env, (await request.json().catch(() => null)) || {}, who, json);
        }
        if (url.pathname === "/staff/cameras") {
          if (!who.manager) return json({ error: "Only the manager can do this." }, 403);
          if (request.method === "GET") return json(await (await store(env, { op: "cameras" })).json());
          if (request.method !== "POST") return json({ error: "not found" }, 404);
          const b = (await request.json().catch(() => null)) || {}, id = /^[0-9a-f-]{36}$/.test(b.id || "") ? b.id : "", name = personName(b.name);
          if (b.action === "remove" && id) { await store(env, { op: "cameraRemove", id }); await note(env, who.name, "Removed a camera"); return json({ ok: true }); }
          if (b.action !== "save") return json({ error: "unknown action" }, 400);
          if (!name) return json({ error: "Please type a name for the camera." }, 400);
          let u; try { const t = clean(b.url, 300); u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : "http://" + t); } catch (e) { return json({ error: "Please check the address." }, 400); }
          if (!/^https?:$/.test(u.protocol)) return json({ error: "The address must start with http:// or https://. An rtsp:// address does not open in a browser." }, 400);
          if (u.username || u.password) return json({ error: "Leave the password out of the address. The camera asks for it when you open it." }, 400);
          const r = await store(env, { op: "cameraSave", id: id || crypto.randomUUID(), name, place: personName(b.place), url: u.href });
          if (r.ok) await note(env, who.name, (id ? "Changed" : "Added") + " the camera " + name);
          return json(await r.json(), r.status);
        }
        if (url.pathname === "/staff/residents") {
          if (!who.can("residents")) return no();
          if (request.method === "GET") return json(await (await store(env, { op: "residents" })).json());
          if (request.method !== "POST") return json({ error: "not found" }, 404);
          const b = (await request.json().catch(() => null)) || {};
          if (b.action === "fine") {
            if (![b.key, b.fine].every(x => /^[0-9a-f-]{36}$/.test(x || "")) || typeof b.id !== "string" || typeof b.since !== "number") return json({ error: "unknown action" }, 400);
            const r = await store(env, { op: "fine", action: "give", id: b.key, bunk: b.id, since: b.since, type: b.fine, cents: b.cents, by: who.name }), { what, ...d } = await r.json();
            if (what) await note(env, who.name, what);
            return json(d, r.status);
          }
          if (b.action !== "left" || typeof b.id !== "string" || typeof b.since !== "number") return json({ error: "unknown action" }, 400);
          const r = await store(env, { op: "bunk", action: "free", id: b.id, since: b.since, by: who.name }), d = await r.json();
          if (r.ok) await note(env, who.name, d.what);
          return json(r.ok ? { ok: true } : d, r.status);
        }
        if (url.pathname === "/staff/bunks") {
          if (!who.can("bunks")) return no();
          if (request.method === "GET") return json(await (await store(env, { op: "bunks", past: who.manager })).json());
          if (request.method !== "POST") return json({ error: "not found" }, 404);
          const b = (await request.json().catch(() => null)) || {};
          if (b.action === "update") {
            const x = (await (await store(env, { op: "bunks" })).json()).bunks.find(x => x.id === b.id);
            if (!x || x.state !== "taken") return json({ error: "Nobody has that bunk now." }, 404);
            if (!x.email) return json({ error: `There is no email address for ${x.name}. It can be added on the Check-in page.` }, 400);
            const l = await link(env, "brevo"), k = l && await unlock(env, l.keys), from = k && JSON.parse(l.info || "{}").senders?.find(s => s.email === k.sender);
            if (!from) return json({ error: !l ? "Brevo is not connected yet. The manager can connect it on the Connections page." : !k ? AGAIN : "The manager must first choose the sending address on the Connections page." }, 400);
            if (await limited("update:" + x.guest, 3, 3600000)) return json({ error: `${x.name} already got 3 updates in the last hour.` }, 429);
            let r; try { r = await brevo(env, k.key, "/v3/smtp/email", { sender: { name: from.name || "The Work House", email: from.email }, to: [{ email: x.email, name: x.name }], ...updateMail(x) }); }
            catch (e) { return json({ error: "Brevo did not answer, so we do not know if the email went out. Ask the person before you send it again." }, 502); }
            if (!r.ok) return json({ error: brevoNo(r) }, 502);
            await store(env, { op: "mailed", guest: x.guest, by: who.name });
            await note(env, who.name, "Emailed an update to " + x.name);
            return json({ ok: true });
          }
          if (!who.manager) return json({ error: "Only the manager can change bunks." }, 403);
          if (["fineAdd", "fineRemove", "fineDrop"].includes(b.action)) {
            const name = clean(b.name, 60), typed = String(b.amount ?? "").trim(), cents = /^\d{1,4}(\.\d{1,2})?$/.test(typed) ? Math.round(Number(typed) * 100) : 0;
            if (b.action === "fineAdd" && !name) return json({ error: "Please type what the fine is for." }, 400);
            if (b.action === "fineAdd" && cents < 100) return json({ error: "Please type the amount in dollars, at least 1." }, 400);
            const r = await store(env, { op: "fine", action: { fineAdd: "typeAdd", fineRemove: "typeRemove", fineDrop: "drop" }[b.action], name, cents, id: String(b.id || ""), type: String(b.id || "") }), { what, ...d } = await r.json();
            if (what) await note(env, who.name, what);
            return json(d, r.status);
          }
          const name = personName(b.name), from = Number(b.from), to = Number(b.to);
          if (["give", "save"].includes(b.action) && !name) return json({ error: "Please type the person's name." }, 400);
          if (["add", "removeMany"].includes(b.action)) {
            if (![from, to].every(n => Number.isInteger(n) && n >= 1 && n <= 99999) || to < from) return json({ error: "Please type a first and a last number, the lowest one first." }, 400);
            if (to - from >= 500) return json({ error: "Please do 500 bunks or fewer at a time." }, 400);
          }
          const r = await store(env, { op: "bunk", action: b.action, id: typeof b.id === "string" ? b.id : "", place: personName(b.place), from, to, name, note: clean(b.note, 200), by: who.name });
          const { what, ...d } = await r.json();
          if (what) await note(env, who.name, what);
          return json(d, r.status);
        }
        if (url.pathname === "/staff/inventory") {
          if (!who.can("inventory")) return no();
          if (request.method === "GET") return json({ lists: await (await store(env, { op: "inventory" })).json() });
          if (request.method !== "POST") return json({ error: "not found" }, 404);
          const b = (await request.json().catch(() => null)) || {}, id = v => typeof v === "string" ? v : "";
          if (["listAdd", "listSave", "listRemove", "itemSave", "itemRemove"].includes(b.action) && !who.manager) return json({ error: "Only the manager can do this." }, 403);
          const name = clean(b.name, 80).replace(/\s+/g, " "), count = String(b.have ?? "").trim();
          if (["listAdd", "listSave", "itemAdd", "itemSave"].includes(b.action) && !name) return json({ error: "Please type a name." }, 400);
          if (["itemAdd", "count"].includes(b.action) && !/^\d{0,6}$/.test(count)) return json({ error: "The count must be a whole number, 0 or more." }, 400);
          const r = await store(env, { op: "stock", action: b.action, list: id(b.list), item: id(b.item), name, have: count === "" ? null : Number(count), qty: clean(b.qty, 40), note: clean(b.note, 200), id: crypto.randomUUID(), by: who.name });
          const { what, ...d } = await r.json();
          if (what) await note(env, who.name, what);
          return json(d, r.status);
        }
        if (url.pathname === "/staff/reorder") {
          if (!who.can("reorder")) return no();
          if (request.method === "GET") return json(await (await store(env, { op: "reorders" })).json());
          if (request.method !== "POST") return json({ error: "not found" }, 404);
          const b = (await request.json().catch(() => null)) || {};
          const said = { ordered: "Ordered ", back: "Marked as not ordered yet: ", done: "Marked as arrived: ", cancel: "Took off the reorder list: " };
          if (typeof b.id !== "string" || !Object.hasOwn(said, b.action)) return json({ error: "unknown action" }, 400);
          const r = await store(env, { op: "reorderSet", id: b.id, action: b.action, by: who.name }), d = await r.json();
          if (r.ok) await note(env, who.name, said[b.action] + d.name);
          return json(d, r.status);
        }

        if (url.pathname === "/staff/log" || url.pathname === "/staff/logout-all") {
          if (!who.manager) return json({ error: "Only the manager can do this." }, 403);
          if (url.pathname === "/staff/log" && request.method === "GET") return json(await (await store(env, { op: "logs" })).json());
          if (url.pathname === "/staff/logout-all" && request.method === "POST") {
            await store(env, { op: "sessionEndAll" }); await note(env, who.name, "Logged everyone out");
            return json({ ok: true });
          }
          return json({ error: "not found" }, 404);
        }

        const [, , area, id = ""] = url.pathname.split("/");
        if (["admin", "people", "groups", "pages"].includes(area)) {
          if (!who.manager) return json({ error: "Only the manager can do this." }, 403);
          if (area === "admin" && request.method === "GET") {
            const d = await (await store(env, { op: "admin", since: localDay(29) })).json();
            const [sq, tm] = await Promise.all([link(env, "square"), link(env, "team")]);
            const days = Array.from({ length: 30 }, (_, n) => localDay(29 - n));
            return json({ ...d, square: { on: !!sq, checked: tm?.checked || 0, problem: tm?.problem || "" }, days, pages: PAGES.filter(p => !p.manager && !p.everyone).map(({ key, name, about }) => ({ key, name, about })), check: await checkAll(env), texts: !!(env.TWILIO_SID && env.TWILIO_TOKEN && env.TWILIO_FROM), emails: !!(env.EMAIL && env.REPORT_TO) });
          }
          if (request.method !== "POST") return json({ error: "not found" }, 404);
          const b = (await request.json().catch(() => null)) || {};
          const pass = async (r, what) => { if (r.ok) await note(env, who.name, what); return json(await r.json(), r.status); };

          if (area === "pages") return json(await checkAll(env, { now: true, lock: b.action === "lock", by: who.name }));

          if (area === "groups") {
            const all = (await (await store(env, { op: "admin", since: "9" })).json()).groups, old = all.find(g => g.id === id);
            if (id && !old) return json({ error: "That position is no longer on the list." }, 404);
            if (b.action === "remove" && old?.square) return json({ error: "This job title comes from Square. Delete it there." }, 409);
            if (!id && await link(env, "square")) return json({ error: "Add the job title in Square. It shows up here by itself." }, 409);
            if (b.action === "remove" && old) return pass(await store(env, { op: "groupRemove", id }), "Deleted the position " + old.name);
            if (b.action === "page" && old) {
              const p = PAGES.find(p => p.key === b.page && !p.manager && !p.everyone);
              if (!p) return json({ error: "That page cannot be given to a group." }, 400);
              return pass(await store(env, { op: "groupPage", id, page: p.key, on: b.on === true }), b.on === true ? `Let the group ${old.name} open ${p.name}` : `Closed ${p.name} for the group ${old.name}`);
            }
            if (b.action === "taskAdd" && old) {
              const text = clean(b.text, 200).replace(/\s+/g, " ");
              if (!text) return json({ error: "Please type the assignment." }, 400);
              return pass(await store(env, { op: "groupTask", id, add: { id: crypto.randomUUID(), text } }), `Added an assignment for ${old.name}: ${text}`);
            }
            if (b.action === "taskRemove" && old) {
              const t = old.tasks.find(t => t.id === b.task);
              return t ? pass(await store(env, { op: "groupTask", id, remove: t.id }), `Removed an assignment for ${old.name}: ${t.text}`) : json({ ok: true, tasks: old.tasks });
            }
            const name = old?.square ? old.name : personName(b.name), pages = PAGES.filter(p => !p.manager && !p.everyone && Array.isArray(b.pages) && b.pages.includes(p.key)).map(p => p.key);
            if (!name) return json({ error: "Please type a name for the position." }, 400);
            return pass(await store(env, { op: "groupSave", id: id || crypto.randomUUID(), name, pages, square: old?.square }), (id ? "Changed" : "Added") + " the position " + name + ": " + (pages.join(", ") || "no pages"));
          }

          // employees are added, changed and let go in Square. Here is only what Square does not have: the password, and the pages of each job title
          if (!id) {
            if (b.action !== "sync") return json({ error: "Employees are added in Square." }, 400);
            if (!await link(env, "square")) return json({ error: "Connect Square first, on the Connections page." }, 400);
            const problem = await syncTeam(env, true);
            return problem ? json({ error: problem }, 502) : json({ ok: true });
          }
          const person = await (await store(env, { op: "personById", id })).json();
          if (!person || id === "manager") return json({ error: "That person is no longer on the list." }, 404);
          if (b.action === "password" && person.off) return json({ error: person.name + " is not active in Square." }, 409);
          if (b.action === "password") { await note(env, who.name, "Made a new password for " + person.name); return json(await firstPassword(env, person)); }
          if (b.action === "position" && person.square && await link(env, "square")) return json({ error: "The position is the job title in Square. Change it there." }, 409);
          if (b.action === "position") return pass(await store(env, { op: "personSave", id, grp: typeof b.group === "string" && b.group ? b.group : null }), "Changed the position of " + person.name);
          if (b.action === "remove" && person.square && !person.off) return json({ error: "This employee is still active in Square. Make them inactive there." }, 409);
          if (b.action === "remove") return pass(await store(env, { op: "personRemove", id }), "Removed " + person.name);
          return json({ error: "unknown action" }, 400);
        }

        if (url.pathname === "/staff/jobs" && request.method === "POST") {
          if (!who.manager) return json({ error: "Only the manager can add a job here." }, 403);
          const b = (await request.json().catch(() => null)) || {}, { job, error } = jobFrom(b.job);
          if (error) return json({ error }, 400);
          const r = await store(env, { op: "jobNew", job, until: dayOf(b.until), by: who.name });
          await note(env, who.name, `Added the job ${job.title} (${job.biz})`);
          return json(await r.json(), r.status);
        }
        const m = url.pathname.match(/^\/staff\/jobs\/([0-9a-f-]{36})$/);
        if (m && request.method === "POST") {
          const { action, until, job: typed } = (await request.json().catch(() => null)) || {};
          if (action === "edit") {
            if (!who.manager) return json({ error: "Only the manager can change a job." }, 403);
            const { job, error } = jobFrom(typed);
            if (error) return json({ error }, 400);
            const r = await store(env, { op: "jobEdit", id: m[1], job, until: dayOf(until) });
            if (r.ok) await note(env, who.name, `Changed the job ${job.title} (${job.biz})`);
            return json(await r.json(), r.status);
          }
          const r = await store(env, { op: "set", id: m[1], action, until, by: who.name });
          return json(await r.json(), r.status);
        }
      }
      return json({ error: "not found" }, 404);
    } catch (e) {
      console.log("failed", url.pathname, e.message); await alarm(env, "error:" + url.pathname.replace(/[0-9a-f-]{36}/g, "id"), "Service", `Something went wrong inside the service (${url.pathname.replace(/[0-9a-f-]{36}/g, "id")}): ${e.message}`);
      return json({ error: "Something went wrong. Please try again or call us." }, 500);
    }
  }
};
