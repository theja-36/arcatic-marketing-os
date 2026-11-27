import { z } from "zod";

type Patched<S extends z.ZodRawShape> = { [K in keyof S]: z.ZodOptional<S[K] extends z.ZodDefault<infer I> ? I : S[K]> };

/**
 * A PATCH body: every field optional and nothing filled in. zod applies a field's default even
 * inside `.partial()`, which would overwrite stored values the caller never mentioned.
 */
export function patchOf<S extends z.ZodRawShape>(schema: z.ZodObject<S>): z.ZodObject<Patched<S>> {
  const shape = Object.fromEntries(Object.entries(schema.shape).map(([key, field]) => {
    const bare = field instanceof z.ZodDefault ? field.unwrap() : field;
    return [key, z.optional(bare as z.ZodType)];
  }));
  return z.object(shape) as unknown as z.ZodObject<Patched<S>>;
}
