import type { ComponentPropsWithRef } from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "~/utils/cn";

export const avatarVariants = cva(
  "inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-[var(--bg-tertiary)] font-medium text-[var(--text-secondary)]",
  {
    variants: {
      /** `sm` is 24px, `md` 32px (the default), and `lg` 40px. */
      size: { sm: "size-6 text-caption", md: "size-8 text-small", lg: "size-10 text-body" },
    },
    defaultVariants: { size: "md" },
  },
);

// Green and purple take their --accent-dark-* text tokens: the plain accents keep
// one value in dark theme, where purple on its tint is unreadable (1.8:1).
const INITIALS_TINTS = [
  "bg-[var(--accent-blue-tint)] text-[var(--accent-blue)]",
  "bg-[var(--accent-green-tint)] text-[var(--accent-dark-green)]",
  "bg-[var(--accent-purple-tint)] text-[var(--accent-dark-purple)]",
  "bg-[var(--accent-pink-tint)] text-[var(--accent-pink)]",
  "bg-[var(--accent-orange-tint)] text-[var(--accent-orange)]",
  "bg-[var(--accent-yellow-tint)] text-[var(--accent-dark-yellow)]",
];

/** Accent tint hashed from a name, so a person keeps one colour wherever their initials show. */
export function initialsTint(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return INITIALS_TINTS[h % INITIALS_TINTS.length]!;
}

/** First letter of up to the first two whitespace-separated words, uppercased. */
export function deriveInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

export type AvatarProps = ComponentPropsWithRef<"span"> &
  VariantProps<typeof avatarVariants> & {
    /** Resolved image URL. Falsy (or omitted) shows the initials fallback. */
    src?: string | null;
    /** Used to derive initials (unless `initials` is given) and as the default `alt`. */
    name: string;
    /** Overrides the image's alt text; defaults to `name`. Pass "" for a decorative image. */
    alt?: string;
    /** Overrides the derived initials shown when there is no image. */
    initials?: string;
    /** Called when the image fails to load; callers own advancing to a fallback source. */
    onImageError?: () => void;
  };

/**
 * A person or organization, shown as their image or as initials derived from
 * their name.
 *
 * Pass `name` and let the component derive the initials: the first letter of
 * each of the first two words. Pass `initials` only when that pair would be
 * wrong, such as for a mononym or a name whose initials are not its first
 * letters.
 *
 * `src` is optional, and without it the avatar shows the initials. An image
 * that fails to load stays broken until `src` changes, so handle
 * `onImageError` by clearing `src` or moving on to another source.
 *
 * `md` (32px) is the default size. Use `sm` (24px) in dense rows and `lg`
 * (40px) where the person is the subject of the view.
 */
export function Avatar({
  src,
  name,
  alt,
  initials,
  size,
  className,
  onImageError,
  ...props
}: AvatarProps) {
  const resolvedInitials = initials ?? deriveInitials(name);
  return (
    <span className={cn(avatarVariants({ size }), !src && initialsTint(name), className)} {...props}>
      {src ? (
        <img
          key={src}
          src={src}
          alt={alt ?? name}
          referrerPolicy="no-referrer"
          className="size-full object-cover"
          onError={onImageError}
        />
      ) : (
        <span aria-hidden>{resolvedInitials}</span>
      )}
    </span>
  );
}
