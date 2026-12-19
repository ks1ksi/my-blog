import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { parseFrontmatter } from "@astrojs/markdown-remark";
import { expect, it, vi } from "vitest";

const read = (path) => readFileSync("src/content/" + path, "utf8");
const template = read("templates/template.md");

// Exercise the actual vault plugin's public commands without needing the desktop app.
function vaultSession() {
  const commands = {};
  const ribbon = {};
  const notices = [];
  const files = [];
  let modal;
  const cache = {};
  const openFile = vi.fn();
  const app = {
    vault: {
      getFileByPath: (path) => path === "templates/template.md" && path,
      read: read,
      getFiles: () => files,
      getMarkdownFiles: () => files,
      getAbstractFileByPath: (path) => files.find((file) => file.path === path),
      create(path, text) {
        const file = {
          path,
          text,
          basename: path.slice(5, -3),
          extension: "md",
          stat: { mtime: files.length },
        };
        files.push(file);
        return file;
      },
    },
    workspace: {
      getLeaf: () => ({ openFile }),
      getActiveViewOfType: vi.fn(),
    },
    metadataCache: {
      getFileCache: (file) => ({
        ...cache,
        frontmatter: parseFrontmatter(file.text).frontmatter,
      }),
      getFirstLinkpathDest: (link) => ({ path: "images/" + link, name: link }),
    },
  };
  class Modal {
    app = app;
    setPlaceholder() {}
    setTitle() {}
    open() {
      modal = this;
    }
    close() {
      modal = null;
    }
    contentEl = {
      createEl: () =>
        (this.form = {
          createDiv() {
            return this;
          },
          createEl: () => ({ style: {}, focus() {}, setAttribute() {} }),
        }),
    };
  }
  const api = {
    Modal,
    FuzzySuggestModal: Modal,
    MarkdownView: class {},
    Plugin: class {
      app = app;
      addRibbonIcon(icon, label, callback) {
        ribbon[label] = { icon, callback };
      }
      addCommand(command) {
        commands[command.id] = command;
      }
    },
    Notice: class {
      constructor(message) {
        notices.push(message);
      }
    },
    getFrontMatterInfo(text) {
      const { rawFrontmatter } = parseFrontmatter(text);
      return {
        frontmatter: rawFrontmatter,
        contentStart: rawFrontmatter.length + 6,
      };
    },
    parseYaml: (source) =>
      parseFrontmatter("---" + source + "---\n").frontmatter,
  };
  const module = {};
  runInNewContext(read(".obsidian/plugins/blog-writer/main.js"), {
    module,
    TextEncoder,
    require(id) {
      expect(id).toBe("obsidian");
      return api;
    },
  });
  new module.exports().onload();
  const submit = (value) => {
    modal.input.value = value;
    return modal.form.onsubmit({ preventDefault() {} });
  };
  return {
    commands,
    ribbon,
    workspace: app.workspace,
    notices,
    files,
    cache,
    openFile,
    submit,
    async create(title) {
      commands["new-post"].callback();
      await submit(title);
    },
    resume() {
      commands["open-draft"].callback();
      return modal.getItems();
    },
  };
}

it("shares the draft actions between the ribbon and command palette", () => {
  const { ribbon, commands } = vaultSession();
  expect(ribbon["블로그 새 글"].callback).toBe(commands["new-post"].callback);
  expect(ribbon["블로그 초안 이어 쓰기"].callback).toBe(
    commands["open-draft"].callback,
  );
  expect(new Set(Object.values(ribbon).map(({ icon }) => icon)).size).toBe(3);
});

it("checks the current editor from the ribbon and leaves the post unpublished", async () => {
  const session = vaultSession();
  const check = session.ribbon["블로그 발행 전 확인"].callback;
  check();
  expect(session.notices.at(-1)).toContain("blog 폴더");

  await session.create("버튼 확인");
  const [file] = session.files;
  const editor = { getValue: () => file.text };
  session.workspace.getActiveViewOfType.mockReturnValue({
    file,
    editor,
    getMode: () => "preview",
  });
  check();
  expect(session.notices.at(-1)).toContain("편집 보기");

  session.workspace.getActiveViewOfType.mockReturnValue({
    file,
    editor,
    getMode: () => "source",
  });
  check();
  expect(session.notices.at(-1)).toContain("본문이 비어");
  file.text += "버튼으로 검사합니다.";
  const before = file.text;
  check();
  expect(session.notices.at(-1)).toContain("기본 항목을 확인했습니다");
  expect(file.text).toBe(before);
  expect(session.resume()).toEqual([file]);
});

it("creates a Korean draft, preserves punctuation and refuses duplicate files and URLs", async () => {
  const session = vaultSession();
  const title = '기록: "A/B"와 C++';
  await session.create(title);
  const [file] = session.files;
  expect(file.path).toBe("blog/기록 A B 와 C.md");
  expect(parseFrontmatter(file.text).frontmatter).toMatchObject({
    title,
    draft: true,
    leadPhoto: false,
    tags: [],
    date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
  });
  expect(file.text).not.toContain("{{");
  expect(session.openFile).toHaveBeenCalledWith(
    file,
    expect.objectContaining({ active: true }),
  );
  await session.create(title);
  await session.create("기록-a-b-와-c");
  expect(session.files).toHaveLength(1);
  expect(session.notices).toHaveLength(2);
  expect(session.resume()).toEqual([file]);
  file.text = file.text.replace("draft: true", "draft: false");
  expect(session.resume()).toEqual([]);
});

it("adds a photo description only to the exact embed the reader confirmed", async () => {
  const session = vaultSession();
  await session.create("테스트");
  const [file] = session.files;
  const original = "![[pic.jpg]]";
  file.text += original;
  session.cache.embeds = [
    {
      original,
      link: "pic.jpg",
      position: {
        start: { line: 9, col: 0 },
        end: { line: 9, col: original.length },
      },
    },
  ];
  const editor = {
    getValue: () => file.text,
    getRange: vi.fn(() => original),
    setSelection: vi.fn(),
    scrollIntoView: vi.fn(),
    replaceRange: vi.fn(),
  };
  const check = () =>
    session.commands["check-post"].editorCallback(editor, { file });
  check();
  editor.getRange.mockReturnValueOnce("changed");
  await session.submit("다른 사진");
  expect(editor.replaceRange).not.toHaveBeenCalled();
  check();
  await session.submit("비 오는 거리");
  expect(editor.replaceRange).toHaveBeenCalledWith(
    "![[pic.jpg|비 오는 거리]]",
    { line: 9, ch: 0 },
    { line: 9, ch: original.length },
  );
  expect(session.resume()).toEqual([file]);
});

it("also creates a valid draft with the built-in Templates plugin", () => {
  const text = template
    .replace("{{title}}", "2026")
    .replace("{{date:YYYY-MM-DD}}", "2026-01-01");
  expect(parseFrontmatter(text).frontmatter).toMatchObject({
    title: "2026",
    draft: true,
    tags: [],
  });
  const shortcuts = JSON.parse(read(".obsidian/hotkeys.json"));
  const bindings = {
    "blog-writer:new-post": "B",
    "blog-writer:open-draft": "D",
    "blog-writer:check-post": "Enter",
    "insert-template": "M",
  };
  for (const [command, key] of Object.entries(bindings)) {
    expect(shortcuts[command]).toEqual([{ modifiers: ["Mod", "Shift"], key }]);
  }
  const keys = Object.values(shortcuts)
    .flat()
    .map(({ modifiers, key }) =>
      [...modifiers].sort().concat(key.toUpperCase()).join("+"),
    );
  expect(new Set(keys).size).toBe(keys.length);
  expect(keys).not.toContain("Mod+N");
  expect(keys).not.toContain("Mod+Shift+S");
  expect(JSON.parse(read(".obsidian/app.json"))).toMatchObject({
    newFileFolderPath: "blog",
    attachmentFolderPath: "images",
  });
});
