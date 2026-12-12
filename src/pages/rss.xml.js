import rss from "@astrojs/rss";
import { render } from "astro:content";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { SITE } from "@consts";
import { getPublishedPosts } from "@lib/content";
import { absolutizeRssHtml } from "@lib/rss";
import { getPostDescription, getPostModifiedDate } from "@lib/seo";
import { RSS_ITEM_LIMIT, SITE_LOCALE } from "../config/site.mjs";

const XML_INVALID_CONTROL_CHARS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function sanitizeXmlText(value) {
  return value?.replace(XML_INVALID_CONTROL_CHARS, "") ?? value;
}

export async function GET(context) {
  const items = (await getPublishedPosts()).slice(0, RSS_ITEM_LIMIT);
  const container = await AstroContainer.create();
  const rssItems = await Promise.all(
    items.map(async (item) => {
      const { Content } = await render(item);
      const link = `/${item.collection}/${item.id}/`;
      const content = absolutizeRssHtml(
        await container.renderToString(Content),
        context.site,
        new URL(link, context.site),
      );

      return {
        title: sanitizeXmlText(item.data.title),
        description: sanitizeXmlText(getPostDescription(item)),
        content: sanitizeXmlText(content),
        pubDate: item.data.date,
        link,
        customData: `<dc:creator>${SITE.AUTHOR}</dc:creator>`,
        categories: item.data.tags?.map(sanitizeXmlText),
      };
    }),
  );

  const latest = Math.max(
    ...items.map((item) => getPostModifiedDate(item).getTime()),
  );
  const feedUrl = new URL("/rss.xml", context.site);
  return rss({
    xmlns: {
      atom: "http://www.w3.org/2005/Atom",
      dc: "http://purl.org/dc/elements/1.1/",
    },
    customData: [
      `<language>${SITE_LOCALE}</language>`,
      `<atom:link href="${feedUrl.href}" rel="self" type="application/rss+xml" />`,
      Number.isFinite(latest)
        ? `<lastBuildDate>${new Date(latest).toUTCString()}</lastBuildDate>`
        : "",
    ].join(""),
    title: SITE.TITLE,
    description: SITE.DESCRIPTION,
    site: context.site,
    trailingSlash: true,
    items: rssItems,
  });
}
