import type { Metadata, Site, Socials } from "@types";
import { SITE_URL } from "./config/site.mjs";

export const SITE: Site = {
  TITLE: "Seungil Kim",
  DESCRIPTION:
    "Seungil Kim의 소프트웨어 엔지니어링, 알고리즘 문제 풀이, CS, 커리어 기록을 모은 개인 블로그.",
  URL: SITE_URL,
  AUTHOR: "Seungil Kim",
  EMAIL: "me@ks1ksi.io",
  NUM_POSTS_ON_HOMEPAGE: 5,
};

export const HOME: Metadata = {
  TITLE: SITE.TITLE,
  DESCRIPTION: SITE.DESCRIPTION,
};

export const BLOG: Metadata = {
  TITLE: "모든 글",
  DESCRIPTION:
    "Seungil Kim의 소프트웨어 엔지니어링, 알고리즘 문제 풀이, CS, 커리어 관련 글 목록.",
};

export const TOPICS = [
  { NAME: "컴퓨터 과학", HREF: "/tags/cs/", TOPIC: "cs" },
  { NAME: "알고리즘", HREF: "/tags/ps/", TOPIC: "ps" },
  { NAME: "커리어", HREF: "/tags/job/", TOPIC: "job" },
  { NAME: "회고와 일상", HREF: "/tags/life/", TOPIC: "life" },
];

export const SOCIALS: Socials = [
  {
    NAME: "GitHub",
    HREF: "https://github.com/ks1ksi",
  },
  {
    NAME: "LinkedIn",
    HREF: "https://www.linkedin.com/in/ks1ksi/",
  },
];
