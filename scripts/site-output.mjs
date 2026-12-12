import fs from "node:fs";
import path from "node:path";
import { parse } from "parse5";
import { XMLParser } from "fast-xml-parser";
import { SyntaxValidator } from "fast-xml-validator";
import { SITE_URL } from "../src/config/site.mjs";

const origin = new URL(SITE_URL).origin;

export function parseXml(xml) {
  SyntaxValidator.validate(xml);
  return new XMLParser({ ignoreAttributes: false, parseTagValue: false }).parse(
    xml,
  );
}

export function array(value) {
  return value == null ? [] : Array.isArray(value) ? value : [value];
}

export function text(node) {
  if (!node) return "";
  if (node.nodeName === "#text") return node.value;
  return (node.childNodes ?? []).map(text).join("");
}

export function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
export function elements(node) {
  return [node, ...(node.childNodes ?? []).flatMap(elements)];
}
export function attrs(node) {
  return Object.fromEntries(
    (node.attrs ?? []).map(({ name, value }) => [name, value]),
  );
}
export function readPages(root) {
  const pages = new Map();
  for (const file of walk(root).filter((file) => file.endsWith(".html"))) {
    const relative = path.relative(root, file).split(path.sep).join("/");
    const route =
      relative === "404.html" ? "404/" : relative.replace(/index\.html$/, "");
    const url = new URL(`/${route}`, origin);
    const nodes = elements(parse(fs.readFileSync(file, "utf8"))).filter(
      (node) => node.tagName,
    );
    pages.set(file, {
      relative,
      url,
      nodes,
      ids: new Set(nodes.map((node) => attrs(node).id).filter(Boolean)),
    });
  }
  return pages;
}
