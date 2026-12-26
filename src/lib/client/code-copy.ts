const pendingCopies = new WeakSet<HTMLButtonElement>();
const resetTimers = new WeakMap<HTMLButtonElement, number>();

export function enhanceCodeBlocks() {
  for (const codeBlock of document.querySelectorAll<HTMLElement>(
    "article pre:not([data-copy-ready])",
  )) {
    let wrapper = codeBlock.parentElement;
    if (!wrapper?.classList.contains("copy-code-wrapper")) {
      // Raw HTML and client-created blocks may not have a Markdown frame.
      wrapper = document.createElement("div");
      wrapper.className = "copy-code-wrapper";
      codeBlock.replaceWith(wrapper);
      wrapper.append(codeBlock);
    }
    codeBlock.dataset.copyReady = "true";
    const language = codeBlock.dataset.language;
    if (language && language !== "plaintext")
      wrapper.dataset.language = language;
    codeBlock.tabIndex = 0;

    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.className = "copy-code";
    copyButton.setAttribute("aria-label", "코드 복사");
    copyButton.textContent = "복사";
    wrapper.insertBefore(copyButton, codeBlock);

    const status = document.createElement("span");
    status.className = "copy-code-status sr-only";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    wrapper.appendChild(status);
  }
}

export async function copyCode(copyButton: HTMLButtonElement) {
  const wrapper = copyButton.closest(".copy-code-wrapper");
  const codeBlock = wrapper?.querySelector("pre");
  if (!codeBlock || pendingCopies.has(copyButton)) return;

  pendingCopies.add(copyButton);
  window.clearTimeout(resetTimers.get(copyButton));
  const status = wrapper?.querySelector(".copy-code-status");
  if (status) status.textContent = "";
  // Shiki leaves a final line break. Keep indentation and intentional spaces.
  const source = (codeBlock.textContent ?? "").replace(/\r?\n$/, "");
  try {
    await navigator.clipboard.writeText(source);
    if (!copyButton.isConnected) return;
    copyButton.textContent = "복사됨";
    copyButton.dataset.copied = "";
    copyButton.setAttribute("aria-label", "코드 복사됨");
    if (status) status.textContent = "코드를 복사했습니다";
    resetTimers.set(
      copyButton,
      window.setTimeout(() => {
        if (copyButton.isConnected) {
          copyButton.textContent = "복사";
          delete copyButton.dataset.copied;
          copyButton.setAttribute("aria-label", "코드 복사");
        }
        resetTimers.delete(copyButton);
      }, 2000),
    );
  } catch {
    if (!copyButton.isConnected) return;
    copyButton.textContent = "복사 실패 · 다시 시도";
    delete copyButton.dataset.copied;
    copyButton.setAttribute("aria-label", "코드 복사 실패 · 다시 시도");
    if (status) {
      status.textContent =
        "복사하지 못했습니다. 다시 시도하거나 코드를 직접 선택해 복사하세요";
    }
  } finally {
    pendingCopies.delete(copyButton);
  }
}
