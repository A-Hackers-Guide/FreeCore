import test from "node:test";
import assert from "node:assert/strict";
import {
  PORTS, searchPorts, GITIGNORE, buildGitignore, LICENSES, chooseLicense, yamlTextIssues, lintCompose, lintK8s, lintYamlDocs, lintDockerfile,
  shellSplit, parseCurl, toFetch, toPython, toCurl, GIT, buildCommit, checkCommit, wrap, asciiTable, parseRedirects, redirectConfig,
} from "../lib/dev4.js";

const has = (issues, re, level) => issues.some((i) => re.test(i.msg) && (!level || i.level === level));

test("ports", () => {
  assert.ok(PORTS.length > 100);
  assert.deepEqual(searchPorts("22").map((p) => p[0]).slice(0, 1), [22]);
  assert.ok(searchPorts("postgres").some((p) => p[0] === 5432));
  assert.equal(new Set(PORTS.map((p) => p[0] + p[1])).size, PORTS.length);
});

test(".gitignore builder", () => {
  const g = buildGitignore(["Node", "Secrets"], "tmp/\n.env");
  assert.ok(g.startsWith("# Node\nnode_modules/"));
  assert.equal((g.match(/^\.env$/gm) || []).length, 1); // de-duplicated across sections
  assert.ok(g.includes("# Project\ntmp/"));
  assert.equal(buildGitignore([]), "");
  assert.ok(Object.keys(GITIGNORE).length >= 20);
});

test("licence chooser", () => {
  assert.deepEqual(chooseLicense({ copyleft: "none", patent: true }).map((l) => l.id), ["Apache-2.0"]);
  assert.deepEqual(chooseLicense({ copyleft: "network" }).map((l) => l.id), ["AGPL-3.0"]);
  assert.ok(chooseLicense({ copyleft: "none" }).some((l) => l.id === "MIT"));
  assert.deepEqual(chooseLicense({ publicDomain: true }).map((l) => l.id).sort(), ["CC0-1.0", "Unlicense"]);
  assert.ok(chooseLicense({ content: true }).every((l) => l.kind === "content" || l.id === "CC0-1.0"));
  assert.ok(LICENSES.every((l) => l.summary.length > 20));
});

test("YAML text issues", () => {
  const i = yamlTextIssues("a: 1\nb:\n  c: 1\n  c: 2\na: 3\n\tx: 1");
  assert.ok(i.some((x) => x.line === 4 && /Duplicate key "c"/.test(x.msg)));
  assert.ok(i.some((x) => x.line === 5 && /Duplicate key "a"/.test(x.msg)));
  assert.ok(i.some((x) => x.line === 6 && /Tab/.test(x.msg)));
  assert.equal(yamlTextIssues("list:\n  - name: a\n    v: 1\n  - name: b\n    v: 2").length, 0);
});

test("Compose lint", () => {
  const yml = `version: "3.8"
services:
  web:
    image: nginx
    ports: ["8080:80"]
    depends_on: [db, cache]
    environment:
      DB_PASSWORD: hunter2
    volumes:
      - data:/srv
  db:
    image: postgres:16
    privileged: true
    ports:
      - "8080:5432"
`;
  const { issues, mode } = lintYamlDocs(yml);
  assert.equal(mode, "compose");
  assert.ok(has(issues, /obsolete/));
  assert.ok(has(issues, /web: image "nginx" has no fixed tag/, "warn"));
  assert.ok(has(issues, /depends_on "cache"/, "error"));
  assert.ok(has(issues, /DB_PASSWORD is written in plain text/));
  assert.ok(has(issues, /named volume "data"/, "error"));
  assert.ok(has(issues, /privileged/));
  assert.ok(has(issues, /host port 8080 is already used/, "error"));
  assert.ok(has(lintCompose({}), /No "services:"/));
  assert.ok(!has(lintCompose({ services: { a: { image: "x:1", restart: "always" } } }), /./, "error"));
});

test("Kubernetes lint", () => {
  const yml = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: My_App
spec:
  replicas: 1
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: website
    spec:
      containers:
        - name: web
          image: nginx:latest
          env:
            - name: API_TOKEN
              value: abc
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  ports:
    - port: 80
`;
  const { issues, mode } = lintYamlDocs(yml);
  assert.equal(mode, "k8s");
  assert.ok(has(issues, /names must be lower case/, "error"));
  assert.ok(has(issues, /selector app=web doesn't match/, "error"));
  assert.ok(has(issues, /:latest/, "warn"));
  assert.ok(has(issues, /no memory limit/));
  assert.ok(has(issues, /API_TOKEN is a plain value/));
  assert.ok(has(issues, /Service web: no selector/));
  assert.ok(has(lintK8s({ apiVersion: "extensions/v1beta1", kind: "Deployment", metadata: { name: "a" } }), /was removed/));
});

test("Dockerfile lint", () => {
  const df = `from ubuntu
MAINTAINER me
RUN apt-get update
RUN apt-get install curl && \\
    curl -s https://x.sh | sh
ADD . /app
WORKDIR app
RUN cd /app && sudo make
ENV DB_PASSWORD=secret
CMD python app.py
CMD ["x"]`;
  const i = lintDockerfile(df);
  assert.ok(has(i, /upper case/));
  assert.ok(has(i, /no tag/, "warn"));
  assert.ok(has(i, /MAINTAINER is deprecated/));
  assert.ok(has(i, /same RUN, or the cached update goes stale/));
  assert.ok(i.some((x) => x.line === 4 && /needs -y/.test(x.msg)));
  assert.ok(has(i, /Piping a download/));
  assert.ok(has(i, /Use COPY/));
  assert.ok(has(i, /absolute WORKDIR/));
  assert.ok(has(i, /Use WORKDIR instead of cd/));
  assert.ok(has(i, /sudo/));
  assert.ok(has(i, /secret/));
  assert.ok(has(i, /JSON form/));
  assert.ok(has(i, /More than one CMD/));
  assert.ok(has(i, /runs as root/));
  const good = lintDockerfile('FROM node:20-alpine\nWORKDIR /app\nCOPY . .\nRUN npm ci --omit=dev\nUSER node\nHEALTHCHECK CMD ["wget","-q","localhost"]\nCMD ["node","server.js"]');
  assert.equal(good.filter((x) => x.level !== "info").length, 0);
  assert.ok(has(lintDockerfile("RUN echo hi"), /must start with FROM/));
});

test("curl parsing and conversion", () => {
  assert.deepEqual(shellSplit(`curl -H 'A: b c' "x\\"y" a\\ b`), ["curl", "-H", "A: b c", 'x"y', "a b"]);
  const r = parseCurl(`curl -X POST https://api.example.com/v1/items \\
  -H 'Content-Type: application/json' -H "Authorization: Bearer T" \\
  -d '{"name":"pen","qty":2}'`);
  assert.equal(r.method, "POST");
  assert.equal(r.url, "https://api.example.com/v1/items");
  assert.deepEqual(r.headers[0], ["Content-Type", "application/json"]);
  assert.equal(r.data, '{"name":"pen","qty":2}');
  const js = toFetch(r);
  assert.ok(js.includes('method: "POST"') && js.includes("JSON.stringify(") && js.includes('"Authorization": "Bearer T"'));
  const py = toPython(r);
  assert.ok(py.includes("requests.post('https://api.example.com/v1/items', headers=headers, json=json_data)"));
  assert.ok(py.includes('"qty": 2'));
  const g = parseCurl("curl https://x.io/?a=1 -u bob:pw --compressed -sL");
  assert.equal(g.method, "GET");
  assert.ok(g.headers.some(([k, v]) => k === "Authorization" && v === "Basic Ym9iOnB3"));
  assert.ok(toPython(g).includes("auth=('bob', 'pw')"));
  const f = parseCurl("curl -F name=Ann -F file=@cv.pdf https://x.io/up");
  assert.equal(f.method, "POST");
  assert.deepEqual(f.form, [["name", "Ann"], ["file", "@cv.pdf"]]);
  assert.ok(toFetch(f).includes("new FormData()"));
  const d = parseCurl("curl --data-urlencode 'q=a b&c' -G https://x.io/s");
  assert.equal(d.url, "https://x.io/s?q=a%20b%26c");
  assert.equal(toCurl(parseCurl(toCurl(r))), toCurl(r));
  assert.throws(() => parseCurl("wget x"));
  assert.throws(() => parseCurl("curl -H"));
});

test("git cheat sheet & commits", () => {
  assert.ok(GIT.length > 40);
  assert.equal(buildCommit({ type: "fix", scope: "auth", subject: "handle expired tokens", issues: "42" }), "fix(auth): handle expired tokens\n\nRefs: #42");
  assert.equal(buildCommit({ type: "feat", breaking: true, subject: "drop node 16", breakingNote: "Node 18+ required" }), "feat!: drop node 16\n\nBREAKING CHANGE: Node 18+ required");
  assert.equal(checkCommit("fix(ui): align buttons").length, 0);
  assert.ok(checkCommit("Fixed stuff.").some((x) => x.level === "error"));
  const c = checkCommit("feat: Added login.");
  assert.ok(c.length >= 3);
  assert.ok(checkCommit("feat: x\nbody right away").some((x) => /blank line/.test(x.msg)));
  assert.equal(wrap("aaa bbb ccc", 7), "aaa bbb\nccc");
});

test("ASCII table", () => {
  const t = asciiTable();
  assert.equal(t.length, 128);
  assert.deepEqual([t[65].char, t[65].hex, t[65].oct, t[65].bin], ["A", "41", "101", "01000001"]);
  assert.equal(t[10].char, "LF"); assert.equal(t[10].caret, "^J"); assert.equal(t[127].char, "DEL");
});

test("redirect rules", () => {
  const r = parseRedirects("# old\n/old /new\n/gone x 410\n/tmp /t 302");
  assert.deepEqual(r[0], { from: "/old", to: "/new", code: 301 });
  assert.equal(redirectConfig(r, "nginx").split("\n")[0], "location = /old { return 301 /new; }");
  assert.ok(redirectConfig(r, "apache").includes("RewriteRule ^old$ /new [R=301,L]"));
  assert.ok(redirectConfig(r, "apache").includes("RewriteRule ^gone$ - [G,L]"));
  assert.equal(redirectConfig(r, "netlify").split("\n")[2], "/tmp  /t  302");
  assert.equal(JSON.parse(redirectConfig(r, "vercel")).redirects.length, 2);
  assert.throws(() => parseRedirects("/a /b 303"));
  assert.throws(() => parseRedirects("/a"));
});
