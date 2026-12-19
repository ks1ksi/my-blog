const {
  FuzzySuggestModal,
  MarkdownView,
  Modal,
  Notice,
  Plugin,
  getFrontMatterInfo,
  parseYaml,
} = require("obsidian");

/** @param {import("obsidian").TFile | null} file */
const isPost = (file) =>
  !!file && file.path.startsWith("blog/") && file.extension === "md";

/** @extends {FuzzySuggestModal<import("obsidian").TFile>} */
class DraftPicker extends FuzzySuggestModal {
  getItems() {
    const { vault, metadataCache } = this.app;
    return vault
      .getMarkdownFiles()
      .filter(
        (file) =>
          isPost(file) &&
          metadataCache.getFileCache(file)?.frontmatter?.draft === true,
      )
      .sort((a, b) => b.stat.mtime - a.stat.mtime);
  }
  /** @param {import("obsidian").TFile} file */
  getItemText(file) {
    return (
      this.app.metadataCache.getFileCache(file)?.frontmatter?.title ||
      file.basename
    );
  }
  /** @param {import("obsidian").TFile} file */
  onChooseItem(file) {
    return this.app.workspace.getLeaf().openFile(file);
  }
}

class Prompt extends Modal {
  /**
   * @param {import("obsidian").App} app
   * @param {string} label
   * @param {string} hint
   * @param {string} action
   * @param {(input:string) => void | Promise<void>} submit
   */
  constructor(app, label, hint, action, submit) {
    super(app);
    this.setTitle(label);
    const form = this.contentEl.createEl("form");
    const input = form.createEl("input", { type: "text", placeholder: hint });
    input.setAttribute("aria-label", label);
    input.style.width = "100%";
    input.required = true;
    const buttons = form.createDiv({ cls: "modal-button-container" });
    const button = buttons.createEl("button", {
      type: "submit",
      cls: "mod-cta",
      text: action,
    });
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (button.disabled || !input.value.trim()) return;
      button.disabled = true;
      try {
        await submit(input.value.trim());
        this.close();
      } catch (error) {
        new Notice(error instanceof Error ? error.message : String(error));
        button.disabled = false;
        input.focus();
      }
    };
    this.input = input;
  }
  onOpen() {
    this.input.focus();
  }
}

// Restrict only the file name. Quotation marks, punctuation and emoji stay in the title.
/** @param {string} title */
function postName(title) {
  const name = title
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}_-]+/gu, " ")
    .trim();
  if (!name || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name))
    throw new Error("파일 이름으로 쓸 수 있는 글자나 숫자를 포함해 주세요.");
  if (new TextEncoder().encode(name).length > 180)
    throw new Error(
      "제목을 짧게 입력하고, 긴 제목은 생성 후 title 속성에서 작성해 주세요.",
    );
  return name;
}

/**
 * @param {import("obsidian").App} app
 * @param {string} title
 */
async function newPost(app, title) {
  const { vault, workspace } = app;
  const name = postName(title);
  const path = "blog/" + name + ".md";
  if (vault.getAbstractFileByPath(path))
    throw new Error("같은 이름의 글이 있습니다. 다른 제목을 입력해 주세요.");

  const slug = name.toLowerCase().replaceAll(" ", "-");
  for (const file of vault.getFiles()) {
    if (!/^blog\/[^/]+\.mdx?$/i.test(file.path)) continue;
    const custom = app.metadataCache.getFileCache(file)?.frontmatter?.slug;
    const existing =
      custom ||
      file.basename
        .normalize("NFC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_ -]/gu, "")
        .replaceAll(" ", "-");
    if (existing === slug)
      throw new Error(
        "같은 주소를 사용하는 글이 있습니다. 다른 제목을 입력해 주세요.",
      );
  }

  const template = vault.getFileByPath("templates/template.md");
  if (!template)
    throw new Error("templates/template.md 파일을 찾을 수 없습니다.");
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
  }).format(new Date());
  const text = (await vault.read(template))
    .replaceAll("{{date:YYYY-MM-DD}}", date)
    .replace('"{{title}}"', () => JSON.stringify(title));
  const info = getFrontMatterInfo(text);
  const data = parseYaml(info.frontmatter);
  if (data?.draft !== true || data.title !== title || !data.date)
    throw new Error("템플릿의 title, date, draft 속성을 확인해 주세요.");

  const file = await vault.create(path, text);
  const leaf = workspace.getLeaf();
  await leaf.openFile(file, { active: true, state: { mode: "source" } });
  if (leaf.view instanceof MarkdownView && leaf.view.file === file) {
    const editor = leaf.view.editor;
    editor.setCursor(editor.offsetToPos(text.length));
    editor.focus();
  }
}

/**
 * @param {import("obsidian").App} app
 * @param {import("obsidian").Editor} editor
 * @param {import("obsidian").TFile | null} file
 */
function checkPost(app, editor, file) {
  if (!file || !isPost(file))
    return new Notice("blog 폴더의 글을 열어 주세요.");
  const text = editor.getValue();
  const info = getFrontMatterInfo(text);
  /** @type {Record<string, unknown> | null} */
  let data;
  try {
    data = parseYaml(info.frontmatter);
  } catch {
    return new Notice("글 상단의 속성 형식을 확인해 주세요.");
  }
  if (
    typeof data?.title !== "string" ||
    !data.title.trim() ||
    !data.date ||
    !Number.isFinite(Date.parse(String(data.date)))
  )
    return new Notice("글 제목과 작성일을 입력해 주세요.");
  if (!text.slice(info.contentStart).trim())
    return new Notice("본문이 비어 있습니다.");
  if (
    data.tags != null &&
    (!Array.isArray(data.tags) ||
      data.tags.some(
        (t) => typeof t !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t),
      ))
  )
    return new Notice(
      "태그는 dev, binary-search처럼 영문 소문자, 숫자, 하이픈으로 입력해 주세요.",
    );

  // Obsidian ignores embeds in code examples. Only edit a cached range if it still matches.
  const cache = app.metadataCache.getFileCache(file);
  if (!cache) return new Notice("글을 저장한 뒤 다시 검사해 주세요.");
  for (const { original, position, link } of cache.embeds ?? []) {
    if (!original.startsWith("![[")) continue;
    const start = { line: position.start.line, ch: position.start.col };
    const end = { line: position.end.line, ch: position.end.col };
    if (editor.getRange(start, end) !== original)
      return new Notice("변경 사항을 저장한 뒤 다시 검사해 주세요.");
    const image = app.metadataCache.getFirstLinkpathDest(link, file.path);
    if (!image?.path.startsWith("images/"))
      return new Notice("images 폴더에서 사진을 찾을 수 없습니다. " + link);
    const alias = original.slice(3, -2).split("|")[1]?.trim();
    if (
      alias &&
      !/^\d+(x\d+)?$/i.test(alias) &&
      !/\.(avif|gif|jpe?g|png|svg|webp)$/i.test(alias)
    )
      continue;
    editor.setSelection(start, end);
    editor.scrollIntoView({ from: start, to: end }, true);
    return new Prompt(
      app,
      "사진 설명 입력",
      image.name,
      "설명 적용",
      (value) => {
        if (/[|\[\]]/.test(value))
          throw new Error("대괄호와 | 기호를 빼 주세요.");
        if (editor.getRange(start, end) !== original)
          throw new Error("본문이 바뀌었습니다. 다시 검사해 주세요.");
        editor.replaceRange("![[" + link + "|" + value + "]]", start, end);
        new Notice("설명을 저장했습니다. 발행 전 확인을 다시 실행해 주세요.");
      },
    ).open();
  }
  new Notice(
    data.draft === true
      ? "기본 항목을 확인했습니다. 발행할 때만 draft 체크를 해제하세요."
      : "기본 항목을 확인했습니다. 현재 다음 빌드의 발행 대상입니다.",
  );
}

module.exports = class BlogWriter extends Plugin {
  onload() {
    const create = () => {
      const modal = new Prompt(
        this.app,
        "블로그 새 글",
        "글 제목",
        "초안 만들기",
        (title) => newPost(this.app, title),
      );
      modal.shouldRestoreSelection = false;
      modal.open();
    };
    const resume = () => {
      const picker = new DraftPicker(this.app);
      picker.setPlaceholder("이어 쓸 글을 검색하세요");
      picker.open();
    };

    this.addRibbonIcon("pen-line", "블로그 새 글", create);
    this.addRibbonIcon("file-clock", "블로그 초안 이어 쓰기", resume);
    this.addRibbonIcon("list-checks", "블로그 발행 전 확인", () => {
      const view = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (!view || !isPost(view.file))
        return new Notice("blog 폴더의 글을 열어 주세요.");
      if (view.getMode() !== "source")
        return new Notice("편집 보기로 전환한 뒤 다시 확인해 주세요.");
      checkPost(this.app, view.editor, view.file);
    });

    this.addCommand({ id: "new-post", name: "새 글 작성", callback: create });
    this.addCommand({
      id: "open-draft",
      name: "초안 이어 쓰기",
      callback: resume,
    });
    this.addCommand({
      id: "check-post",
      name: "발행 전 확인",
      editorCallback: (editor, ctx) => checkPost(this.app, editor, ctx.file),
    });
  }
};
