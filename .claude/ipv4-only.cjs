/* eslint-disable @typescript-eslint/no-require-imports -- loaded with node --require */
// Local preview only. On NAT64 networks (some mobile hotspots and offices) DNS
// returns 64:ff9b::/96 addresses, which Next's image optimiser treats as private
// and refuses. Asking for IPv4 answers avoids that without loosening the check.
const dns = require("node:dns");
const v4 = (o) => ({ ...(typeof o === "number" ? {} : o), family: 4 });
const cb = dns.lookup, pr = dns.promises.lookup;
dns.lookup = (h, o, f) => (typeof o === "function" ? cb(h, { family: 4 }, o) : h === "localhost" ? cb(h, o, f) : cb(h, v4(o), f));
dns.promises.lookup = (h, o) => (h === "localhost" ? pr(h, o) : pr(h, v4(o)));
