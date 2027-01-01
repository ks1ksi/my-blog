// "MySQL 메타데이터 락은 무엇일까" 글의 시간 순서 그래프.
// <mdl-graph case="wait|hold|inplace">글로 쓴 순서</mdl-graph>
// 자바스크립트가 없으면 태그 안에 적은 글이 그대로 보인다.
const P = ["p0", "p1", "p2", "…", "p31"];
const parts = (from, to) =>
  P.map((name, i) => {
    const w = (to - from) / P.length;
    return [from + i * w + 0.3, from + (i + 1) * w - 0.3, "job", name];
  });
// 막대: [시작, 끝, 종류, 글자]. 종류는 share(같이 잡는 락), x(X), wait(기다림), job(하는 일)
const CASES = {
  wait: {
    title: "트랜잭션 하나가 ALTER와 뒤의 SELECT를 막는 순서",
    lanes: [
      ["세션 A", "BEGIN; SELECT", [[4, 58, "share", "SR"]]],
      ["세션 B", "ALTER TABLE", [[10, 58, "share", "SU"], [58, 84, "x", "X"]]],
      ["", "B가 기다리는 락", [[20, 58, "wait", "X 기다림"]]],
      ["세션 C", "SELECT", [[34, 84, "wait", "SR 기다림"], [84, 94, "share", "SR"]]],
      ["세션 D", "SELECT", [[46, 84, "wait", "SR 기다림"], [84, 94, "share", "SR"]]],
    ],
    steps: [
      [4, "A의 SELECT가 끝났지만 커밋을 안 해서 SR을 계속 쥐고 있다."],
      [20, "B의 ALTER가 SU를 쥔 채로, X로 올리려고 A를 기다린다."],
      [34, "C와 D의 SELECT는 먼저 기다리던 B의 X 뒤에 선다."],
      [58, "A가 커밋하면 B가 X를 잡는다. C와 D는 아직 기다린다."],
      [84, "B가 X를 놓으면 C와 D가 실행된다."],
    ],
  },
  hold: {
    title: "INSTANT가 X를 쥐고 통계를 만드는 순서",
    lanes: [
      ["세션 B", "ALTER TABLE, INSTANT", [[1, 11, "share", "SU"], [11, 86, "x", "X"]]],
      ["", "B가 하는 일", [[18, 29, "job", "삭제"], [30, 41, "job", "커밋"], ...parts(42, 85)]],
      ["세션 C", "SELECT", [[32, 86, "wait", "SR 기다림"], [86, 95, "share", "SR"]]],
      ["세션 D", "SELECT", [[56, 86, "wait", "SR 기다림"], [86, 95, "share", "SR"]]],
    ],
    steps: [
      [11, "막는 트랜잭션이 없어서 B가 X를 바로 잡는다."],
      [18, "저장된 통계를 지우고 커밋한다."],
      [32, "C의 SELECT가 온다. B가 X를 쥐고 있어서 기다린다."],
      [42, "B가 테이블을 다시 연다. 통계가 없으니 파티션을 하나씩 돌며 새로 만든다."],
      [86, "마지막 파티션까지 끝나야 X를 놓고, C와 D가 실행된다."],
    ],
  },
  inplace: {
    title: "INPLACE로 재구축할 때 X를 두 번 잡는 순서",
    lanes: [
      ["세션 B", "ALTER TABLE, INPLACE", [[1, 9, "share", "SU"], [9, 19, "x", "X"], [19, 62, "share", "SU"], [62, 92, "x", "X"]]],
      ["", "B가 하는 일", [[9, 19, "job", "준비"], [20, 61, "job", "새 테이블 만들기"], [63, 91.5, "job", "반영, 통계"]]],
      ["세션 C", "SELECT, UPDATE", [[30, 37, "share", ""], [44, 51, "share", ""]]],
      ["세션 D", "SELECT", [[72, 92, "wait", "기다림"], [92, 99, "share", "SR"]]],
    ],
    steps: [
      [9, "준비하려고 X를 잠깐 잡는다."],
      [19, "SU로 낮추고 새 테이블을 만든다. 가장 오래 걸리는 부분이다."],
      [30, "그동안 C의 SELECT와 UPDATE는 기다리지 않는다."],
      [62, "다시 X를 잡고, 밀린 변경을 반영한 다음 파티션마다 통계를 만든다."],
      [72, "이때 온 D의 SELECT는 B가 끝날 때까지 기다린다."],
    ],
  },
};
const css = `
:host{display:block;margin:2rem 0;color:var(--color-text,#3c3d46);font-size:.9375rem;line-height:1.6}
*{box-sizing:border-box}
figure{margin:0;border:1px solid var(--color-border,#e8e8ed);border-radius:12px;background:var(--color-surface,#fff);padding:1rem}
figcaption{font-weight:600;color:var(--color-text-strong,#17171c)}
.key{display:flex;flex-wrap:wrap;gap:.25rem 1rem;margin:.25rem 0 .75rem;font-size:.8125rem;color:var(--color-muted,#62636d)}
.key span{display:flex;align-items:center;gap:.375rem}
.key i{width:1.25rem;height:.75rem;border-radius:3px}
.plot{position:relative;padding-top:1.625rem}
.lane{position:relative;padding-bottom:.625rem}
.name{display:table;position:relative;z-index:1;padding-right:.375rem;background:var(--color-surface,#fff);font-size:.8125rem;line-height:1.5;color:var(--color-muted,#62636d)}
.name b{color:var(--color-text-strong,#17171c);font-weight:600;margin-right:.375rem}
.track{position:relative;height:1.75rem;border-radius:5px;background:var(--color-surface-muted,#f3f3f6)}
.bar{position:absolute;z-index:1;top:0;bottom:0;border-radius:5px;overflow:hidden;white-space:nowrap;text-align:center;font-size:.75rem;line-height:1.625rem;border:1px solid transparent}
.share{background:var(--color-accent-active,#e4e2f8);border-color:var(--color-link-decoration,#a5a1e2);color:var(--color-text-strong,#17171c)}
.x{background:var(--color-accent,#5650c8);color:var(--color-bg,#fcfcfd);font-weight:600}
.wait{border:1px dashed var(--color-border-strong,#7d7e8a);background:repeating-linear-gradient(135deg,transparent 0 5px,var(--color-border,#e8e8ed) 5px 7px),var(--color-surface,#fff);color:var(--color-text-strong,#17171c)}
.wait em{font-style:normal;background:var(--color-surface,#fff);padding:0 .25rem;border-radius:3px}
.job{background:var(--color-surface,#fff);border-color:var(--color-border-strong,#7d7e8a);color:var(--color-text,#3c3d46)}
.mark{position:absolute;top:0;bottom:0;width:0;border-left:1px solid var(--color-border-strong,#7d7e8a);opacity:.45}
.mark b{position:absolute;top:0;left:0;transform:translateX(-50%);width:1.25rem;height:1.25rem;border-radius:50%;font-size:.75rem;line-height:1.25rem;text-align:center;background:var(--color-surface-muted,#f3f3f6);color:var(--color-text-strong,#17171c)}
.mark.on{opacity:1;border-color:var(--color-accent,#5650c8)}
.mark.on b{background:var(--color-accent,#5650c8);color:var(--color-bg,#fcfcfd)}
.veil{position:absolute;z-index:2;top:1.625rem;right:0;bottom:0;background:var(--color-surface,#fff);opacity:.86;transition:left .5s ease}
ol{list-style:none;margin:.75rem 0 .75rem;padding:0}
li{display:grid;grid-template-columns:1.25rem 1fr;gap:.5rem;padding:.25rem .5rem;border-radius:6px}
li::before{content:attr(data-n);font-size:.8125rem;line-height:1.5rem;text-align:center;color:var(--color-muted,#62636d)}
li[aria-current]{background:var(--color-accent-subtle,#eeedfb);color:var(--color-text-strong,#17171c)}
.row{display:flex;flex-wrap:wrap;gap:.5rem}
button{font:inherit;min-height:44px;padding:.375rem .875rem;border-radius:8px;border:1px solid var(--color-border-strong,#7d7e8a);background:transparent;color:var(--color-text-strong,#17171c);cursor:pointer;touch-action:manipulation}
.play{display:inline-grid;place-items:center}
.play span{grid-area:1/1}
.play .halt,.play.on .go{visibility:hidden}
.play.on .halt{visibility:visible}
button:focus-visible{outline:2px solid var(--color-focus,#5650c8);outline-offset:2px}
button[aria-disabled=true]{opacity:.45;cursor:not-allowed}
@media(max-width:360px){.job{font-size:.6875rem}}
@media(hover:hover){button:not([aria-disabled=true]):hover{background:var(--color-accent-subtle,#eeedfb)}}
@media(prefers-reduced-motion:reduce){.veil{transition:none}}
`;
const el = (tag, className = "", ...kids) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...kids);
  return node;
};

class MdlTimeline extends HTMLElement {
  connectedCallback() {
    const data = CASES[this.getAttribute("case")];
    if (!data || this.shadowRoot) return;
    this.steps = data.steps;
    const root = this.attachShadow({ mode: "open" });
    const style = el("style");
    style.textContent = css;
    const plot = el("div", "plot");
    for (const [who, what, bars] of data.lanes) {
      const track = el("div", "track");
      for (const [from, to, kind, text] of bars) {
        const bar = el("div", `bar ${kind}`, kind === "wait" ? el("em", "", text) : text);
        bar.style.left = `${from}%`;
        bar.style.width = `${to - from}%`;
        track.append(bar);
      }
      const name = el("span", "name");
      if (who) name.append(el("b", "", who));
      name.append(what);
      plot.append(el("div", "lane", name, track));
    }
    this.veil = el("div", "veil");
    plot.append(this.veil);
    this.marks = data.steps.map(([at], i) => {
      const mark = el("div", "mark", el("b", "", String(i + 1)));
      mark.style.left = `${at}%`;
      plot.append(mark);
      return mark;
    });
    // 같은 내용이 아래 목록에 글로 있다.
    plot.setAttribute("aria-hidden", "true");
    this.items = data.steps.map(([, text], i) => {
      const li = el("li", "", text);
      li.dataset.n = i + 1;
      return li;
    });
    const button = (text, run) => {
      const b = el("button", "", text);
      b.type = "button";
      b.onclick = () => b.getAttribute("aria-disabled") !== "true" && run();
      return b;
    };
    // 두 글자를 같은 칸에 겹쳐 둬서, 바뀌어도 버튼 크기와 옆 버튼 위치가 그대로다.
    this.play = button("", () => (this.timer ? this.stop() : this.start()));
    this.play.className = "play";
    this.play.append(el("span", "go", "순서대로 보기"), el("span", "halt", "멈추기"));
    this.prev = button("이전", () => this.go(this.at === null ? this.steps.length - 2 : this.at - 1));
    this.next = button("다음", () => this.go(this.at === null ? 0 : this.at + 1));
    const key = el("div", "key");
    for (const [kind, text] of [["share", "같이 잡을 수 있는 락"], ["x", "X"], ["wait", "기다림"]])
      key.append(el("span", "", el("i", kind), text));
    key.append("막대 길이는 실제 시간 비율이 아니다");
    root.append(
      style,
      el("figure", "", el("figcaption", "", data.title), key, plot, el("ol", "", ...this.items), el("div", "row", this.play, this.prev, this.next)),
    );
    this.show(null);
  }
  disconnectedCallback() {
    clearInterval(this.timer);
    this.timer = 0;
  }
  start() {
    this.show(0);
    this.timer = setInterval(() => {
      if (this.at === this.steps.length - 1) this.stop();
      else this.show(this.at + 1);
    }, 2200);
    this.play.classList.add("on");
  }
  stop() {
    clearInterval(this.timer);
    this.timer = 0;
    this.play.classList.remove("on");
  }
  go(i) {
    this.stop();
    this.show(i);
  }
  // null이면 전체를 보여 준다. 처음에는 전체가 보인다.
  show(i) {
    this.at = i;
    const last = this.steps.length - 1;
    const until = i === null || i === last ? 100 : this.steps[i + 1][0];
    this.veil.style.left = `${until}%`;
    this.marks.forEach((m, n) => m.classList.toggle("on", n === i));
    this.items.forEach((li, n) => (n === i ? li.setAttribute("aria-current", "step") : li.removeAttribute("aria-current")));
    this.prev.setAttribute("aria-disabled", String(i === 0));
    this.next.setAttribute("aria-disabled", String(i === last));
  }
}
if (!customElements.get("mdl-graph")) customElements.define("mdl-graph", MdlTimeline);

// 통계 행 수를 약 1ms마다 조회한 기록. [ALTER 시작 후 ms, 남은 행 수, X를 쥐고 있었나]
const ROWS = [
  [0, 32, 0], [1, 32, 0], [1.9, 32, 0], [2.9, 29, 1], [3.9, 22, 1], [4.9, 13, 1], [5.9, 5, 1], [6.8, 0, 1],
  [7.8, 0, 1], [8.8, 0, 1], [9.7, 0, 1], [10.7, 0, 1], [11.6, 0, 1], [12.6, 2, 1], [13.6, 3, 1], [14.5, 5, 1],
  [15.5, 7, 1], [16.4, 9, 1], [17.4, 11, 1], [18.3, 12, 1], [19.2, 14, 1], [20.2, 16, 1], [21.1, 18, 1],
  [22, 20, 1], [23, 21, 1], [23.9, 23, 1], [24.8, 25, 1], [25.7, 27, 1], [26.6, 28, 1], [27.6, 30, 1], [28.5, 32, 0],
];
const rowsCss = `
.chart{position:relative;height:11rem;margin:.5rem 0 1.5rem 1.75rem;border-bottom:1px solid var(--color-border-strong,#7d7e8a)}
.col{position:absolute;bottom:0;width:2.5%;min-height:2px;border-radius:2px 2px 0 0}
.y{position:absolute;white-space:nowrap;right:100%;padding-right:.375rem;transform:translateY(50%);font-size:.75rem;line-height:1;color:var(--color-muted,#62636d)}
.grid{position:absolute;left:0;right:0;border-top:1px solid var(--color-border,#e8e8ed)}
.tick{position:absolute;top:100%;padding-top:.25rem;transform:translateX(-50%);font-size:.75rem;white-space:nowrap;color:var(--color-muted,#62636d)}
.free{background:var(--color-accent-active,#e4e2f8);border:1px solid var(--color-link-decoration,#a5a1e2)}
.note{position:absolute;font-size:.8125rem;transform:translateX(-50%);white-space:nowrap;color:var(--color-text-strong,#17171c)}
`;
class MdlRows extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: "open" });
    const style = el("style");
    style.textContent = css + rowsCss;
    const chart = el("div", "chart");
    const x = (ms) => (ms / 29.5) * 100;
    for (const n of [16, 32]) {
      const line = el("div", "grid");
      const label = el("span", "y", String(n));
      line.style.bottom = label.style.bottom = `${(n / 36) * 100}%`;
      chart.append(line, label);
    }
    for (const [ms, n, held] of ROWS) {
      const col = el("div", held ? "col x" : "col free");
      col.style.left = `${x(ms)}%`;
      col.style.height = `${(n / 36) * 100}%`;
      chart.append(col);
    }
    for (const ms of [0, 10, 20]) {
      const tick = el("span", "tick", ms ? `${ms}ms` : "0");
      tick.style.left = `${x(ms) + 1.25}%`;
      chart.append(tick);
    }
    const note = el("span", "note", "모두 지워짐");
    note.style.left = `${x(9.2) + 1.25}%`;
    note.style.bottom = "24%";
    chart.append(note);
    chart.setAttribute("role", "img");
    chart.setAttribute("aria-label", "ALTER가 X를 잡은 뒤 통계가 32행에서 0행까지 줄고, 12.6ms부터 하나씩 늘어 27.6ms에 30행이 된다. 28.5ms에는 X가 풀려 있고 32행이다.");
    const key = el("div", "key");
    for (const [kind, text] of [["free", "X를 쥐기 전과 놓은 뒤"], ["x", "X를 쥔 동안"]]) key.append(el("span", "", el("i", kind), text));
    root.append(style, el("figure", "", el("figcaption", "", "ALTER가 실행되는 동안 남아 있던 통계 행 수"), key, chart));
  }
}
if (!customElements.get("mdl-rows")) customElements.define("mdl-rows", MdlRows);

// <mdl-scope>: 쿼리를 고르면 로우 락과 MDL이 어디에 걸리는지 보여 준다. 8.4.7에서 metadata_locks, data_locks로 확인했다.
// others는 다른 세션이 실행하는 [SELECT, UPDATE id=1, UPDATE id=2, ALTER]의 결과. ""이면 바로 실행된다.
const SCOPES = [
  { tab: "SELECT", sql: ["SELECT * FROM orders WHERE id = 1"], others: ["", "", "", "MDL"] },
  {
    tab: "FOR UPDATE, UPDATE",
    sql: ["SELECT * FROM orders WHERE id = 1 FOR UPDATE", "UPDATE orders SET ... WHERE id = 1"],
    row: true,
    others: ["", "로우 락", "", "MDL"],
  },
  { tab: "ALTER TABLE", sql: ["ALTER TABLE orders ADD COLUMN ..."], x: true, others: ["MDL", "MDL", "MDL", "MDL"] },
];
const OTHERS = ["SELECT", "UPDATE ... WHERE id = 1", "UPDATE ... WHERE id = 2", "ALTER TABLE"];
const scopeCss = `
.tabs{display:flex;flex-wrap:wrap;gap:.5rem;margin:.75rem 0}
.tabs button[aria-pressed=true]{background:var(--color-accent-subtle,#eeedfb);border-color:var(--color-accent,#5650c8);box-shadow:inset 0 0 0 1px var(--color-accent,#5650c8)}
.stack{display:grid}
.stack>*{grid-area:1/1;visibility:hidden}
.stack>.on{visibility:visible}
code{font-family:var(--font-mono,ui-monospace,monospace);font-size:.8125rem;color:var(--color-text-strong,#17171c)}
.sql code{display:block;overflow-wrap:anywhere}
.table{margin:.75rem 0 1rem;padding:.625rem;border:2px solid var(--color-link-decoration,#a5a1e2);border-radius:10px;background:var(--color-accent-subtle,#eeedfb)}
.table.held{border-color:var(--color-accent,#5650c8)}
.line{display:flex;justify-content:space-between;align-items:center;gap:.5rem;min-height:1.75rem;color:var(--color-text-strong,#17171c)}
.line b{font-weight:600}
.rec{margin-top:.375rem;padding:.25rem .625rem;border:2px solid var(--color-border,#e8e8ed);border-radius:6px;background:var(--color-surface,#fff)}
.rec.locked{border-color:var(--color-text-strong,#17171c)}
.tag{padding:.125rem .5rem;border:1px solid transparent;border-radius:5px;font-size:.75rem;line-height:1.25rem;white-space:nowrap;text-align:center}
.rowlock{background:var(--color-text-strong,#17171c);color:var(--color-bg,#fcfcfd);font-weight:600;visibility:hidden}
.locked .rowlock{visibility:visible}
dl{margin:.25rem 0 0}
dl .line{padding:.25rem 0;border-top:1px solid var(--color-border,#e8e8ed)}
dt,dd{margin:0}
dd{text-align:right;white-space:nowrap}
dd .on.stop{font-weight:600}
`;
class MdlScope extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: "open" });
    const style = el("style");
    style.textContent = css + scopeCss;
    // 상태마다 글을 같은 칸에 겹쳐 둬서, 쿼리를 바꿔도 그림 크기가 그대로다.
    const stacks = [];
    const stack = (className, make) => {
      const box = el("div", `stack ${className}`, ...SCOPES.map(make));
      stacks.push(box);
      return box;
    };
    const table = el(
      "div",
      "table",
      el("div", "line", el("b", "", "orders 테이블"), stack("", (s) => el("span", s.x ? "tag x" : "tag share", s.x ? "혼자만 잡는 MDL" : "같이 잡는 MDL"))),
    );
    const rows = [1, 2, 3].map((id) => el("div", "line rec", el("code", "", `id = ${id}`), el("span", "tag rowlock", "로우 락")));
    table.append(...rows);
    const list = el(
      "dl",
      "",
      ...OTHERS.map((q, i) =>
        el("div", "line", el("dt", "", el("code", "", q)), el("dd", "", stack("", (s) => (s.others[i] ? el("span", "stop", `${s.others[i]} 때문에 기다린다`) : el("span", "", "실행된다"))))),
      ),
    );
    const tabs = SCOPES.map((s, n) => {
      const b = el("button", "", s.tab);
      b.type = "button";
      b.onclick = () => show(n);
      return b;
    });
    const show = (n) => {
      tabs.forEach((b, i) => b.setAttribute("aria-pressed", String(i === n)));
      for (const box of stacks) [...box.children].forEach((kid, i) => kid.classList.toggle("on", i === n));
      table.classList.toggle("held", Boolean(SCOPES[n].x));
      rows[0].classList.toggle("locked", Boolean(SCOPES[n].row));
    };
    root.append(
      style,
      el("figure", "", el("figcaption", "", "쿼리가 락을 잡는 범위"), el("div", "tabs", ...tabs), stack("sql", (s) => el("div", "", ...s.sql.map((q) => el("code", "", q)))), table, el("b", "", "그동안 다른 세션에서 실행하면"), list),
    );
    show(1);
  }
}
if (!customElements.get("mdl-scope")) customElements.define("mdl-scope", MdlScope);
