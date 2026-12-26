import type { APIRoute, GetStaticPaths } from "astro";
import { type BlogPost, getPublishedPosts } from "@lib/content";
import { pngResponse, renderOgPng } from "@lib/og";
import { postCard } from "@lib/og-card";

export const getStaticPaths: GetStaticPaths = async () => {
  const posts = await getPublishedPosts();

  return posts.map((post) => ({
    params: { id: post.id },
    props: { post },
  }));
};

export const GET: APIRoute<{ post: BlogPost }> = async ({ props }) =>
  pngResponse(await renderOgPng(postCard(props.post.data.title)));
