// How the props table prints a prop's default. Docgen gives a string default
// without its quotes (`size = "md"` arrives as `md`), so an empty or blank
// string would print as an empty chip. Those keep their quotes, as the source
// writes them; every other default prints as docgen gives it.

/** @param {string} value */
export const defaultText = (value) => (value.trim() === "" ? JSON.stringify(value) : value);
