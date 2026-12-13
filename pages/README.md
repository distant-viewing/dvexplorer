# Pages

Every page of the site has a folder here with two files:

- `index.html`, the same small shell for every page (the welcome page's shell
  is the `index.html` at the top of the site), and
- `text.md`, the words shown on the page.

Pages are listed, in menu order, in `js/tools.js`.

## Writing `text.md`

For a tool page, the text before the first heading is the description shown
beside the tool. The whole file, with its other sections (such as
`### References`), is what the Learn More button shows.

The files are plain Markdown, turned into HTML in the browser by
`js/app/markdown.js`, which understands:

- paragraphs, separated by blank lines
- headings (`## Title`, `### Title`)
- `*emphasis*`, `**strong**`, `` `code` `` and `[links](https://example.org)`
- lists, with each item starting `- `
- quotations, with each line starting `> `
- code blocks between lines of three backticks
- a backslash at the end of a line for a line break, and before a character
  such as `*` or `[` to show it as it is
- a block that starts with an HTML tag, which is used as written

Changes show up when the page is reloaded; nothing needs to be rebuilt.
