// A throttling TCP proxy (the emulator's `-netspeed gsm -netdelay gprs`, which
// the emulator no longer applies to Wi-Fi traffic): every chunk waits a random
// 150-550 ms, then leaves at 1 800 bytes/s, in order, each way.
// Usage: node scripts/stress/slow-proxy.cjs <listen port> <target port> [bytes/s] [min ms] [max ms]
// Listens on this machine only; the emulator reaches it at 10.0.2.2.
// (Phase 7 ledger Y9: the gate's slow-network run and the stress run point the phone at it.)
const net = require("node:net");
const [listen, target, bps = "1800", dmin = "150", dmax = "550"] =
  process.argv.slice(2);
const rate = Number(bps),
  lo = Number(dmin),
  hi = Number(dmax);
let bytes = 0;
function pipe(from, to) {
  let free = 0;
  from.on("data", (chunk) => {
    bytes += chunk.length;
    const now = Date.now();
    const arrive = now + lo + Math.random() * (hi - lo);
    const start = Math.max(arrive, free);
    free = start + (chunk.length / rate) * 1000;
    setTimeout(() => {
      if (!to.destroyed) to.write(chunk);
    }, free - now);
  });
  from.on("end", () =>
    setTimeout(() => to.end(), Math.max(0, free - Date.now()) + 10),
  );
  from.on("error", () => to.destroy());
}
net
  .createServer((c) => {
    const s = net.connect(Number(target), "127.0.0.1");
    pipe(c, s);
    pipe(s, c);
    s.on("error", () => c.destroy());
  })
  .listen(Number(listen), "127.0.0.1", () =>
    console.log(
      `slow proxy ${listen} -> ${target} at ${rate} B/s, ${lo}-${hi} ms`,
    ),
  );
setInterval(() => console.log(`bytes ${bytes}`), 30000);
