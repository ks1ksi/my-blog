import { cycleDialogFocus, showReaderModal, closeReaderModal } from "./dialog";

export function setupImageViewer(root: HTMLElement, signal: AbortSignal) {
  const article = root
    .closest("main")
    ?.querySelector("article[data-pagefind-body]");
  const dialog = root.querySelector("dialog");
  if (!article || !dialog) return;

  const frame = dialog.querySelector<HTMLElement>(".viewer-frame")!;
  const caption = dialog.querySelector<HTMLElement>(".viewer-caption")!;
  const feedback = dialog.querySelector<HTMLElement>(".viewer-feedback")!;
  const zoom = dialog.querySelector<HTMLButtonElement>("[data-zoom]")!;
  const close = dialog.querySelector<HTMLButtonElement>("[data-close]")!;
  const template = dialog.querySelector("template")!;
  const original = template.content
    .querySelector("a")!
    .cloneNode(true) as HTMLAnchorElement;
  const options = { signal };
  let opener: HTMLButtonElement | undefined;
  let fullImage: HTMLImageElement | undefined;

  const setZoom = (zoomed: boolean, x = 0.5, y = 0.5) => {
    frame.toggleAttribute("data-zoomed", zoomed);
    // Include the scroll area in the modal's Tab order only while panning.
    if (zoomed) frame.tabIndex = 0;
    else frame.removeAttribute("tabindex");
    zoom.textContent = zoomed ? "화면 맞춤" : "원본 크기";
    frame.scrollTo(
      zoomed ? x * frame.scrollWidth - frame.clientWidth / 2 : 0,
      zoomed ? y * frame.scrollHeight - frame.clientHeight / 2 : 0,
    );
  };

  const resize = () => {
    for (const text of [caption, feedback]) {
      if (text.scrollHeight > text.clientHeight) text.tabIndex = 0;
      else text.removeAttribute("tabindex");
    }
    const fits =
      !fullImage?.naturalWidth ||
      (fullImage.naturalWidth <= frame.clientWidth &&
        fullImage.naturalHeight <= frame.clientHeight);
    zoom.hidden = fits;
    frame.toggleAttribute("data-zoomable", !fits);
    if (fits) setZoom(false);
  };

  const show = (button: HTMLButtonElement, source: HTMLImageElement) => {
    if (dialog.hasAttribute("open")) return;
    opener = button;
    original.href = source.src;
    template.after(original);
    caption.textContent = source.alt;
    feedback.textContent = "원본을 불러오는 중…";
    const photo = new Image();
    fullImage = photo;
    photo.alt = source.alt;
    photo.decoding = "async";
    // Keep the already-decoded responsive preview visible on slow networks.
    if (source.currentSrc && source.complete && source.naturalWidth) {
      const preview = new Image();
      preview.alt = source.alt;
      preview.src = source.currentSrc;
      frame.replaceChildren(preview);
    }
    showReaderModal(dialog);
    caption.scrollTop = feedback.scrollTop = 0;
    close.focus({ preventScroll: true });
    setZoom(false);
    resize();
    photo.onload = () => {
      if (photo !== fullImage || !dialog.hasAttribute("open")) return;
      feedback.textContent = "";
      frame.replaceChildren(photo);
      resize();
    };
    photo.onerror = () => {
      if (photo !== fullImage || !dialog.hasAttribute("open")) return;
      feedback.textContent =
        "원본을 불러오지 못했습니다. 새 탭에서 다시 열어 보세요.";
      resize();
    };
    photo.src = source.src;
  };

  for (const image of article.querySelectorAll<HTMLImageElement>("img[src]")) {
    if (image.closest("a, button:not(.image-trigger), picture") || !image.alt)
      continue;
    const button =
      image.closest<HTMLButtonElement>(".image-trigger") ??
      document.createElement("button");
    if (!button.isConnected) {
      button.className = "image-trigger";
      button.type = "button";
      button.tabIndex = 0;
      button.setAttribute("aria-haspopup", "dialog");
      button.setAttribute("aria-label", `${image.alt} 확대`);
      image.replaceWith(button);
      button.append(image);
    }
    button.addEventListener("click", () => show(button, image), options);
  }

  const clear = () => {
    if (fullImage) {
      fullImage.onload = fullImage.onerror = null;
      fullImage = undefined;
    }
    frame.replaceChildren();
    original.remove();
    feedback.textContent = caption.textContent = "";
  };
  signal.addEventListener(
    "abort",
    () => {
      if (dialog.hasAttribute("data-fallback-modal")) closeReaderModal(dialog);
      clear();
    },
    { once: true },
  );
  const onResize = () => {
    if (dialog.hasAttribute("open")) resize();
  };
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(onResize);
    for (const element of [frame, caption, feedback]) observer.observe(element);
    signal.addEventListener("abort", () => observer.disconnect(), {
      once: true,
    });
  } else {
    window.addEventListener("resize", onResize, options);
  }
  // WebKit does not consistently pan a focused overflow region with arrows.
  frame.addEventListener(
    "keydown",
    (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
        return;
      const dx =
        Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
      const dy =
        Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
      if (!dx && !dy) return;
      event.preventDefault();
      frame.scrollBy(40 * dx, 40 * dy);
    },
    options,
  );
  dialog.addEventListener(
    "keydown",
    (event) => {
      if (
        event.key === "Escape" &&
        !event.isComposing &&
        dialog.hasAttribute("data-fallback-modal")
      ) {
        event.preventDefault();
        closeReaderModal(dialog);
      } else cycleDialogFocus(event, dialog);
    },
    options,
  );
  dialog.addEventListener(
    "close",
    () => {
      if (dialog.hasAttribute("open")) return;
      clear();
      opener?.focus({ preventScroll: true });
      opener = undefined;
    },
    options,
  );
  close.addEventListener("click", () => closeReaderModal(dialog), options);
  zoom.addEventListener(
    "click",
    () => setZoom(!frame.hasAttribute("data-zoomed")),
    options,
  );
  frame.addEventListener(
    "click",
    (event) => {
      if (event.target === frame) {
        closeReaderModal(dialog);
        return;
      }
      if (zoom.hidden || !fullImage || event.target !== fullImage) return;
      const bounds = fullImage.getBoundingClientRect();
      setZoom(
        !frame.hasAttribute("data-zoomed"),
        (event.clientX - bounds.left) / bounds.width,
        (event.clientY - bounds.top) / bounds.height,
      );
    },
    options,
  );
}
