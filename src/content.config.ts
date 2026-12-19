import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { glob } from "astro/loaders";

const blog = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/blog" }),
  schema: z.object({
    title: z.string(),
    // Clearing a property in Obsidian leaves an empty YAML value.
    description: z
      .string()
      .nullable()
      .transform((value) => value ?? undefined)
      .optional(),
    date: z.coerce.date(),
    updatedDate: z.coerce.date().optional().nullable(),
    draft: z.boolean().optional(),
    leadPhoto: z.boolean().optional(),
    tags: z
      .array(z.string())
      .nullable()
      .transform((value) => value ?? undefined)
      .optional(),
  }),
});

export const collections = { blog };
