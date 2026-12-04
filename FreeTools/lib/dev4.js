// FreeTools round 4 (dev4): pure developer/admin helpers: port reference,
// .gitignore templates, licence summaries & chooser, Docker Compose / Kubernetes
// lint-lite, Dockerfile lint, curl ⇄ fetch / Python, git cheat sheet,
// Conventional Commits, ASCII table and redirect rules.
// No DOM: tested in tests/dev4.test.mjs.
import { parseYAMLAll } from "./yaml.js";

/* ================================================================== ports */
// [port, protocol, service, note]
export const PORTS = [
  [20, "TCP", "FTP data", "Active-mode file transfer"], [21, "TCP", "FTP control", "Unencrypted: prefer SFTP"], [22, "TCP", "SSH / SFTP / SCP", "Secure shell"], [23, "TCP", "Telnet", "Unencrypted remote login: avoid"],
  [25, "TCP", "SMTP", "Mail server to server"], [53, "TCP/UDP", "DNS", "Name resolution"], [67, "UDP", "DHCP server", ""], [68, "UDP", "DHCP client", ""], [69, "UDP", "TFTP", "Network boot"],
  [80, "TCP", "HTTP", "Web"], [88, "TCP/UDP", "Kerberos", "Authentication"], [110, "TCP", "POP3", "Mail download"], [119, "TCP", "NNTP", "Usenet"], [123, "UDP", "NTP", "Time sync"],
  [135, "TCP", "MS RPC", "Windows RPC endpoint mapper"], [137, "UDP", "NetBIOS name", ""], [138, "UDP", "NetBIOS datagram", ""], [139, "TCP", "NetBIOS session", "Old Windows file sharing"],
  [143, "TCP", "IMAP", "Mail"], [161, "UDP", "SNMP", "Monitoring"], [162, "UDP", "SNMP trap", ""], [179, "TCP", "BGP", "Internet routing"], [389, "TCP/UDP", "LDAP", "Directory"],
  [443, "TCP/UDP", "HTTPS / HTTP/3 (QUIC)", "Secure web"], [445, "TCP", "SMB", "Windows file sharing"], [465, "TCP", "SMTPS", "Mail submission over TLS"], [500, "UDP", "IKE (IPsec)", "VPN key exchange"],
  [514, "UDP", "Syslog", ""], [515, "TCP", "LPD", "Printing"], [520, "UDP", "RIP", "Routing"], [546, "UDP", "DHCPv6 client", ""], [547, "UDP", "DHCPv6 server", ""], [554, "TCP/UDP", "RTSP", "Streaming cameras"],
  [587, "TCP", "SMTP submission", "Mail from clients (STARTTLS)"], [631, "TCP", "IPP / CUPS", "Printing"], [636, "TCP", "LDAPS", "LDAP over TLS"], [853, "TCP", "DNS over TLS", ""], [873, "TCP", "rsync", ""],
  [993, "TCP", "IMAPS", "IMAP over TLS"], [995, "TCP", "POP3S", "POP3 over TLS"], [1080, "TCP", "SOCKS proxy", ""], [1194, "UDP", "OpenVPN", ""], [1433, "TCP", "Microsoft SQL Server", ""],
  [1521, "TCP", "Oracle DB", ""], [1701, "UDP", "L2TP", "VPN"], [1723, "TCP", "PPTP", "Old VPN: insecure"], [1812, "UDP", "RADIUS auth", ""], [1883, "TCP", "MQTT", "IoT messaging"], [1900, "UDP", "SSDP / UPnP", "Device discovery"],
  [2049, "TCP/UDP", "NFS", "Network file system"], [2082, "TCP", "cPanel", ""], [2083, "TCP", "cPanel (TLS)", ""], [2375, "TCP", "Docker API", "Unencrypted: never expose"], [2376, "TCP", "Docker API (TLS)", ""],
  [2379, "TCP", "etcd client", "Kubernetes datastore"], [2380, "TCP", "etcd peer", ""], [3000, "TCP", "Dev servers", "Node/React/Grafana default"], [3128, "TCP", "Squid proxy", ""], [3268, "TCP", "Global Catalog", "Active Directory"],
  [3306, "TCP", "MySQL / MariaDB", ""], [3389, "TCP/UDP", "RDP", "Windows Remote Desktop"], [3478, "TCP/UDP", "STUN / TURN", "WebRTC"], [4000, "TCP", "Dev servers", "Jekyll, Phoenix"], [4369, "TCP", "Erlang EPMD", "RabbitMQ"],
  [4500, "UDP", "IPsec NAT-T", ""], [5000, "TCP", "Dev servers / UPnP", "Flask default; macOS AirPlay"], [5060, "TCP/UDP", "SIP", "VoIP"], [5061, "TCP", "SIP over TLS", ""], [5173, "TCP", "Vite dev server", ""],
  [5222, "TCP", "XMPP client", "Chat"], [5353, "UDP", "mDNS", "Bonjour / .local names"], [5432, "TCP", "PostgreSQL", ""], [5601, "TCP", "Kibana", ""], [5671, "TCP", "AMQP over TLS", ""], [5672, "TCP", "AMQP", "RabbitMQ"],
  [5900, "TCP", "VNC", "Remote desktop"], [5938, "TCP/UDP", "TeamViewer", ""], [6379, "TCP", "Redis", "Never expose without auth"], [6443, "TCP", "Kubernetes API", ""], [6660, "TCP", "IRC", "6660-6669"],
  [6881, "TCP/UDP", "BitTorrent", "6881-6889"], [7000, "TCP", "Cassandra", ""], [8000, "TCP", "Dev servers", "Django, python -m http.server"], [8008, "TCP", "HTTP alternate", ""], [8080, "TCP", "HTTP alternate / proxy", "Tomcat, Jenkins"],
  [8081, "TCP", "HTTP alternate", ""], [8086, "TCP", "InfluxDB", ""], [8200, "TCP", "Vault", ""], [8443, "TCP", "HTTPS alternate", ""], [8883, "TCP", "MQTT over TLS", ""], [8888, "TCP", "Jupyter", ""],
  [9000, "TCP", "SonarQube / PHP-FPM / MinIO", ""], [9042, "TCP", "Cassandra CQL", ""], [9090, "TCP", "Prometheus", ""], [9092, "TCP", "Kafka", ""], [9100, "TCP", "Printer (RAW) / node_exporter", ""],
  [9200, "TCP", "Elasticsearch", ""], [9418, "TCP", "Git protocol", ""], [10250, "TCP", "Kubelet API", ""], [11211, "TCP/UDP", "Memcached", "Never expose: DDoS amplification"], [25565, "TCP", "Minecraft", ""],
  [27017, "TCP", "MongoDB", ""], [27015, "TCP/UDP", "Steam / Source games", ""], [32400, "TCP", "Plex", ""], [51820, "UDP", "WireGuard", "VPN"],
];
export function searchPorts(q) {
  const s = String(q).trim().toLowerCase();
  if (!s) return PORTS;
  if (/^\d+$/.test(s)) return PORTS.filter((p) => String(p[0]).startsWith(s));
  return PORTS.filter((p) => `${p[2]} ${p[3]} ${p[1]}`.toLowerCase().includes(s));
}

/* ============================================================ .gitignore */
export const GITIGNORE = {
  Node: ["node_modules/", "npm-debug.log*", "yarn-debug.log*", "yarn-error.log*", "pnpm-debug.log*", ".npm/", ".pnpm-store/", "dist/", "build/", "coverage/", ".env", ".env.*", "!.env.example", ".cache/", ".parcel-cache/", ".next/", ".nuxt/", ".turbo/", ".vite/"],
  Python: ["__pycache__/", "*.py[cod]", "*.so", ".Python", "build/", "dist/", "*.egg-info/", ".eggs/", ".venv/", "venv/", "env/", ".env", ".pytest_cache/", ".mypy_cache/", ".ruff_cache/", ".coverage", "htmlcov/", ".ipynb_checkpoints/", ".tox/"],
  Java: ["*.class", "*.jar", "*.war", "*.ear", "*.log", "target/", "build/", ".gradle/", "out/", "hs_err_pid*"],
  Kotlin: ["*.class", ".gradle/", "build/", "out/", "local.properties"],
  Go: ["*.exe", "*.exe~", "*.dll", "*.so", "*.dylib", "*.test", "*.out", "vendor/", "go.work", "bin/"],
  Rust: ["target/", "**/*.rs.bk", "*.pdb"],
  "C/C++": ["*.o", "*.obj", "*.a", "*.lib", "*.so", "*.dylib", "*.dll", "*.exe", "*.out", "build/", "cmake-build-*/", "CMakeFiles/", "CMakeCache.txt", "compile_commands.json"],
  ".NET": ["bin/", "obj/", "*.user", "*.suo", ".vs/", "*.nupkg", "packages/", "TestResults/", "*.rsuser"],
  Ruby: ["*.gem", ".bundle/", "vendor/bundle/", "log/", "tmp/", "coverage/", ".byebug_history"],
  PHP: ["vendor/", "composer.phar", ".phpunit.result.cache", ".env"],
  Unity: ["[Ll]ibrary/", "[Tt]emp/", "[Oo]bj/", "[Bb]uild/", "[Bb]uilds/", "[Ll]ogs/", "[Uu]ser[Ss]ettings/", "*.csproj", "*.sln", "*.pidb", "*.booproj", "*.apk", "*.aab", "crashlytics-build.properties"],
  Godot: [".godot/", ".import/", "export.cfg", "export_presets.cfg", "*.translation"],
  Android: ["*.apk", "*.aab", "*.ap_", ".gradle/", "build/", "local.properties", "captures/", ".externalNativeBuild/", ".cxx/", "*.jks", "*.keystore"],
  "iOS/Xcode": ["build/", "DerivedData/", "*.xcuserstate", "xcuserdata/", "*.ipa", "*.dSYM.zip", "Pods/", "Carthage/Build/", ".swiftpm/", ".build/"],
  Flutter: [".dart_tool/", ".flutter-plugins", ".flutter-plugins-dependencies", ".packages", "build/", ".pub-cache/", ".pub/"],
  Terraform: [".terraform/", "*.tfstate", "*.tfstate.*", "crash.log", "*.tfvars", "*.tfvars.json", "override.tf", "override.tf.json", ".terraformrc", "terraform.rc"],
  "Jekyll/Hugo": ["_site/", ".sass-cache/", ".jekyll-cache/", ".jekyll-metadata", "public/", "resources/_gen/", ".hugo_build.lock"],
  LaTeX: ["*.aux", "*.log", "*.out", "*.toc", "*.lof", "*.lot", "*.bbl", "*.blg", "*.fls", "*.fdb_latexmk", "*.synctex.gz"],
  macOS: [".DS_Store", ".AppleDouble", ".LSOverride", "._*", ".Spotlight-V100", ".Trashes"],
  Windows: ["Thumbs.db", "ehthumbs.db", "Desktop.ini", "$RECYCLE.BIN/", "*.lnk"],
  Linux: ["*~", ".fuse_hidden*", ".directory", ".Trash-*", ".nfs*"],
  "VS Code": [".vscode/*", "!.vscode/settings.json", "!.vscode/tasks.json", "!.vscode/launch.json", "!.vscode/extensions.json", "*.code-workspace", ".history/"],
  JetBrains: [".idea/", "*.iml", "*.iws", "out/"],
  Vim: ["[._]*.s[a-v][a-z]", "[._]*.sw[a-p]", "Session.vim", ".netrwhist", "tags"],
  Secrets: [".env", ".env.*", "!.env.example", "*.pem", "*.key", "*.p12", "*.pfx", "id_rsa*", "secrets.*", "credentials.json"],
};
export function buildGitignore(keys, extra = "") {
  const seen = new Set(), parts = [];
  for (const k of keys) {
    const lines = (GITIGNORE[k] || []).filter((l) => !seen.has(l));
    lines.forEach((l) => seen.add(l));
    if (lines.length) parts.push(`# ${k}\n${lines.join("\n")}`);
  }
  const ex = String(extra).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !seen.has(l));
  if (ex.length) parts.push(`# Project\n${ex.join("\n")}`);
  return parts.join("\n\n") + (parts.length ? "\n" : "");
}

/* ================================================================ licences */
// Our own short summaries (not legal advice, not the licence text).
// p = permissions, c = conditions, l = limitations.
export const LICENSES = [
  { id: "MIT", name: "MIT License", kind: "permissive", summary: "Short and simple. Anyone can do almost anything with your code as long as they keep your copyright notice. No warranty.", p: ["commercial", "modify", "distribute", "private"], c: ["notice"], l: ["liability", "warranty"] },
  { id: "Apache-2.0", name: "Apache License 2.0", kind: "permissive", summary: "Permissive like MIT, plus an explicit patent grant and a rule that changed files must say they were changed. Popular for company-backed projects.", p: ["commercial", "modify", "distribute", "private", "patent"], c: ["notice", "changes"], l: ["liability", "warranty", "trademark"] },
  { id: "BSD-3-Clause", name: "BSD 3-Clause", kind: "permissive", summary: "Like MIT, but people may not use your name to promote their product without permission.", p: ["commercial", "modify", "distribute", "private"], c: ["notice"], l: ["liability", "warranty"] },
  { id: "BSD-2-Clause", name: "BSD 2-Clause", kind: "permissive", summary: "Almost identical to MIT: keep the notice, no warranty.", p: ["commercial", "modify", "distribute", "private"], c: ["notice"], l: ["liability", "warranty"] },
  { id: "ISC", name: "ISC License", kind: "permissive", summary: "Functionally the same as MIT with simpler wording. npm's default.", p: ["commercial", "modify", "distribute", "private"], c: ["notice"], l: ["liability", "warranty"] },
  { id: "Zlib", name: "zlib License", kind: "permissive", summary: "Permissive; altered versions must be marked as such and you mustn't claim you wrote the original. Common for games and libraries.", p: ["commercial", "modify", "distribute", "private"], c: ["changes"], l: ["liability", "warranty"] },
  { id: "BSL-1.0", name: "Boost Software License 1.0", kind: "permissive", summary: "Permissive; the notice is only required in source copies, not in compiled programs.", p: ["commercial", "modify", "distribute", "private"], c: ["notice-source"], l: ["liability", "warranty"] },
  { id: "MPL-2.0", name: "Mozilla Public License 2.0", kind: "weak copyleft", summary: "File-level copyleft: changes to MPL files must stay open, but you can combine them with closed code in a larger work. Includes a patent grant.", p: ["commercial", "modify", "distribute", "private", "patent"], c: ["notice", "disclose", "same-license-file"], l: ["liability", "warranty", "trademark"] },
  { id: "LGPL-3.0", name: "GNU LGPL v3", kind: "weak copyleft", summary: "Library copyleft: changes to the library must stay open, but programs may link to it without being open themselves.", p: ["commercial", "modify", "distribute", "private", "patent"], c: ["notice", "disclose", "same-license-library", "changes"], l: ["liability", "warranty"] },
  { id: "GPL-3.0", name: "GNU GPL v3", kind: "strong copyleft", summary: "Anyone who distributes your code or a derived program must share the full source under the GPL too. Includes patent and anti-lock-down terms.", p: ["commercial", "modify", "distribute", "private", "patent"], c: ["notice", "disclose", "same-license", "changes"], l: ["liability", "warranty"] },
  { id: "GPL-2.0", name: "GNU GPL v2", kind: "strong copyleft", summary: "The older GPL (used by Linux). Strong copyleft without the v3 patent and anti-lock-down terms.", p: ["commercial", "modify", "distribute", "private"], c: ["notice", "disclose", "same-license", "changes"], l: ["liability", "warranty"] },
  { id: "AGPL-3.0", name: "GNU AGPL v3", kind: "network copyleft", summary: "GPL plus: if people use a modified version over a network (a web service), they must be offered the source too.", p: ["commercial", "modify", "distribute", "private", "patent"], c: ["notice", "disclose", "same-license", "changes", "network"], l: ["liability", "warranty"] },
  { id: "EPL-2.0", name: "Eclipse Public License 2.0", kind: "weak copyleft", summary: "Module-level copyleft with a patent grant, common in Java tooling.", p: ["commercial", "modify", "distribute", "private", "patent"], c: ["notice", "disclose", "same-license"], l: ["liability", "warranty"] },
  { id: "Unlicense", name: "The Unlicense", kind: "public domain", summary: "Puts the work in the public domain where possible: no conditions at all.", p: ["commercial", "modify", "distribute", "private"], c: [], l: ["liability", "warranty"] },
  { id: "CC0-1.0", name: "CC0 1.0", kind: "public domain", summary: "Public-domain dedication for code, data or media, with a fallback licence where that isn't legally possible. No patent grant.", p: ["commercial", "modify", "distribute", "private"], c: [], l: ["liability", "warranty", "trademark", "patent"] },
  { id: "CC-BY-4.0", name: "Creative Commons Attribution 4.0", kind: "content", summary: "For writing, images, music and data (not code): anyone may reuse it if they credit you.", p: ["commercial", "modify", "distribute", "private"], c: ["credit", "changes"], l: ["liability", "warranty", "trademark", "patent"] },
  { id: "CC-BY-SA-4.0", name: "Creative Commons Attribution-ShareAlike 4.0", kind: "content", summary: "For content: credit you and share adaptations under the same licence (like Wikipedia).", p: ["commercial", "modify", "distribute", "private"], c: ["credit", "changes", "same-license"], l: ["liability", "warranty", "trademark", "patent"] },
  { id: "CC-BY-NC-4.0", name: "Creative Commons Attribution-NonCommercial 4.0", kind: "content", summary: "For content: credit you, and no commercial use. Not an open-source licence.", p: ["modify", "distribute", "private"], c: ["credit", "changes", "noncommercial"], l: ["liability", "warranty", "trademark", "patent"] },
];
export const LICENSE_TERMS = { commercial: "Commercial use", modify: "Modify", distribute: "Distribute", private: "Private use", patent: "Patent grant", notice: "Keep the licence & copyright notice", "notice-source": "Keep the notice in source copies", changes: "State changes", disclose: "Share source code", "same-license": "Same licence for derived work", "same-license-file": "Same licence for changed files", "same-license-library": "Same licence for the library", network: "Network use counts as distribution", credit: "Credit the author", noncommercial: "No commercial use", liability: "No liability", warranty: "No warranty", trademark: "No trademark rights" };
// answers: { content: bool, copyleft: "none"|"weak"|"strong"|"network", patent: bool, publicDomain: bool }
export function chooseLicense({ content = false, copyleft = "none", patent = false, publicDomain = false }) {
  let list = LICENSES.filter((l) => (content ? l.kind === "content" || l.id === "CC0-1.0" : l.kind !== "content"));
  if (publicDomain) return list.filter((l) => l.kind === "public domain");
  if (!content) {
    const want = { none: ["permissive"], weak: ["weak copyleft"], strong: ["strong copyleft"], network: ["network copyleft"] }[copyleft] || ["permissive"];
    list = list.filter((l) => want.includes(l.kind));
    if (patent) list = list.filter((l) => l.p.includes("patent"));
  }
  return list;
}

/* ===================================================== YAML lint-lite */
// Things a YAML parser may silently accept: tabs and duplicate keys.
export function yamlTextIssues(text) {
  const out = [], lines = String(text).split(/\r?\n/);
  const stack = [];
  lines.forEach((ln, i) => {
    if (/^\t| \t/.test(ln.match(/^\s*/)[0])) out.push({ line: i + 1, level: "error", msg: "Tab used for indentation (YAML needs spaces)." });
    if (/^---/.test(ln)) { stack.length = 0; return; }
    const m = /^(\s*)(?:- )?([A-Za-z0-9_.\-"']+)\s*:(?:\s|$)/.exec(ln);
    if (!m || /^\s*#/.test(ln)) return;
    const ind = m[1].length + (/^\s*- /.test(ln) ? 2 : 0), key = m[2].replace(/^["']|["']$/g, "");
    while (stack.length && stack[stack.length - 1].ind > ind) stack.pop();
    if (/^\s*- /.test(ln)) { while (stack.length && stack[stack.length - 1].ind >= ind) stack.pop(); }
    let top = stack[stack.length - 1];
    if (!top || top.ind < ind) { top = { ind, keys: new Set() }; stack.push(top); }
    if (top.keys.has(key)) out.push({ line: i + 1, level: "error", msg: `Duplicate key "${key}": the later one silently wins.` });
    top.keys.add(key);
  });
  return out;
}
const SECRETY = /pass(word)?|secret|token|api[_-]?key|private[_-]?key|credential/i;
export function lintCompose(doc) {
  const out = [];
  const add = (level, msg) => out.push({ level, msg });
  if (!doc || typeof doc !== "object") { add("error", "This doesn't look like a Compose file."); return out; }
  if (doc.version) add("info", `"version" is obsolete in the current Compose spec and is ignored.`);
  const services = doc.services;
  if (!services || typeof services !== "object") { add("error", 'No "services:" section.'); return out; }
  const names = Object.keys(services), declaredVols = new Set(Object.keys(doc.volumes || {})), declaredNets = new Set(Object.keys(doc.networks || {}));
  const containerNames = new Map(), hostPorts = new Map();
  for (const [name, s] of Object.entries(services)) {
    const S = s || {};
    const where = `services.${name}`;
    if (!S.image && !S.build) add("error", `${where}: needs "image" or "build".`);
    if (S.image && (/:latest$/.test(S.image) || !/[:@]/.test(String(S.image).split("/").pop()))) add("warn", `${where}: image "${S.image}" has no fixed tag; pin a version so rebuilds are repeatable.`);
    if (S.privileged) add("warn", `${where}: privileged: true gives the container full access to the host.`);
    if (S.network_mode === "host") add("warn", `${where}: network_mode: host skips network isolation.`);
    if (!S.restart && !S.deploy) add("info", `${where}: no restart policy (e.g. restart: unless-stopped).`);
    if (S.container_name) { if (containerNames.has(S.container_name)) add("error", `${where}: container_name "${S.container_name}" is also used by ${containerNames.get(S.container_name)}.`); containerNames.set(S.container_name, name); }
    for (const p of [].concat(S.ports || [])) {
      const str = typeof p === "object" ? `${p.published ?? ""}:${p.target ?? ""}` : String(p);
      if (typeof p !== "object" && /^\d+:\d+$/.test(str) && Number(str.split(":")[0]) < 60) add("warn", `${where}: quote port mappings like "${str}" (YAML 1.1 can read small xx:yy numbers as base-60).`);
      const host = str.includes(":") ? str.split(":").slice(-2, -1)[0] : null;
      if (host) { if (hostPorts.has(host)) add("error", `${where}: host port ${host} is already used by ${hostPorts.get(host)}.`); hostPorts.set(host, name); }
      if (/^(0\.0\.0\.0:)?(2375|6379|27017|5432|3306|9200|11211):/.test(str)) add("warn", `${where}: port ${str} exposes a database/admin service on every interface; bind to 127.0.0.1 if it's only for this machine.`);
    }
    const env = S.environment;
    const pairs = Array.isArray(env) ? env.map((e) => String(e).split("=")) : env && typeof env === "object" ? Object.entries(env) : [];
    for (const [k, v] of pairs) if (SECRETY.test(k) && v != null && String(v) !== "" && !/^\$\{/.test(String(v))) add("warn", `${where}: ${k} is written in plain text; use an env file or secrets.`);
    const deps = Array.isArray(S.depends_on) ? S.depends_on : Object.keys(S.depends_on || {});
    for (const d of deps) if (!names.includes(d)) add("error", `${where}: depends_on "${d}", which isn't a service.`);
    for (const v of [].concat(S.volumes || [])) {
      const src = typeof v === "object" ? v.source : String(v).split(":")[0];
      if (src && !/^[./~$]/.test(src) && !src.includes("/") && String(v).includes(":") && !declaredVols.has(src)) add("error", `${where}: named volume "${src}" isn't declared under top-level volumes:.`);
      if (/^\/var\/run\/docker\.sock/.test(src || "")) add("warn", `${where}: mounting the Docker socket gives root on the host.`);
    }
    for (const n of Array.isArray(S.networks) ? S.networks : Object.keys(S.networks || {})) if (n !== "default" && !declaredNets.has(n)) add("error", `${where}: network "${n}" isn't declared under top-level networks:.`);
    if (!S.healthcheck && S.image && /postgres|mysql|mariadb|redis|mongo/.test(S.image)) add("info", `${where}: add a healthcheck so depends_on can wait until it's ready.`);
  }
  return out;
}
export function lintK8s(doc) {
  const out = [];
  const add = (level, msg) => out.push({ level, msg });
  if (!doc || typeof doc !== "object") return out;
  const kind = doc.kind || "?", name = doc.metadata && doc.metadata.name;
  const where = `${kind}${name ? " " + name : ""}`;
  if (!doc.apiVersion) add("error", `${where}: missing apiVersion.`);
  if (!doc.kind) add("error", "Missing kind.");
  if (!name && !(doc.metadata && doc.metadata.generateName)) add("error", `${where}: missing metadata.name.`);
  if (name && !/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/.test(name)) add("error", `${where}: names must be lower case letters, digits, "-" or ".".`);
  if (/^(extensions\/v1beta1|apps\/v1beta[12])$/.test(doc.apiVersion || "")) add("error", `${where}: apiVersion ${doc.apiVersion} was removed; use apps/v1.`);
  const spec = doc.spec || {};
  let podSpec = null, tmplLabels = null;
  if (["Deployment", "StatefulSet", "DaemonSet", "ReplicaSet", "Job"].includes(kind)) {
    podSpec = spec.template && spec.template.spec;
    tmplLabels = spec.template && spec.template.metadata && spec.template.metadata.labels;
    if (kind !== "Job") {
      const sel = spec.selector && spec.selector.matchLabels;
      if (!sel) add("error", `${where}: spec.selector.matchLabels is required.`);
      else for (const [k, v] of Object.entries(sel)) if (!tmplLabels || tmplLabels[k] !== v) add("error", `${where}: selector ${k}=${v} doesn't match the pod template labels.`);
    }
    if (kind === "Deployment" && spec.replicas === 1) add("info", `${where}: replicas: 1 means downtime during node maintenance.`);
  } else if (kind === "CronJob") podSpec = spec.jobTemplate && spec.jobTemplate.spec && spec.jobTemplate.spec.template && spec.jobTemplate.spec.template.spec;
  else if (kind === "Pod") podSpec = spec;
  if (podSpec) {
    if (podSpec.hostNetwork) add("warn", `${where}: hostNetwork: true shares the node's network.`);
    for (const c of [].concat(podSpec.containers || [], podSpec.initContainers || [])) {
      const cw = `${where} › ${c.name || "container"}`;
      if (!c.name) add("error", `${where}: a container has no name.`);
      if (!c.image) add("error", `${cw}: missing image.`);
      else if (/:latest$/.test(c.image) || !/[:@]/.test(String(c.image).split("/").pop())) add("warn", `${cw}: image has no fixed tag (or uses :latest).`);
      const res = c.resources || {};
      if (!res.limits || !res.limits.memory) add("warn", `${cw}: no memory limit.`);
      if (!res.requests) add("info", `${cw}: no resource requests (the scheduler can't plan for it).`);
      if (!c.livenessProbe && !(podSpec.initContainers || []).includes(c)) add("info", `${cw}: no livenessProbe.`);
      if (!c.readinessProbe && !(podSpec.initContainers || []).includes(c) && kind !== "Job" && kind !== "CronJob") add("info", `${cw}: no readinessProbe.`);
      const sc = c.securityContext || {};
      if (sc.privileged) add("warn", `${cw}: privileged container.`);
      if (sc.allowPrivilegeEscalation !== false) add("info", `${cw}: set securityContext.allowPrivilegeEscalation: false.`);
      if (!sc.runAsNonRoot && !(podSpec.securityContext || {}).runAsNonRoot) add("info", `${cw}: consider runAsNonRoot: true.`);
      for (const e of c.env || []) if (SECRETY.test(e.name || "") && e.value) add("warn", `${cw}: ${e.name} is a plain value; use a Secret (valueFrom.secretKeyRef).`);
    }
  }
  if (kind === "Service") {
    if (!spec.selector && spec.type !== "ExternalName") add("warn", `${where}: no selector, so it won't route to any pods by itself.`);
    for (const p of spec.ports || []) if (p.port == null) add("error", `${where}: a port entry has no "port".`);
    if (spec.type === "NodePort") add("info", `${where}: NodePort opens a port on every node.`);
  }
  if (kind === "Ingress" && /v1beta1/.test(doc.apiVersion || "")) add("error", `${where}: networking.k8s.io/v1beta1 Ingress was removed; use networking.k8s.io/v1.`);
  return out;
}
export function lintYamlDocs(text, mode = "auto") {
  const issues = yamlTextIssues(text).map((x) => ({ ...x }));
  let docs;
  try { docs = parseYAMLAll(text); } catch (e) { issues.push({ level: "error", msg: e.message, line: e.line }); return { issues, mode, docs: [] }; }
  const m = mode === "auto" ? (docs.some((d) => d && d.apiVersion && d.kind) ? "k8s" : "compose") : mode;
  for (const d of docs) issues.push(...(m === "k8s" ? lintK8s(d) : lintCompose(d)));
  return { issues, mode: m, docs };
}

/* ======================================================= Dockerfile lint */
export function lintDockerfile(text) {
  const raw = String(text).split(/\r?\n/), out = [];
  const lines = [];
  for (let i = 0; i < raw.length; i++) { // join continuations, keep the first line number
    let l = raw[i], start = i;
    while (/\\\s*$/.test(l) && i + 1 < raw.length) l = l.replace(/\\\s*$/, " ") + raw[++i];
    if (l.trim() && !/^\s*#/.test(l)) lines.push({ n: start + 1, text: l.trim() });
  }
  const add = (n, level, msg) => out.push({ line: n, level, msg });
  let hasUser = false, cmds = 0, entry = 0, hasHealth = false, stages = 0, lastUser = null;
  for (const { n, text: l } of lines) {
    const [ins0, ...restArr] = l.split(/\s+/);
    const ins = ins0.toUpperCase(), rest = restArr.join(" ");
    if (ins0 !== ins) add(n, "info", `Write instructions in upper case (${ins}).`);
    switch (ins) {
      case "FROM": {
        stages++;
        const img = rest.split(/\s+/)[0];
        if (img !== "scratch" && !/^\$/.test(img)) {
          if (/:latest$/.test(img)) add(n, "warn", `FROM ${img}: pin a version instead of :latest.`);
          else if (!/[:@]/.test(img.split("/").pop())) add(n, "warn", `FROM ${img}: no tag, so it means :latest. Pin a version.`);
        }
        break;
      }
      case "MAINTAINER": add(n, "warn", "MAINTAINER is deprecated: use LABEL maintainer=\"…\"."); break;
      case "USER": hasUser = true; lastUser = rest.trim(); break;
      case "CMD": cmds++; if (!/^\[/.test(rest)) add(n, "info", "Use the JSON form, CMD [\"app\", \"arg\"], so signals reach your process."); break;
      case "ENTRYPOINT": entry++; if (!/^\[/.test(rest)) add(n, "info", "Use the JSON form for ENTRYPOINT so signals reach your process."); break;
      case "HEALTHCHECK": hasHealth = true; break;
      case "ADD": if (!/https?:\/\/|\.tar(\.\w+)?\b|\.tgz\b/.test(rest)) add(n, "info", "Use COPY for local files; ADD is for URLs and auto-extracting archives."); break;
      case "WORKDIR": if (!/^[/$]/.test(rest.trim()) && !/^[A-Za-z]:/.test(rest.trim())) add(n, "warn", "Use an absolute WORKDIR path."); break;
      case "EXPOSE": if (/\b22\b/.test(rest)) add(n, "warn", "Exposing SSH (22) in a container is usually unnecessary."); break;
      case "ENV": case "ARG": if (SECRETY.test(rest) && /=/.test(rest)) add(n, "warn", `${ins} looks like it holds a secret; it will be visible in the image history.`); break;
      case "RUN": {
        if (/\bapt-get\s+install\b/.test(rest) && !/(\s-y\b|--yes|-qq|--assume-yes)/.test(rest)) add(n, "error", "apt-get install needs -y in a non-interactive build.");
        if (/\bapt-get\s+install\b/.test(rest) && !/--no-install-recommends/.test(rest)) add(n, "info", "Add --no-install-recommends to keep the image small.");
        if (/\bapt-get\s+(update|install)\b/.test(rest) && !/rm -rf \/var\/lib\/apt\/lists/.test(rest)) add(n, "info", "Finish with rm -rf /var/lib/apt/lists/* in the same RUN to keep layers small.");
        if (/\bapt-get\s+update\b/.test(rest) && !/\binstall\b/.test(rest)) add(n, "warn", "Run apt-get update and install in the same RUN, or the cached update goes stale.");
        if (/\bapt-get\s+(dist-)?upgrade\b/.test(rest)) add(n, "info", "Avoid apt-get upgrade in images; update the base image instead.");
        if (/\bapk\s+add\b/.test(rest) && !/--no-cache/.test(rest)) add(n, "info", "Use apk add --no-cache.");
        if (/\bpip3?\s+install\b/.test(rest) && !/--no-cache-dir/.test(rest)) add(n, "info", "Use pip install --no-cache-dir.");
        if (/(curl|wget)[^|]*\|\s*(ba|z)?sh\b/.test(rest)) add(n, "warn", "Piping a download straight into a shell runs unverified code.");
        if (/(^|&&|;)\s*cd\s/.test(rest)) add(n, "info", "Use WORKDIR instead of cd.");
        if (/\bsudo\b/.test(rest)) add(n, "warn", "Don't use sudo in a Dockerfile; builds already run as root (or switch with USER).");
        if (/\bnpm\s+install\b/.test(rest) && !/--omit=dev|--production|\bci\b/.test(rest)) add(n, "info", "Use npm ci (and --omit=dev for production) for repeatable installs.");
        if (/chmod\s+(-R\s+)?777/.test(rest)) add(n, "warn", "chmod 777 makes files writable by everyone.");
        break;
      }
      default:
        if (!["LABEL", "COPY", "VOLUME", "STOPSIGNAL", "ONBUILD", "SHELL"].includes(ins)) add(n, "error", `Unknown instruction "${ins0}".`);
    }
  }
  if (!lines.length) return out;
  if (!/^(FROM|ARG)$/i.test(lines[0].text.split(/\s+/)[0])) add(lines[0].n, "error", "A Dockerfile must start with FROM (or ARG before FROM).");
  if (cmds > 1 && stages <= 1) add(0, "warn", "More than one CMD: only the last one counts.");
  if (entry > 1 && stages <= 1) add(0, "warn", "More than one ENTRYPOINT: only the last one counts.");
  if (!hasUser || lastUser === "root" || lastUser === "0") add(0, "warn", "The container runs as root. Add a USER with a non-root account.");
  if (!hasHealth) add(0, "info", "No HEALTHCHECK.");
  return out.sort((a, b) => a.line - b.line);
}

/* =================================================================== curl */
export function shellSplit(cmd) {
  const s = String(cmd).replace(/\\\r?\n/g, " ").replace(/\^\r?\n/g, " "), out = [];
  let cur = "", q = null, any = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q === "$") {
      // $'...' (ANSI-C quoting): backslash escapes are interpreted.
      if (c === "'") q = null;
      else if (c === "\\" && i + 1 < s.length) {
        const n = s[++i], simple = { n: "\n", t: "\t", r: "\r", a: "\x07", b: "\b", e: "\x1b", f: "\f", v: "\v", "0": "\0" };
        if (n === "x" && /^[0-9a-f]{1,2}/i.test(s.slice(i + 1))) { const hx = /^[0-9a-f]{1,2}/i.exec(s.slice(i + 1))[0]; cur += String.fromCharCode(parseInt(hx, 16)); i += hx.length; }
        else cur += simple[n] ?? n;
      } else cur += c;
    } else if (q) {
      if (c === q) q = null;
      else if (c === "\\" && q === '"' && i + 1 < s.length && '"\\$`'.includes(s[i + 1])) cur += s[++i];
      else cur += c;
    } else if (c === "'" || c === '"') { q = c; any = true; }
    else if (c === "$" && s[i + 1] === "'") { q = "$"; any = true; i++; }
    else if (c === "\\" && i + 1 < s.length) cur += s[++i];
    else if (/\s/.test(c)) { if (cur || any) out.push(cur); cur = ""; any = false; }
    else cur += c;
  }
  if (q) throw new Error("A quote isn't closed.");
  if (cur || any) out.push(cur);
  return out;
}
export function parseCurl(cmd) {
  const t = shellSplit(cmd);
  if (!t.length || !/^curl(\.exe)?$/i.test(t[0])) throw new Error("Paste a command that starts with curl.");
  const req = { method: null, url: "", headers: [], data: null, form: [], user: null, compressed: false, insecure: false, follow: false };
  const needs = { "-X": "method", "--request": "method", "-H": "header", "--header": "header", "-d": "data", "--data": "data", "--data-raw": "data", "--data-binary": "data", "--data-ascii": "data", "--data-urlencode": "urlenc", "--json": "json", "-F": "form", "--form": "form", "-u": "user", "--user": "user", "-A": "agent", "--user-agent": "agent", "-b": "cookie", "--cookie": "cookie", "-e": "referer", "--referer": "referer", "--url": "url", "-o": "skip", "--output": "skip", "-m": "skip", "--max-time": "skip", "--connect-timeout": "skip", "-w": "skip", "--write-out": "skip" };
  for (let i = 1; i < t.length; i++) {
    let a = t[i], v = null;
    const eq = /^(--[a-z-]+)=(.*)$/s.exec(a);
    if (eq && needs[eq[1]]) { a = eq[1]; v = eq[2]; }
    else if (/^-[A-Za-z]./.test(a) && needs[a.slice(0, 2)] && !a.startsWith("--")) { v = a.slice(2); a = a.slice(0, 2); }
    const kind = needs[a];
    if (kind) {
      if (v == null) v = t[++i];
      if (v == null) throw new Error(`${a} needs a value.`);
      if (kind === "method") req.method = v.toUpperCase();
      else if (kind === "header") { const k = v.indexOf(":"); if (k > 0) req.headers.push([v.slice(0, k).trim(), v.slice(k + 1).trim()]); }
      else if (kind === "data") req.data = req.data == null ? v : req.data + "&" + v;
      else if (kind === "urlenc") { const k = v.indexOf("="); const enc = k >= 0 ? v.slice(0, k + 1) + encodeURIComponent(v.slice(k + 1)) : encodeURIComponent(v); req.data = req.data == null ? enc : req.data + "&" + enc; }
      else if (kind === "json") { req.data = v; req.headers.push(["Content-Type", "application/json"], ["Accept", "application/json"]); }
      else if (kind === "form") { const k = v.indexOf("="); req.form.push([v.slice(0, k), v.slice(k + 1)]); }
      else if (kind === "user") req.user = v;
      else if (kind === "agent") req.headers.push(["User-Agent", v]);
      else if (kind === "cookie") req.headers.push(["Cookie", v]);
      else if (kind === "referer") req.headers.push(["Referer", v]);
      else if (kind === "url") req.url = v;
    } else if (a === "--compressed") req.compressed = true;
    else if (a === "-k" || a === "--insecure") req.insecure = true;
    else if (a === "-L" || a === "--location") req.follow = true;
    else if (a === "-I" || a === "--head") req.method = "HEAD";
    else if (a === "-G" || a === "--get") req.get = true;
    else if (/^-/.test(a)) { /* flags without values we don't model: -s -v -i ... */ }
    else if (!req.url) req.url = a;
  }
  if (!req.url) throw new Error("No URL found.");
  if (req.get && req.data) { req.url += (req.url.includes("?") ? "&" : "?") + req.data; req.data = null; }
  if (!req.method) req.method = req.data != null || req.form.length ? "POST" : "GET";
  if (req.data != null && !req.headers.some(([k]) => /^content-type$/i.test(k))) req.headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
  if (req.user) req.headers.push(["Authorization", "Basic " + b64(req.user)]);
  return req;
}
const b64 = (s) => (typeof btoa === "function" ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s, "utf8").toString("base64"));
const jsStr = (s) => JSON.stringify(s);
export function toFetch(req) {
  const opts = [];
  if (req.method !== "GET") opts.push(`  method: ${jsStr(req.method)},`);
  const hs = req.headers.filter(([k]) => !(req.form.length && /^content-type$/i.test(k)));
  if (hs.length) opts.push("  headers: {\n" + hs.map(([k, v]) => `    ${jsStr(k)}: ${jsStr(v)},`).join("\n") + "\n  },");
  let pre = "";
  if (req.form.length) { pre = "const form = new FormData();\n" + req.form.map(([k, v]) => (v.startsWith("@") ? `form.append(${jsStr(k)}, fileInput.files[0]); // ${v.slice(1)}` : `form.append(${jsStr(k)}, ${jsStr(v)});`)).join("\n") + "\n\n"; opts.push("  body: form,"); }
  else if (req.data != null) {
    let body = jsStr(req.data);
    try { if (/json/i.test((req.headers.find(([k]) => /^content-type$/i.test(k)) || [])[1] || "")) body = `JSON.stringify(${JSON.stringify(JSON.parse(req.data), null, 2).replace(/\n/g, "\n  ")})`; } catch {}
    opts.push(`  body: ${body},`);
  }
  if (!req.follow) {/* fetch follows redirects by default */}
  return `${pre}const res = await fetch(${jsStr(req.url)}${opts.length ? ", {\n" + opts.join("\n") + "\n}" : ""});\nconst data = await res.text();`;
}
const pyStr = (s) => "'" + String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n") + "'";
export function toPython(req) {
  const lines = ["import requests", ""];
  const hs = req.headers.filter(([k]) => !/^authorization$/i.test(k) || !req.user).filter(([k]) => !(req.form.length && /^content-type$/i.test(k)));
  const args = [pyStr(req.url)];
  if (hs.length) { lines.push("headers = {", ...hs.map(([k, v]) => `    ${pyStr(k)}: ${pyStr(v)},`), "}", ""); args.push("headers=headers"); }
  if (req.form.length) { lines.push("files = {", ...req.form.map(([k, v]) => (v.startsWith("@") ? `    ${pyStr(k)}: open(${pyStr(v.slice(1))}, 'rb'),` : `    ${pyStr(k)}: (None, ${pyStr(v)}),`)), "}", ""); args.push("files=files"); }
  else if (req.data != null) {
    let json = null;
    try { if (/json/i.test((req.headers.find(([k]) => /^content-type$/i.test(k)) || [])[1] || "")) json = JSON.parse(req.data); } catch {}
    if (json !== null) { lines.push("json_data = " + JSON.stringify(json, null, 4).replace(/\btrue\b/g, "True").replace(/\bfalse\b/g, "False").replace(/\bnull\b/g, "None"), ""); args.push("json=json_data"); }
    else { lines.push(`data = ${pyStr(req.data)}`, ""); args.push("data=data"); }
  }
  if (req.user) { const [u, ...p] = req.user.split(":"); args.push(`auth=(${pyStr(u)}, ${pyStr(p.join(":"))})`); }
  if (req.insecure) args.push("verify=False");
  lines.push(`response = requests.${req.method === "GET" || req.method === "POST" || req.method === "PUT" || req.method === "DELETE" || req.method === "PATCH" || req.method === "HEAD" ? req.method.toLowerCase() : "request"}(${req.method && !["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD"].includes(req.method) ? pyStr(req.method) + ", " : ""}${args.join(", ")})`, "print(response.status_code)", "print(response.text)");
  return lines.join("\n");
}
const shq = (s) => (/^[\w@%+=:,./-]+$/.test(s) ? s : "'" + String(s).replace(/'/g, "'\\''") + "'");
export function toCurl(req) {
  const parts = ["curl"];
  if (req.method && req.method !== "GET" && !(req.method === "POST" && (req.data != null || req.form.length))) parts.push("-X", req.method);
  parts.push(shq(req.url));
  for (const [k, v] of req.headers) if (!(req.user && /^authorization$/i.test(k)) && !(/^content-type$/i.test(k) && /x-www-form-urlencoded/.test(v))) parts.push("-H", shq(`${k}: ${v}`));
  if (req.user) parts.push("-u", shq(req.user));
  if (req.data != null) parts.push("--data-raw", shq(req.data));
  for (const [k, v] of req.form) parts.push("-F", shq(`${k}=${v}`));
  if (req.follow) parts.push("-L");
  if (req.compressed) parts.push("--compressed");
  return parts.join(" ");
}

/* ======================================================== git cheat sheet */
// [group, task, command]
export const GIT = [
  ["Start", "Start a repository here", "git init"], ["Start", "Copy a repository", "git clone <url>"], ["Start", "Set your name and email", "git config --global user.name \"Your Name\"\ngit config --global user.email you@example.com"],
  ["Everyday", "What changed?", "git status"], ["Everyday", "Stage a file", "git add <file>"], ["Everyday", "Stage everything", "git add -A"], ["Everyday", "Stage parts of a file", "git add -p <file>"],
  ["Everyday", "Commit staged changes", "git commit -m \"message\""], ["Everyday", "Show unstaged changes", "git diff"], ["Everyday", "Show staged changes", "git diff --staged"],
  ["Everyday", "History, one line each", "git log --oneline --graph --decorate"], ["Everyday", "Who changed each line", "git blame <file>"], ["Everyday", "Search all commits for text", "git log -S \"text\""],
  ["Branches", "List branches", "git branch -a"], ["Branches", "Create and switch to a branch", "git switch -c <branch>"], ["Branches", "Switch branch", "git switch <branch>"],
  ["Branches", "Merge a branch into this one", "git merge <branch>"], ["Branches", "Rebase onto main", "git rebase main"], ["Branches", "Delete a merged branch", "git branch -d <branch>"], ["Branches", "Rename this branch", "git branch -m <new-name>"],
  ["Remote", "Download and merge", "git pull"], ["Remote", "Download without merging", "git fetch --all --prune"], ["Remote", "Upload a new branch", "git push -u origin <branch>"], ["Remote", "Upload", "git push"],
  ["Remote", "See remotes", "git remote -v"], ["Remote", "Change the remote URL", "git remote set-url origin <url>"],
  ["Undo", "Fix the last commit message", "git commit --amend -m \"new message\""], ["Undo", "Add a forgotten file to the last commit", "git add <file>\ngit commit --amend --no-edit"],
  ["Undo", "Unstage a file", "git restore --staged <file>"], ["Undo", "Throw away changes to a file", "git restore <file>"], ["Undo", "Undo the last commit, keep the changes", "git reset --soft HEAD~1"],
  ["Undo", "Undo a pushed commit safely", "git revert <commit>"], ["Undo", "Find a lost commit", "git reflog"], ["Undo", "Remove untracked files (preview first!)", "git clean -n\ngit clean -fd"],
  ["Undo", "Stop tracking a file but keep it", "git rm --cached <file>"],
  ["Stash", "Put changes aside", "git stash push -m \"note\""], ["Stash", "List stashes", "git stash list"], ["Stash", "Bring them back", "git stash pop"],
  ["Tags", "Tag a release", "git tag -a v1.0.0 -m \"v1.0.0\""], ["Tags", "Push tags", "git push --tags"],
  ["Advanced", "Copy one commit here", "git cherry-pick <commit>"], ["Advanced", "Squash the last 3 commits", "git reset --soft HEAD~3\ngit commit -m \"combined\""], ["Advanced", "Find the commit that broke something", "git bisect start\ngit bisect bad\ngit bisect good <commit>"],
  ["Advanced", "Work on two branches at once", "git worktree add ../other <branch>"], ["Advanced", "Show a file from another branch", "git show <branch>:<path>"], ["Advanced", "Count commits per author", "git shortlog -sn"],
];

/* ====================================================== Conventional Commits */
export const COMMIT_TYPES = { feat: "A new feature", fix: "A bug fix", docs: "Documentation only", style: "Formatting, no code change", refactor: "Code change that neither fixes nor adds", perf: "Performance improvement", test: "Adding or fixing tests", build: "Build system or dependencies", ci: "CI configuration", chore: "Other changes", revert: "Reverts a commit" };
export function buildCommit({ type = "feat", scope = "", breaking = false, subject = "", body = "", breakingNote = "", issues = "" }) {
  let head = type + (scope.trim() ? `(${scope.trim()})` : "") + (breaking ? "!" : "") + ": " + subject.trim();
  const parts = [head];
  if (body.trim()) parts.push(wrap(body.trim(), 72));
  const foot = [];
  if (breaking && breakingNote.trim()) foot.push("BREAKING CHANGE: " + breakingNote.trim());
  for (const i of String(issues).split(/[\s,]+/).filter(Boolean)) foot.push("Refs: " + (/^\d+$/.test(i) ? "#" + i : i));
  if (foot.length) parts.push(foot.join("\n"));
  return parts.join("\n\n");
}
export function wrap(text, width = 72) {
  return String(text).split(/\n/).map((para) => {
    const words = para.split(/\s+/), lines = [];
    let cur = "";
    for (const w of words) { if (cur && (cur + " " + w).length > width) { lines.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; }
    if (cur) lines.push(cur);
    return lines.join("\n");
  }).join("\n");
}
export function checkCommit(msg) {
  const lines = String(msg).split(/\r?\n/), head = lines[0] || "", out = [];
  const m = /^(\w+)(\([^)]+\))?(!)?: (.+)$/.exec(head);
  if (!m) out.push({ level: "error", msg: 'First line should look like "type(scope): description".' });
  else {
    if (!COMMIT_TYPES[m[1]]) out.push({ level: "warn", msg: `"${m[1]}" isn't a standard type (${Object.keys(COMMIT_TYPES).join(", ")}).` });
    if (/\.$/.test(m[4])) out.push({ level: "info", msg: "Leave the full stop off the description." });
    if (/^[A-Z][a-z]/.test(m[4])) out.push({ level: "info", msg: "Start the description in lower case." });
    if (/^(added|fixed|changed|updated|removed|adds|fixes|changes|updates|removes)\b/i.test(m[4])) out.push({ level: "info", msg: 'Use the imperative: "add", "fix", not "added"/"fixes".' });
  }
  if (head.length > 72) out.push({ level: "warn", msg: `First line is ${head.length} characters; keep it to 72 or fewer (50 is ideal).` });
  if (lines.length > 1 && lines[1].trim()) out.push({ level: "error", msg: "Leave a blank line after the first line." });
  lines.slice(2).forEach((l, i) => { if (l.length > 100 && !/https?:\/\//.test(l)) out.push({ level: "info", msg: `Line ${i + 3} is long (${l.length}); wrap the body at 72.` }); });
  return out;
}

/* ============================================================= ASCII table */
const CTRL = ["NUL", "SOH", "STX", "ETX", "EOT", "ENQ", "ACK", "BEL", "BS", "HT", "LF", "VT", "FF", "CR", "SO", "SI", "DLE", "DC1", "DC2", "DC3", "DC4", "NAK", "SYN", "ETB", "CAN", "EM", "SUB", "ESC", "FS", "GS", "RS", "US"];
const CTRL_DESC = { 0: "Null", 7: "Bell", 8: "Backspace", 9: "Tab", 10: "Line feed (new line)", 11: "Vertical tab", 12: "Form feed", 13: "Carriage return", 27: "Escape", 127: "Delete" };
export function asciiTable() {
  return Array.from({ length: 128 }, (_, i) => ({
    dec: i, hex: i.toString(16).toUpperCase().padStart(2, "0"), oct: i.toString(8).padStart(3, "0"), bin: i.toString(2).padStart(8, "0"),
    char: i < 32 ? CTRL[i] : i === 127 ? "DEL" : i === 32 ? "Space" : String.fromCharCode(i),
    control: i < 32 || i === 127, desc: CTRL_DESC[i] || (i < 32 ? "Control" : ""), caret: i < 32 ? "^" + String.fromCharCode(i + 64) : i === 127 ? "^?" : "",
    html: i >= 32 && i < 127 ? "&#" + i + ";" : "",
  }));
}

/* ============================================================== redirects */
// lines: "from to [code]" → server config.
export function parseRedirects(text) {
  const out = [];
  String(text).split(/\r?\n/).forEach((l, i) => {
    const t = l.trim();
    if (!t || t.startsWith("#")) return;
    const p = t.split(/\s+/);
    if (p.length < 2) throw new Error(`Line ${i + 1}: needs "from to".`);
    const code = p[2] ? Number(p[2]) : 301;
    if (![301, 302, 307, 308, 410].includes(code)) throw new Error(`Line ${i + 1}: use 301, 302, 307, 308 or 410.`);
    out.push({ from: p[0], to: p[1], code });
  });
  return out;
}
export function redirectConfig(rules, target) {
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  switch (target) {
    case "nginx": return rules.map((r) => (r.code === 410 ? `location = ${r.from} { return 410; }` : `location = ${r.from} { return ${r.code} ${r.to}; }`)).join("\n");
    case "apache": return "RewriteEngine On\n" + rules.map((r) => (r.code === 410 ? `RewriteRule ^${reEsc(r.from.replace(/^\//, ""))}$ - [G,L]` : `RewriteRule ^${reEsc(r.from.replace(/^\//, ""))}$ ${r.to} [R=${r.code},L]`)).join("\n");
    case "netlify": return rules.map((r) => `${r.from}  ${r.to}  ${r.code}`).join("\n");
    case "caddy": return rules.map((r) => (r.code === 410 ? `respond ${r.from} 410` : `redir ${r.from} ${r.to} ${r.code}`)).join("\n");
    case "vercel": return JSON.stringify({ redirects: rules.filter((r) => r.code !== 410).map((r) => ({ source: r.from, destination: r.to, permanent: r.code === 301 || r.code === 308 })) }, null, 2);
    case "html": return rules.map((r) => r.code === 410 ? `<!-- ${r.from}: gone (410) can't be done with a meta tag; delete the page or set it on the server -->` : `<!-- ${r.from} -->\n<meta http-equiv="refresh" content="0; url=${r.to}">\n<link rel="canonical" href="${r.to}">`).join("\n\n");
  }
  throw new Error("Unknown target");
}
