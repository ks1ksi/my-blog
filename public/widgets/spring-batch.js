// "스프링 배치 6의 멀티스레드 스텝" 글의 그림.
// <batch-flow>글로 쓴 순서</batch-flow>: 5와 6이 같은 일을 하는 모습을 같은 시간축에 놓고 보여 준다.
// <batch-calc>표</batch-calc>: read, process, write 시간을 바꿔 가며 방식별 시간을 계산한다.
// 자바스크립트가 없으면 태그 안에 적은 내용이 그대로 보인다.

// ---- 계산 ----
// 아이템 n개, 청크 c, 워커 t개. 아이템당 read r, process p, write w(ms).
// 커밋, 락 경합, 커넥션 대기, 스레드 전환은 넣지 않는다.
// 반환: [{ name, total, lanes: [[라벨, [[시작, 끝, 종류], ...]], ...] }]
export function simulate({ n = 64, c, t, r, p, w }) {
  const sizes = (count) => Array.from({ length: Math.ceil(count / c) }, (_, i) => Math.min(c, count - i * c));
  const free = (times) => times.indexOf(Math.min(...times));
  const lanes = (prefix, count) => Array.from({ length: count }, (_, i) => [`${prefix}${i + 1}`, []]);
  const end = (all) => Math.max(...all.flatMap(([, bars]) => bars.map((b) => b[1])));
  const result = (name, all) => ({ name, total: end(all), lanes: all });
  // 청크를 처음부터 끝까지 한 스레드가 맡는다
  const serial = (bars, at, k) => {
    bars.push([at, at + k * r, "read"], [at + k * r, at + k * (r + p), "process"], [at + k * (r + p), at + k * (r + p + w), "write"]);
    return at + k * (r + p + w);
  };

  const single = [["step", []]];
  sizes(n).reduce((at, k) => serial(single[0][1], at, k), 0);

  // 5: 워커마다 청크 하나. reader는 하나라 read는 한 번에 한 스레드만 한다.
  const v5 = lanes("w", t);
  const v5Free = Array(t).fill(0);
  let reader = 0;
  for (const k of sizes(n)) {
    const i = free(v5Free);
    const at = Math.max(v5Free[i], reader);
    reader = at + k * r;
    v5Free[i] = serial(v5[i][1], at, k);
  }

  // 읽는 대로 워커에 넘기고 전부 끝날 때까지 기다린다
  const fanOut = (step, workers, at, k) => {
    const times = Array(t).fill(at);
    step.push([at, at + k * r, "read"]);
    for (let j = 1; j <= k; j++) {
      const i = free(times);
      const from = Math.max(times[i], at + j * r);
      times[i] = from + p;
      workers[i][1].push([from, from + p, "process"]);
    }
    return Math.max(at + k * r, ...times);
  };
  // 6: 스텝 스레드가 읽고, process만 워커에서 하고, 다시 스텝 스레드가 쓴다
  const v6 = [["step", []], ...lanes("w", t)];
  sizes(n).reduce((at, k) => {
    const done = fanOut(v6[0][1], v6.slice(1), at, k);
    v6[0][1].push([done, done + k * w, "write"]);
    return done + k * w;
  }, 0);

  // 로컬 청킹: 스텝 스레드는 읽기만 하고 청크를 통째로 넘긴다
  const local = [["step", []], ...lanes("w", t)];
  const localFree = Array(t).fill(0);
  sizes(n).reduce((at, k) => {
    const read = at + k * r;
    local[0][1].push([at, read, "read"]);
    const i = free(localFree);
    const from = Math.max(localFree[i], read);
    local[i + 1][1].push([from, from + k * p, "process"], [from + k * p, from + k * (p + w), "write"]);
    localFree[i] = from + k * (p + w);
    return read;
  }, 0);

  // 파티셔닝: reader까지 나눠서 각자 끝까지 한다
  const partition = lanes("p", t);
  partition.forEach(([, bars], i) => {
    const count = Math.floor((n * (i + 1)) / t) - Math.floor((n * i) / t);
    sizes(count).reduce((at, k) => serial(bars, at, k), 0);
  });

  return [
    result("스레드 하나", single),
    result("5 멀티스레드 스텝", v5),
    result("6 멀티스레드 스텝", v6),
    result("6 로컬 청킹", local),
    result("6 파티셔닝", partition),
  ];
}

// ---- 그림 ----
const css = `
:host{display:block;margin:2rem 0;color:var(--color-text,#3c3d46);font-size:.9375rem;line-height:1.6}
*{box-sizing:border-box}
figure{margin:0;border:1px solid var(--color-border,#e8e8ed);border-radius:12px;background:var(--color-surface,#fff);padding:1rem}
figcaption{font-weight:600;color:var(--color-text-strong,#17171c)}
.key{display:flex;flex-wrap:wrap;gap:.25rem 1rem;margin:.25rem 0 .75rem;font-size:.8125rem;color:var(--color-muted,#62636d)}
.key span{display:flex;align-items:center;gap:.375rem}
.key i{width:1.25rem;height:.75rem;border-radius:3px}
.read{background:var(--color-link-decoration,#a5a1e2);color:var(--color-text-strong,#17171c)}
.process{background:color-mix(in srgb,var(--color-border-strong,#7d7e8a) 70%,var(--color-text-strong,#17171c));color:var(--color-bg,#fcfcfd)}
.write{background:var(--color-accent,#5650c8);color:var(--color-bg,#fcfcfd);font-weight:600}
.wait{border:1px dashed var(--color-border-strong,#7d7e8a);background:repeating-linear-gradient(135deg,transparent 0 5px,var(--color-border,#e8e8ed) 5px 7px),var(--color-surface,#fff);color:var(--color-text-strong,#17171c)}
button{font:inherit;min-height:44px;padding:.375rem .875rem;border-radius:8px;border:1px solid var(--color-border-strong,#7d7e8a);background:transparent;color:var(--color-text-strong,#17171c);cursor:pointer;touch-action:manipulation}
button:focus-visible,input:focus-visible{outline:2px solid var(--color-focus,#5650c8);outline-offset:2px}
button[aria-disabled=true]{opacity:.45;cursor:not-allowed}
button[aria-pressed=true]{background:var(--color-accent-subtle,#eeedfb);border-color:var(--color-accent,#5650c8);box-shadow:inset 0 0 0 1px var(--color-accent,#5650c8)}
.row{display:flex;flex-wrap:wrap;gap:.5rem}
@media(hover:hover){button:not([aria-disabled=true]):hover{background:var(--color-accent-subtle,#eeedfb)}}
`;
const playCss = `
.play{display:inline-grid;place-items:center}
.play span{grid-area:1/1}
.play .halt,.play.on .go{visibility:hidden}
.play.on .halt{visibility:visible}
`;
const el = (tag, className = "", ...kids) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...kids);
  return node;
};
const legend = (kinds, note) => {
  const key = el("div", "key");
  for (const [kind, text] of kinds) key.append(el("span", "", el("i", kind), text));
  key.append(note);
  return key;
};
const Base = globalThis.HTMLElement ?? class {};

// 5와 6에 같은 일을 시킨다: 아이템 9개, 청크 3, 워커 3개, 아이템당 read 1, process 2, write 2.
// 시각은 simulate()와 같은 규칙으로 계산한 값이다. 막대: [시작, 끝, 종류, 글자], tx: 트랜잭션이 열린 구간
const END = 33;
const FLOW = [
  ["스프링 배치 5", "워커마다 청크 하나", [0, 1, 2].map((k) => {
    const at = k * 3;
    return [`w${k + 1}`, [[0, at, "wait", ""], [at, at + 3, "read", "read"], [at + 3, at + 9, "process", "process"], [at + 9, at + 15, "write", "write"]], [[0, at + 15]]];
  })],
  ["스프링 배치 6", "process만 나눠서", [
    ["스텝", [0, 11, 22].flatMap((at) => [[at, at + 3, "read", "read"], [at + 3, at + 5, "wait", ""], [at + 5, at + 11, "write", "write"]]), [0, 11, 22].map((at) => [at, at + 11])],
    ...[0, 1, 2].map((i) => [`w${i + 1}`, [0, 1, 2].map((k) => [k * 11 + i + 1, k * 11 + i + 3, "process", String(k * 3 + i + 1)]), []]),
  ]],
];
// [시각, 5에서 일어나는 일, 6에서 일어나는 일]
const FLOW_STEPS = [
  [1.5, "워커마다 트랜잭션을 연다. w1이 읽는 동안 w2와 w3는 기다린다.", "스텝 스레드가 트랜잭션을 열고 읽는다. 먼저 읽은 아이템은 w1이 벌써 process하고 있다."],
  [4.5, "w1이 청크 1을 혼자 process한다. 그동안 w2가 읽는다.", "청크 1을 다 읽은 스텝 스레드가 마지막 process를 기다린다."],
  [13, "w1과 w2가 동시에 write한다.", "청크 1을 커밋하고 나서야 청크 2를 읽는다."],
  [21, "청크 3개가 다 끝났다.", "아직 청크 2를 write하고 있다. 워커는 할 일이 없다."],
  [33, "청크 3개에 21ms가 걸렸다.", "33ms가 걸렸다. write를 스텝 스레드 혼자 차례로 했다."],
];
const flowCss = `
.plot{position:relative;margin-left:2.25rem}
.group{margin:0 0 .25rem -2.25rem;position:relative;z-index:5;font-size:.8125rem;color:var(--color-muted,#62636d);background:var(--color-surface,#fff)}
.group b{margin-right:.5rem;font-size:.9375rem;color:var(--color-text-strong,#17171c)}
.lane+.group{margin-top:.5rem}
.lane{position:relative;padding-bottom:.375rem}
.name{position:absolute;left:-2.25rem;font-size:.8125rem;line-height:1.75rem;color:var(--color-text-strong,#17171c)}
.track{position:relative;height:2.125rem;border-radius:4px;background:var(--color-surface-muted,#f3f3f6)}
.bar{position:absolute;z-index:1;top:0;height:1.625rem;border-radius:4px;overflow:hidden;white-space:nowrap;text-align:center;font-size:.75rem;line-height:1.5rem}
.tx{position:absolute;z-index:1;bottom:0;height:.25rem;border-radius:2px;background:var(--color-text-strong,#17171c);border-right:2px solid var(--color-surface,#fff)}
.key .tx{position:static;height:.25rem}
.now{position:absolute;z-index:4;top:0;bottom:0;width:0;border-left:2px solid var(--color-text-strong,#17171c);transition:left .5s ease}
.veil{position:absolute;z-index:2;top:0;right:0;bottom:0;background:var(--color-surface,#fff);opacity:.82;transition:left .5s ease}
.now[hidden]{display:none}
.says{display:grid;margin:.5rem 0 .75rem}
.row{margin-bottom:.75rem}
.say{grid-area:1/1;visibility:hidden}
.say.on{visibility:visible}
.say p{display:grid;grid-template-columns:1.25rem 1fr;margin:0 0 .25rem}
.count{align-self:center;margin-left:auto;font-size:.8125rem;color:var(--color-muted,#62636d);font-variant-numeric:tabular-nums}
.about{margin:0;font-size:.8125rem;color:var(--color-muted,#62636d)}
.say b{color:var(--color-text-strong,#17171c)}
@media(max-width:480px){.bar{font-size:.6875rem;letter-spacing:-.02em}}
@media(prefers-reduced-motion:reduce){.veil,.now{transition:none}}
`;
// 이전, 다음, 순서대로 보기 버튼. this.steps와 show(i)는 쓰는 쪽에 있다.
class Player extends Base {
  controls() {
    const button = (text, run) => {
      const b = el("button", "", text);
      b.type = "button";
      b.onclick = () => b.getAttribute("aria-disabled") !== "true" && run();
      return b;
    };
    // 두 글자를 같은 칸에 겹쳐 둬서 버튼 크기가 그대로다.
    this.play = button("", () => (this.timer ? this.stop() : this.start()));
    this.play.className = "play";
    this.play.append(el("span", "go", "순서대로 보기"), el("span", "halt", "멈추기"));
    this.prev = button("이전", () => this.go(this.at - 1));
    this.next = button("다음", () => this.go(this.at === null ? 0 : this.at + 1));
    return el("div", "row", this.play, this.prev, this.next);
  }
  // 첫 단계와 마지막 단계에서 누를 수 없는 버튼을 표시한다
  limit(i) {
    this.prev.setAttribute("aria-disabled", String(!i));
    this.next.setAttribute("aria-disabled", String(i === this.steps.length - 1));
  }
  disconnectedCallback() {
    if (this.timer) this.stop();
  }
  start() {
    this.show(0);
    this.timer = setInterval(() => {
      if (this.at === this.steps.length - 1) this.stop();
      else this.show(this.at + 1);
    }, 3500);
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
}
class BatchFlow extends Player {
  connectedCallback() {
    if (this.shadowRoot) return;
    this.steps = FLOW_STEPS;
    const root = this.attachShadow({ mode: "open" });
    const style = el("style");
    style.textContent = css + playCss + flowCss;
    const plot = el("div", "plot");
    const place = (node, from, to) => {
      node.style.left = `${(from / END) * 100}%`;
      node.style.width = `${((to - from) / END) * 100}%`;
      return node;
    };
    for (const [version, what, lanes] of FLOW) {
      plot.append(el("div", "group", el("b", "", version), what));
      for (const [who, bars, txs] of lanes) {
        const track = el("div", "track");
        for (const [from, to, kind, text] of bars) if (to > from) track.append(place(el("div", `bar ${kind}`, text), from, to));
        for (const [from, to] of txs) track.append(place(el("div", "tx"), from, to));
        plot.append(el("div", "lane", el("span", "name", who), track));
      }
    }
    this.veil = el("div", "veil");
    plot.append(this.veil);
    this.now = el("div", "now");
    plot.append(this.now);
    // 같은 내용이 아래에 글로 있다.
    plot.setAttribute("aria-hidden", "true");
    // 설명을 겹쳐 둬서 단계를 바꿔도 높이가 그대로다
    this.says = FLOW_STEPS.map(([, five, six]) => el("div", "say", el("p", "", el("b", "", "5"), el("span", "", five)), el("p", "", el("b", "", "6"), el("span", "", six))));
    const says = el("div", "says", ...this.says);
    says.setAttribute("aria-live", "polite");
    const key = legend([["read", "read"], ["process", "process"], ["write", "write"], ["wait", "기다림"], ["tx", "트랜잭션이 열린 동안"]], "");
    const about = el("p", "about", "아이템 9개, 청크 크기 3, 워커(w) 3개다. 아이템 하나에 read 1ms, process 2ms, write 2ms가 걸린다고 했다. 6의 숫자 칸은 아이템 하나를 process하는 시간이다. 5는 워커 하나가 3개를 연달아 읽는 것으로 그렸는데, 실제로는 다른 워커와 섞일 수 있다.");
    const controls = this.controls();
    this.count = el("span", "count");
    controls.append(this.count);
    root.append(style, el("figure", "", el("figcaption", "", "같은 일을 시켰을 때 5와 6"), key, plot, says, controls, about));
    this.show(null);
  }
  // null이면 전체를 보여 준다. 처음에는 전체와 마지막 설명이 보인다.
  show(i) {
    this.at = i;
    const last = this.steps.length - 1;
    this.veil.style.left = `${i === null ? 100 : (this.steps[i][0] / END) * 100}%`;
    this.now.style.left = this.veil.style.left;
    this.now.hidden = i === null;
    this.count.textContent = i === null ? "" : `${i + 1} / ${this.steps.length}`;
    this.says.forEach((s, n) => s.classList.toggle("on", n === (i ?? last)));
    this.limit(i);
  }
}

// ---- 계산 그림 ----
// 세 번째 값은 직접 잰 배수다. simulate()가 돌려주는 순서와 같다. (widgets/summarize.mjs)
export const PRESETS = [
  ["write가 느림", { r: 1, p: 1, w: 20, c: 8, t: 4 }, [1, 3.66, 1.058, 4.092, 3.864]],
  ["process가 느림", { r: 1, p: 20, w: 1, c: 8, t: 4 }, [1, 3.774, 2.984, 4.004, 3.858]],
  ["read가 느림", { r: 20, p: 1, w: 1, c: 8, t: 4 }, [1, 1.162, 1.046, 1.107, 3.804]],
  ["셋이 비슷함", { r: 7, p: 7, w: 7, c: 8, t: 4 }, [1, 2.302, 1.421, 2.429, 3.932]],
  ["청크 < 스레드", { r: 1, p: 20, w: 1, c: 2, t: 6 }, [1, 5.562, 1.629, 6.528, 5.931]],
];
const SLIDERS = [
  ["r", "아이템당 read", 1, 30, "ms"],
  ["p", "아이템당 process", 1, 30, "ms"],
  ["w", "아이템당 write", 1, 30, "ms"],
  ["c", "청크 크기", 1, 32, "개"],
  ["t", "워커 스레드", 1, 8, "개"],
];
const calcCss = `
.about{margin:0;font-size:.8125rem;color:var(--color-muted,#62636d)}
.tabs{margin:.75rem 0}
.sliders{display:grid;grid-template-columns:repeat(auto-fit,minmax(11rem,1fr));gap:.25rem 1rem;margin:1rem 0 .75rem}
label{display:block;font-size:.8125rem;color:var(--color-muted,#62636d)}
label span{display:flex;justify-content:space-between}
label b,.num b{color:var(--color-text-strong,#17171c);font-variant-numeric:tabular-nums}
input{width:100%;height:1.75rem;margin:0;accent-color:var(--color-accent,#5650c8)}
.method{margin-top:.625rem}
.head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 .75rem;font-size:.8125rem}
.head>b{color:var(--color-text-strong,#17171c)}
.num{color:var(--color-muted,#62636d);font-variant-numeric:tabular-nums}
svg{display:block;width:100%;height:3rem;border-radius:5px;background:var(--color-surface-muted,#f3f3f6)}
svg .read{fill:var(--color-link-decoration,#a5a1e2)}
svg .process{fill:color-mix(in srgb,var(--color-border-strong,#7d7e8a) 70%,var(--color-text-strong,#17171c))}
svg .write{fill:var(--color-accent,#5650c8)}
`;
class BatchCalc extends Base {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: "open" });
    const style = el("style");
    style.textContent = css + calcCss;
    this.value = { ...PRESETS[0][1] };
    this.tabs = PRESETS.map(([text, preset]) => {
      const b = el("button", "", text);
      b.type = "button";
      b.onclick = () => this.set(preset);
      return b;
    });
    this.inputs = SLIDERS.map(([key, text, min, max, unit]) => {
      const input = el("input");
      Object.assign(input, { type: "range", min, max, step: 1 });
      const out = el("b");
      input.oninput = () => this.set({ [key]: Number(input.value) });
      return { key, unit, input, out, label: el("label", "", el("span", "", text, out), input) };
    });
    this.methods = simulate(this.value).map(({ name }) => {
      const num = el("span", "num");
      const plot = el("div");
      return { num, plot, node: el("div", "method", el("div", "head", el("b", "", name), num), plot) };
    });
    const key = legend([["read", "read"], ["process", "process"], ["write", "write"]], "한 줄이 스레드 하나다. 6 멀티스레드 스텝과 로컬 청킹은 맨 윗줄이 스텝 스레드다.");
    root.append(style, el("figure", "", el("figcaption", "", "어디가 느린지에 따른 차이"), el("div", "row tabs", ...this.tabs), key, ...this.methods.map((m) => m.node), el("div", "sliders", ...this.inputs.map((i) => i.label)), el("p", "about", "계산은 아이템 64개로 했고 커밋과 락 경합은 뺐다. 실측은 128개로 했고, 버튼에 있는 값일 때만 나온다.")));
    this.set({});
  }
  set(change) {
    Object.assign(this.value, change);
    const v = this.value;
    this.tabs.forEach((b, i) => b.setAttribute("aria-pressed", String(Object.entries(PRESETS[i][1]).every(([k, x]) => v[k] === x))));
    for (const { key, unit, input, out } of this.inputs) {
      input.value = v[key];
      out.textContent = `${v[key]}${unit}`;
    }
    const measured = PRESETS.find(([, preset]) => Object.entries(preset).every(([k, x]) => v[k] === x))?.[2];
    const all = simulate(v);
    const width = Math.max(...all.map((m) => m.total));
    all.forEach(({ total, lanes }, i) => {
      const { num, plot } = this.methods[i];
      num.replaceChildren(`${Math.round(total).toLocaleString("ko-KR")}ms, 계산 `, el("b", "", `${(all[0].total / total).toFixed(1)}배`), measured && i ? `, 실측 ${measured[i].toFixed(1)}배` : "");
      // 줄 수가 달라도 그림 높이는 같다
      const h = 100 / lanes.length;
      const rects = lanes.flatMap(([, bars], row) =>
        bars.filter(([a, b]) => b > a).map(([a, b, kind]) => `<rect class="${kind}" x="${(a / width) * 1000}" y="${row * h + h * 0.12}" width="${Math.max(((b - a) / width) * 1000 - 0.6, 0.4)}" height="${h * 0.76}"/>`),
      );
      plot.innerHTML = `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">${rects.join("")}</svg>`;
    });
  }
}
if (globalThis.customElements)
  for (const [name, type] of [["batch-flow", BatchFlow], ["batch-calc", BatchCalc]])
    if (!customElements.get(name)) customElements.define(name, type);
